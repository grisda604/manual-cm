/**
 * Drill-down capture: follows the links inside a page (yellow text in the UI = navigates somewhere — e.g. a username in
 * the members table opens that member's detail page) and documents what is on the other side: every tab, nested tab,
 * card, dropdown, tooltip and, by scrolling, the whole length of the page.
 *   npm run drill:capture                          # every page that links to detail pages
 *   npm run drill:capture -- --only=users --dump=<dir>
 *
 * For each link pattern (…/users/<id> → /users/:id) it visits up to two instances: the first normal row and the first
 * FLAGGED row (a wavy-underlined link / red dot = the admin left a note; the note shows on hover and is recorded).
 * Per instance:   <slug>/ui/d<k>[w]-…  zoomed probes + card crops + scroll screenshots,
 *                 <slug>/drill.json    what was found (patterns, tabs, items),
 *                 --dump: <slug>__<view>__ui.txt (probes) and <slug>__<view>__text.txt (all visible text of the view).
 *
 * SAFETY: same as ui.ts — new throw-away context, EVERY non-GET request aborted, only tabs / selects / calendars / menus /
 * help icons / tooltips are touched, nothing is submitted, deny-listed buttons are never clicked.
 */
import { chromium, type Page } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG } from "./config";
import { PAGES } from "./pages-config";
import { openReady, waitReady } from "./ready";
import { MAIN, collect, firstLine } from "./views";
import { UI, newContext, report, snap, sweep, type Item, type View } from "./ui-lib";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : true];
  }),
) as Record<string, string | true>;
const ONLY = typeof args.only === "string" ? args.only.split(",") : null;
UI.DUMP = typeof args.dump === "string" ? args.dump : null;
UI.REGIONS = true;
const SUB = !!args.sub; // --sub: also look for detail links on the sub-pages / tabs of each page (e.g. ticket numbers on chat > Ticket)
const MAX_PATTERNS = 4;
const MAX_SCROLL = 7;

type Link = { href: string; text: string; wavy: boolean };
type Target = { key: string; pattern: string; href: string; text: string; flagged: boolean; title: string; views: View[]; scrolls: string[] };

const normalize = (href: string) =>
  href
    .split("?")[0]
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id")
    .replace(/\/\d+(?=\/|$)/g, "/:id");

/** Internal links in the page body that lead somewhere else than the menu / sub-menu (those are covered by pages.ts). */
async function bodyLinks(page: Page, here: string, known: Set<string>): Promise<Link[]> {
  const all = (await page.locator(MAIN).first().evaluate((main) => {
    const out: { href: string; text: string; wavy: boolean }[] = [];
    main.querySelectorAll("a[href^='/']").forEach((a) => {
      if (a.closest("nav, [role=tablist], header")) return;
      const text = (a.textContent || "").replace(/\s+/g, " ").trim();
      if (!text) return;
      out.push({ href: a.getAttribute("href")!, text: text.slice(0, 60), wavy: getComputedStyle(a).textDecorationStyle === "wavy" });
    });
    return out;
  })) as Link[];
  return all.filter((l) => {
    const p = l.href.split("?")[0];
    return p !== here && !known.has(p);
  });
}

/**
 * Yellow text that is a <button>, not an <a> (e.g. a username in a report table): its destination is only known by
 * clicking it. Click the first one of each kind, remember where it led, and come back.
 */
