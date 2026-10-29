/**
 * Step 3 — screenshot of each back-office page AND its inner sub-pages (tabs / sub-menu),
 * for <Screenshot slug="..." sub="..." />.
 *   npm run pages:capture                 # dark theme
 *   npm run pages:capture:light           # light theme
 *   npm run pages:capture -- --only=users,vip --headed
 *   npm run pages:capture -- --dump=<dir> # also write a text outline of every captured view (for writing docs)
 *
 * Output: public/screenshots/<slug>/<theme>.png              main page
 *         public/screenshots/<slug>/<sNN>/<theme>.png        sub-page (tab or sub-menu link)
 *         public/screenshots/<slug>/manifest.json            labels of the sub-pages
 * Read-only: pages are only opened / tabs only clicked, and non-GET /api/* requests are blocked like in capture.ts.
 * `login` is the one page captured WITHOUT the saved session — it only screenshots the login form, never types into it.
 */
import { chromium, type BrowserContext, type Page } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG } from "./config";
import { PAGES } from "./pages-config";
import { openReady, waitReady } from "./ready";
import { MAIN, clickTab, collect, firstLine } from "./views";

const OUT_DIR = "public/screenshots";
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : true];
  }),
) as Record<string, string | true>;
const THEME = (args.theme === "light" ? "light" : "dark") as "dark" | "light";
const ONLY = typeof args.only === "string" ? args.only.split(",") : null;
const DUMP = typeof args.dump === "string" ? args.dump : null;

type Sub = { key: string; label: string; kind: "tab" | "link"; href?: string; parent?: string };

async function newContext(browser: Awaited<ReturnType<typeof chromium.launch>>, auth: boolean): Promise<BrowserContext> {
  const context = await browser.newContext({
    ...(auth ? { storageState: CONFIG.authFile } : {}),
    viewport: CONFIG.viewport,
    deviceScaleFactor: CONFIG.deviceScaleFactor,
    colorScheme: THEME,
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  });
  // Safety net: same as capture.ts — nothing can create/modify/delete data
  await context.route("**/*", (route) => {
    const req = route.request();
    if (req.method() !== "GET" && req.method() !== "HEAD" && CONFIG.blockMutations.some((r) => r.test(req.url()))) {
      console.warn(`  ⛔ blocked ${req.method()} ${req.url()}`);
      return route.abort();
    }
    return route.continue();
  });
  return context;
}

async function shoot(page: Page, file: string) {
  await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), THEME === "dark");
  await page.waitForTimeout(300);
  mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: true });
}

async function dump(page: Page, slug: string, key: string, label: string, url: string) {
  if (!DUMP) return;
  mkdirSync(DUMP, { recursive: true });
  const body = await page.locator(MAIN).first().ariaSnapshot({ timeout: 10_000 }).catch((e) => `(snapshot failed: ${e})`);
  writeFileSync(path.join(DUMP, `${slug}__${key}.txt`), `# ${slug} / ${key} — ${label}\n# url: ${url}\n\n${body.slice(0, 9000)}\n`);
}

async function captureSlug(page: Page, slug: string, p: string, auth: boolean) {
  const dir = path.join(OUT_DIR, slug);
  if (!auth) {
    await page.goto(CONFIG.baseURL + p, { waitUntil: "load", timeout: 60_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(CONFIG.settleMs);
    await shoot(page, path.join(dir, `${THEME}.png`));
    console.log(`  ✔ ${slug}`);
    return;
  }

  await openReady(page, p);
  await shoot(page, path.join(dir, `${THEME}.png`));
  await dump(page, slug, "index", "หน้าหลัก", page.url());
  const subs: Sub[] = [];
  let n = 0;

  // 1) tabs on the main page (clicked in place — read-only)
  const main = await collect(page);
  for (const t of main.tabs.filter((x) => !x.selected)) {
    const key = `s${++n}`;
    try { await clickTab(page, t.tl, t.idx); } catch (e) { console.warn(`  ⚠ ${slug}: ข้ามแท็บ "${t.label}" — ${firstLine(e)}`); n--; continue; }
    await shoot(page, path.join(dir, key, `${THEME}.png`));
    await dump(page, slug, key, `แท็บ: ${t.label}`, page.url());
    subs.push({ key, label: t.label, kind: "tab" });
  }

  // 2) sub-menu links (and the tabs inside each of them)
  for (const l of main.links) {
    const key = `s${++n}`;
    await openReady(page, l.href);
    await shoot(page, path.join(dir, key, `${THEME}.png`));
    await dump(page, slug, key, `เมนูย่อย: ${l.label}`, page.url());
    subs.push({ key, label: l.label, kind: "link", href: l.href });
    const inner = await collect(page);
    let m = 0;
    for (const t of inner.tabs.filter((x) => !x.selected)) {
      const k2 = `${key}-${++m}`;
      try { await clickTab(page, t.tl, t.idx); } catch (e) { console.warn(`  ⚠ ${slug}: ข้ามแท็บ "${t.label}" ใน ${l.label} — ${firstLine(e)}`); m--; continue; }
      await shoot(page, path.join(dir, k2, `${THEME}.png`));
      await dump(page, slug, k2, `${l.label} › แท็บ: ${t.label}`, page.url());
      subs.push({ key: k2, label: `${l.label} › ${t.label}`, kind: "tab", href: l.href, parent: key });
    }
  }

  const mfile = path.join(dir, "manifest.json");
  const prev = existsSync(mfile) ? JSON.parse(readFileSync(mfile, "utf8")) : {};
  writeFileSync(
    mfile,
    JSON.stringify({ slug, path: p, themes: [...new Set([...(prev.themes ?? []), THEME])], capturedAt: new Date().toISOString(), subpages: subs }, null, 2),
  );
  console.log(`  ✔ ${slug}: หน้าหลัก + ${subs.length} หน้าย่อย${subs.length ? " (" + subs.map((s) => s.label).join(", ") + ")" : ""}`);
}

(async () => {
  if (!existsSync(CONFIG.authFile)) {
    console.error("ยังไม่มี session — รัน `npm run tour:login` ก่อน");
    process.exit(1);
  }
  const browser = await chromium.launch({ headless: !args.headed });
  const pages = PAGES.filter((x) => !ONLY || ONLY.includes(x.slug));
  console.log(`Capturing ${pages.length} page(s) · theme=${THEME} · ${CONFIG.baseURL}`);
  const failed: string[] = [];
  for (const auth of [true, false]) {
    const batch = pages.filter((x) => (x.auth ?? true) === auth);
    if (!batch.length) continue;
    const context = await newContext(browser, auth);
    const page = await context.newPage();
    for (const x of batch) {
      try {
        await captureSlug(page, x.slug, x.path, auth);
      } catch (e) {
        const msg = (e as Error).message.split("\n")[0];
        failed.push(x.slug);
        console.error(`  ✖ ${x.slug}: ${msg}`);
        mkdirSync(OUT_DIR, { recursive: true });
        await page.screenshot({ path: path.join(OUT_DIR, `${x.slug}-ERROR.png`) }).catch(() => {});
        if (/session หมดอายุ/.test(msg)) break; // every following page would fail the same way
      }
    }
    await context.close();
  }
  await browser.close();
  if (failed.length) {
    console.error(`\nไม่สำเร็จ: ${failed.join(", ")} — ดูภาพ *-ERROR.png ใน ${OUT_DIR}`);
    process.exit(1);
  }
})();