async function buttonLinks(page: Page, here: string): Promise<Link[]> {
  const n = await page.locator(MAIN).first().evaluate((main) => {
    const probe = document.createElement("span");
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue("--link").trim();
    document.body.appendChild(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    let c = 0;
    main.querySelectorAll("tbody button").forEach((b) => {
      if ((getComputedStyle(b).color === want || b.getAttribute("data-variant") === "link") && (b.textContent || "").trim()) b.setAttribute("data-ylink", String(++c));
    });
    return c;
  });
  if (!n) return [];
  const out: Link[] = [];
  const btn = page.locator('[data-ylink="1"]').first();
  const text = (await btn.innerText().catch(() => "")).trim();
  try {
    await btn.click({ timeout: 4000 });
    await page.waitForTimeout(1500);
    const u = new URL(page.url());
    if (u.pathname !== here) {
      // the report links default to "today" and are empty on the demo: widen the range so the tables show real rows
      const sd = u.searchParams.get("start_date");
      if (sd) {
        const d = new Date(sd + "T00:00:00Z");
        d.setUTCDate(d.getUTCDate() - 60);
        u.searchParams.set("start_date", d.toISOString().slice(0, 10));
      }
      out.push({ href: u.pathname + u.search, text, wavy: false });
    }
  } catch {
    /* not navigable */
  }
  if (new URL(page.url()).pathname !== here) {
    await page.goBack({ waitUntil: "load" }).catch(() => {});
    await waitReady(page);
  }
  return out;
}

/** Scroll the page's scroll container top to bottom and screenshot each screenful. */
async function scrollShots(page: Page, slug: string, key: string): Promise<string[]> {
  const info = await page.evaluate(() => {
    let best: HTMLElement | null = null;
    let area = 0;
    document.querySelectorAll<HTMLElement>("main, main *").forEach((e) => {
      const oy = getComputedStyle(e).overflowY;
      if ((oy === "auto" || oy === "scroll") && e.scrollHeight > e.clientHeight + 60 && e.clientHeight * e.clientWidth > area) {
        best = e;
        area = e.clientHeight * e.clientWidth;
      }
    });
    if (!best) return null;
    (best as HTMLElement).setAttribute("data-scroller", "1");
    return { sh: (best as HTMLElement).scrollHeight, ch: (best as HTMLElement).clientHeight };
  });
  const shots: string[] = [];
  if (!info) return shots;
  const step = Math.floor(info.ch * 0.85);
  for (let i = 0, y = 0; i < MAX_SCROLL && y < info.sh; i++, y += step) {
    await page.evaluate((top) => (document.querySelector("[data-scroller]") as HTMLElement).scrollTo({ top }), y);
    await page.waitForTimeout(500);
    shots.push(await snap(page, `${slug}/ui/${key}-scroll${String(i + 1).padStart(2, "0")}`));
    const atEnd = await page.evaluate(() => { const e = document.querySelector("[data-scroller]") as HTMLElement; return e.scrollTop + e.clientHeight >= e.scrollHeight - 4; });
    if (atEnd) break;
  }
  await page.evaluate(() => (document.querySelector("[data-scroller]") as HTMLElement).scrollTo({ top: 0 }));
  return shots;
}

async function textDump(page: Page, slug: string, view: string, label: string) {
  if (!UI.DUMP) return;
  mkdirSync(UI.DUMP, { recursive: true });
  const t = await page.locator(MAIN).first().innerText().catch(() => "");
  writeFileSync(path.join(UI.DUMP, `${slug}__${view}__text.txt`), `# ${slug} / ${view} — ${label}\n# url: ${page.url()}\n\n${t.slice(0, 12000)}\n`);
}

async function clickTabByLabel(page: Page, label: string): Promise<boolean> {
  const { tabs } = await collect(page);
  const t = tabs.find((x) => x.label === label);
  if (!t) return false;
  const tab = page.locator(`${MAIN} [data-doc-tl="${t.tl}"] [role=tab]`).nth(t.idx);
  await tab.scrollIntoViewIfNeeded({ timeout: 4000 });
  await tab.click({ timeout: 8000 });
  await page.waitForTimeout(CONFIG.settleMs);
  await waitReady(page);
  return true;
}

async function walkDetail(page: Page, slug: string, key: string, link: Link, pattern: string): Promise<Target> {
  await openReady(page, link.href);
  const title = (await page.locator(`${MAIN} h1, ${MAIN} h2, ${MAIN} h3`).first().innerText().catch(() => "")).trim();
  const views: View[] = [];
  const target: Target = { key, pattern, href: link.href, text: link.text, flagged: link.wavy, title, views, scrolls: [] };

  views.push(await sweep(page, slug, key, `รายละเอียด: ${title || link.text}`));
  await textDump(page, slug, key, title);
  target.scrolls = await scrollShots(page, slug, key);

  const { tabs } = await collect(page);
  const tlIds = [...new Set(tabs.map((t) => t.tl))].sort((a, b) => a - b);
  const topTabs = tabs.filter((t) => t.tl === tlIds[0]);
  const defaultLabel = topTabs.find((t) => t.selected)?.label ?? "แท็บแรก";
  const top = topTabs.filter((t) => !t.selected);
  const seen = new Set(tabs.map((t) => t.label));

  // tab groups already on screen under the default tab (e.g. ทั้งหมด / ฝาก / ถอน under ธุรกรรม): they vanish once another
  // top tab is opened, so walk them first
  let dn = 0;
  for (const n of tabs.filter((t) => t.tl !== tlIds[0] && !t.selected)) {
    try {
      if (!(await clickTabByLabel(page, n.label))) continue;
    } catch {
      continue;
    }
    const v = `${key}-n${++dn}`;
    views.push(await sweep(page, slug, v, `แท็บ: ${defaultLabel} › ${n.label}`));
    await textDump(page, slug, v, `${defaultLabel} › ${n.label}`);
  }
  let j = 0;
  for (const t of top) {
    const view = `${key}-t${++j}`;
    try {
      if (!(await clickTabByLabel(page, t.label))) continue;
    } catch (e) {
      console.warn(`    ⚠ ข้ามแท็บ "${t.label}": ${firstLine(e)}`);
      j--;
      continue;
    }
    views.push(await sweep(page, slug, view, `แท็บ: ${t.label}`));
    await textDump(page, slug, view, t.label);
    target.scrolls.push(...(await scrollShots(page, slug, view)));
    // tabs that only appear inside this tab (e.g. ทั้งหมด / ฝาก / ถอน)
    const nested = (await collect(page)).tabs.filter((x) => !seen.has(x.label));
    let m = 0;
    for (const n of nested) {
      seen.add(n.label);
      if (n.selected) continue;
      try {
        if (!(await clickTabByLabel(page, n.label))) continue;
      } catch {
        continue;
      }
      const v2 = `${view}-${++m}`;
      views.push(await sweep(page, slug, v2, `แท็บ: ${t.label} › ${n.label}`));
      await textDump(page, slug, v2, `${t.label} › ${n.label}`);
    }
  }
  return target;
}

(async () => {
  if (!existsSync(CONFIG.authFile)) {
    console.error("ยังไม่มี session — รัน `npm run tour:login` ก่อน");
    process.exit(1);
  }
  const browser = await chromium.launch({ headless: !args.headed });
  const pages = PAGES.filter((p) => p.auth !== false && (!ONLY || ONLY.includes(p.slug)));
  const menuPaths = new Set(PAGES.map((p) => p.path));
  console.log(`Drill-down: ${pages.length} page(s) · ${CONFIG.baseURL}`);
  for (const pg of pages) {
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    try {
      await openReady(page, pg.path);
      const here = new URL(page.url()).pathname;
      const sub = (await collect(page)).links.map((l) => l.href.split("?")[0]);
      const known = new Set<string>([...menuPaths, ...sub]);
      const links = [...(await bodyLinks(page, here, known)), ...(await buttonLinks(page, here))];
      if (SUB) {
        for (const sp of [...new Set(sub)].slice(0, 8)) {
          try {
            await openReady(page, sp);
            const here2 = new URL(page.url()).pathname;
            links.push(...(await bodyLinks(page, here2, known)), ...(await buttonLinks(page, here2)));
          } catch {
            /* sub-page not reachable */
          }
        }
      }
      // group by pattern, first normal + first flagged instance
      const groups = new Map<string, { normal?: Link; flagged?: Link }>();
      for (const l of links) {
        const p = normalize(l.href);
        const g = groups.get(p) ?? {};
        if (l.wavy) g.flagged ??= l;
        else g.normal ??= l;
        groups.set(p, g);
      }
      if (!groups.size) {
        console.log(`  ${pg.slug}: ไม่มีลิงก์ไปหน้ารายละเอียด`);
        await ctx.close();
        continue;
      }
      console.log(`  ${pg.slug}: ${[...groups.keys()].slice(0, MAX_PATTERNS).join(", ")}`);
      const targets: Target[] = [];
      let k = 0;
      for (const [pattern, g] of [...groups].slice(0, MAX_PATTERNS)) {
        k++;
        for (const [suffix, l] of [["", g.normal], ["w", g.flagged]] as const) {
          if (!l) continue;
          const key = `d${k}${suffix}`;
          try {
            const t = await walkDetail(page, pg.slug, key, l, pattern);
            targets.push(t);
            console.log(`    ✔ ${key} ${pattern} (${l.text}${l.wavy ? " ⚑ มีหมายเหตุ" : ""}): ${t.views.length} มุมมอง, ${t.scrolls.length} ภาพเลื่อน`);
          } catch (e) {
            console.error(`    ✖ ${key} ${pattern}: ${firstLine(e)}`);
            if (/session หมดอายุ/.test(firstLine(e))) throw e;
          }
        }
      }
      for (const t of targets) for (const v of t.views) report(pg.slug, v);
      mkdirSync(path.join(UI.OUT, pg.slug), { recursive: true });
      writeFileSync(path.join(UI.OUT, pg.slug, "drill.json"), JSON.stringify({ slug: pg.slug, capturedAt: new Date().toISOString(), targets }, null, 2));
    } catch (e) {
      console.error(`  ✖ ${pg.slug}: ${firstLine(e)}`);
      process.exitCode = 1;
      if (/session หมดอายุ/.test(firstLine(e))) {
        await ctx.close();
        break;
      }
    }
    await ctx.close();
  }
  await browser.close();
})();
