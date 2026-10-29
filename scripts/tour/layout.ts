/**
 * Zoomed screenshots of the back-office app shell (top bar, side bar and every pop-over they open),
 * for the "เข้าสู่ระบบ & หน้าจอหลัก" page.
 *   npm run layout:capture
 *   npm run layout:capture -- --dump=<dir>     # also write the text of every pop-over
 *
 * Output: public/screenshots/layout/<name>/dark.png (use <Screenshot slug="layout" sub="<name>" />)
 * Read-only: every experiment runs in a throw-away browser context (UI-only state such as theme / font size / collapsed
 * sidebar never reaches the real account), non-GET /api/* is blocked, and nothing inside a pop-over is clicked except
 * tabs. "mark all read", language/timezone options, log-out etc. are NEVER clicked.
 */
import { chromium, type Browser, type Locator, type Page } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG } from "./config";
import { openReady } from "./ready";

const OUT = "public/screenshots/layout";
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : true];
  }),
) as Record<string, string | true>;
const DUMP = typeof args.dump === "string" ? args.dump : null;
const notes: string[] = [];
const note = (s: string) => {
  notes.push(s);
  console.log("   ·", s.split("\n")[0].slice(0, 110));
};

type Rect = { x: number; y: number; width: number; height: number };
const union = (...r: Rect[]): Rect => {
  const x = Math.min(...r.map((q) => q.x));
  const y = Math.min(...r.map((q) => q.y));
  const x2 = Math.max(...r.map((q) => q.x + q.width));
  const y2 = Math.max(...r.map((q) => q.y + q.height));
  return { x, y, width: x2 - x, height: y2 - y };
};
const pad = (r: Rect, p: number, vp = CONFIG.viewport): Rect => {
  const x = Math.max(0, r.x - p);
  const y = Math.max(0, r.y - p);
  return { x, y, width: Math.min(vp.width - x, r.width + 2 * p), height: Math.min(vp.height - y, r.height + 2 * p) };
};

async function fresh(browser: Browser, fn: (p: Page) => Promise<void>, label: string, height: number = CONFIG.viewport.height) {
  const ctx = await browser.newContext({
    storageState: CONFIG.authFile,
    viewport: { width: CONFIG.viewport.width, height },
    deviceScaleFactor: 3,
    colorScheme: "dark",
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  });
  await ctx.route("**/*", (route) => {
    const req = route.request();
    if (req.method() !== "GET" && req.method() !== "HEAD" && CONFIG.blockMutations.some((r) => r.test(req.url()))) return route.abort();
    return route.continue();
  });
  const page = await ctx.newPage();
  try {
    await openReady(page, "/");
    await fn(page);
    console.log(`  ✔ ${label}`);
  } catch (e) {
    console.error(`  ✖ ${label}: ${String((e as Error).message).split("\n")[0]}`);
    process.exitCode = 1;
  }
  await ctx.close();
}

async function shot(page: Page, name: string, clip?: Rect) {
  const file = path.join(OUT, name, "dark.png");
  mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, ...(clip ? { clip } : {}) });
}

const POPPER = "[data-radix-popper-content-wrapper], [role=menu], [role=listbox], [role=dialog], [data-state=open][data-side]";

/** The open pop-over (largest visible popper on screen), if any. */
async function popper(page: Page): Promise<Locator | null> {
  await page.waitForTimeout(700);
  const all = page.locator(POPPER);
  let best: Locator | null = null;
  let area = 0;
  for (let i = 0, n = await all.count(); i < n; i++) {
    const l = all.nth(i);
    const b = await l.boundingBox().catch(() => null);
    if (b && b.width > 40 && b.height > 40 && b.width * b.height > area) {
      area = b.width * b.height;
      best = l;
    }
  }
  return best;
}

async function box(l: Locator): Promise<Rect> {
  const b = await l.boundingBox();
  if (!b) throw new Error("element not visible");
  return b;
}

(async () => {
  if (!existsSync(CONFIG.authFile)) {
    console.error("ยังไม่มี session — รัน `npm run tour:login` ก่อน");
    process.exit(1);
  }
  const browser = await chromium.launch({ headless: !args.headed });
  const H = (p: Page) => p.locator("main header").first();
  const SB = (p: Page) => p.locator("[data-slot=sidebar-container], [data-side]").first();

  console.log("Capturing app shell (layout)…");

  // 1) closed state: whole bar + zoomed groups
  await fresh(browser, async (p) => {
    const h = await box(H(p));
    await shot(p, "topbar", pad(h, 0));
    const credit = await box(p.getByText(/เครดิต/).last());
    await shot(p, "topbar-info", pad({ x: h.x, y: h.y, width: credit.x + credit.width - h.x, height: h.height }, 8));
    const aa = H(p).getByRole("button", { name: "aA" });
    await shot(p, "font-size", pad(union(await box(aa.nth(0)), await box(aa.nth(2))), 14));
    const tz = await box(H(p).getByRole("combobox", { name: "เขตเวลาที่ใช้ดูข้อมูล" }));
    const toggle = await box(H(p).getByRole("button", { name: "Toggle theme" }));
    await shot(p, "topbar-controls", pad({ x: tz.x, y: h.y, width: toggle.x + toggle.width - tz.x, height: h.height }, 10));
    await shot(p, "sidebar", pad(await box(SB(p)), 0));
    note(`topbar text: ${(await H(p).innerText()).replace(/\s+/g, " ")}`);
  }, "top bar (closed)");

  // 2) hover tips on the read-only info
  await fresh(browser, async (p) => {
    for (const [name, re] of [["online", /ออนไลน์/], ["credit", /เครดิต/]] as const) {
      const t = p.getByText(re).last();
      await t.hover();
      await p.waitForTimeout(900);
      const tip = p.locator("[role=tooltip], [data-radix-popper-content-wrapper]").first();
      if (await tip.isVisible().catch(() => false)) {
        await shot(p, `tip-${name}`, pad(union(await box(t), await box(tip)), 16));
        note(`tooltip ${name}: ${(await tip.innerText()).replace(/\s+/g, " ")}`);
      } else note(`hover ${name}: no tooltip`);
    }
  }, "hover tips");

  // 3) pop-overs from the top bar
  const triggers: [string, (p: Page) => Locator][] = [
    ["timezone", (p) => H(p).getByRole("combobox", { name: "เขตเวลาที่ใช้ดูข้อมูล" })],
    ["language", (p) => H(p).getByRole("combobox", { name: "ภาษา" })],
  ];
  for (const [name, get] of triggers) {
    await fresh(browser, async (p) => {
      const t = get(p);
      const tb = await box(t);
      await t.click();
      const pop = await popper(p);
      if (!pop) throw new Error("no pop-over");
      await shot(p, name, pad(union(tb, await box(pop)), 16));
      note(`${name} options: ${(await pop.innerText()).replace(/\n+/g, " | ").slice(0, 600)}`);
      await p.keyboard.press("Escape");
    }, `pop-over: ${name}`);
  }

  // notifications: open, visit every tab (tabs are view-only filters), never click "mark all read"
  await fresh(browser, async (p) => {
    const bell = H(p).getByRole("button", { name: /การแจ้งเตือน/ });
    const bb = await box(bell);
    await bell.click();
    const pop = await popper(p);
    if (!pop) throw new Error("no notification panel");
    const pb = await box(pop);
    await shot(p, "notifications", pad(union(bb, pb), 16));
    note(`notifications panel: ${(await pop.innerText()).replace(/\n+/g, " | ").slice(0, 900)}`);
    const tabs = pop.getByRole("tab");
    const labels: string[] = [];
    for (let i = 0, n = await tabs.count(); i < n; i++) labels.push((await tabs.nth(i).innerText()).replace(/\s+/g, " "));
    note(`notification tabs: ${labels.join(" / ")}`);
    for (let i = 1, n = await tabs.count(); i < n; i++) {
      await tabs.nth(i).click();
      await p.waitForTimeout(600);
      const b2 = await box(pop);
      await shot(p, `notifications-tab${i + 1}`, pad(union(bb, b2), 16));
      note(`notifications tab "${labels[i]}": ${(await pop.innerText()).replace(/\n+/g, " | ").slice(0, 500)}`);
    }
    const buttons = await pop.getByRole("button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label") || b.getAttribute("title") || b.textContent?.trim() || "(icon)"));
    note(`notification buttons: ${buttons.join(" | ")}`);
    const links = await pop.locator("a[href]").evaluateAll((as) => as.map((a) => `${a.textContent?.trim()} -> ${a.getAttribute("href")}`));
    note(`notification links: ${links.join(" | ")}`);
    await p.keyboard.press("Escape");
  }, "pop-over: notifications");

  // chat button: observe what it opens (navigation or panel)
  await fresh(browser, async (p) => {
    const chat = H(p).getByRole("button", { name: "Chat" });
    const cb = await box(chat);
    const before = p.url();
    await chat.click();
    await p.waitForTimeout(1500);
    const pop = await popper(p);
    if (pop) {
      await shot(p, "chat-button", pad(union(cb, await box(pop)), 16));
      note(`chat button opens a panel: ${(await pop.innerText()).replace(/\n+/g, " | ").slice(0, 500)}`);
    } else {
      note(`chat button navigates: ${before} -> ${p.url()}`);
      await p.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
      await shot(p, "chat-button", undefined);
    }
  }, "chat button");

  // theme + font size + collapsed sidebar (UI-only, throw-away context)
  await fresh(browser, async (p) => {
    await H(p).getByRole("button", { name: "Toggle theme" }).click();
    await p.waitForTimeout(800);
    note(`html class after theme toggle: ${await p.evaluate("document.documentElement.className")}`);
    await shot(p, "theme-toggled", undefined);
  }, "theme toggle");
  await fresh(browser, async (p) => {
    const before = await p.evaluate("getComputedStyle(document.documentElement).fontSize + ' / ' + getComputedStyle(document.body).fontSize");
    await H(p).getByRole("button", { name: "aA" }).nth(2).click();
    await p.waitForTimeout(800);
    const after = await p.evaluate("getComputedStyle(document.documentElement).fontSize + ' / ' + getComputedStyle(document.body).fontSize");
    note(`font size (root / body) before ${before} → largest aA ${after}`);
    await shot(p, "font-size-large", undefined);
  }, "font size");
  await fresh(browser, async (p) => {
    await p.getByRole("button", { name: "Toggle Sidebar" }).first().click();
    await p.waitForTimeout(900);
    await shot(p, "sidebar-collapsed", undefined);
  }, "sidebar collapsed");

  // 4) sidebar: expand every group, then brand + user menus
  await fresh(browser, async (p) => {
    const sb = SB(p);
    for (const g of ["สมาชิก", "การเงิน", "รายงาน", "โปรโมชันและกิจกรรม", "ระบบและเนื้อหา"]) {
      const btn = sb.getByRole("button", { name: new RegExp(`^${g}`) }).first();
      if ((await btn.getAttribute("aria-expanded").catch(() => null)) === "false") await btn.click().catch(() => {});
    }
    await p.waitForTimeout(700);
    // tall viewport so the whole menu fits without scrolling
    await shot(p, "sidebar-expanded", { x: 0, y: 0, width: 256, height: 1500 });
    const items = await sb.locator("a[href]").evaluateAll((as) => as.map((a) => `${a.textContent?.trim().replace(/\s+/g, " ")} -> ${a.getAttribute("href")}`));
    note(`sidebar links: ${items.join(" | ")}`);
  }, "sidebar expanded", 1500);
  for (const [name, re] of [["sidebar-brand", /ระบบหลังบ้าน/], ["sidebar-user", /cmnova/]] as const) {
    await fresh(browser, async (p) => {
      const t = SB(p).getByRole("button", { name: re }).first();
      const tb = await box(t);
      await t.click();
      const pop = await popper(p);
      if (!pop) {
        note(`${name}: click opened nothing`);
        return;
      }
      await shot(p, name, pad(union(tb, await box(pop)), 16));
      note(`${name} menu: ${(await pop.innerText()).replace(/\n+/g, " | ").slice(0, 500)}`);
      await p.keyboard.press("Escape");
    }, `pop-over: ${name}`);
  }

  await browser.close();
  if (DUMP) {
    mkdirSync(DUMP, { recursive: true });
    writeFileSync(path.join(DUMP, "layout-notes.txt"), notes.join("\n\n"));
  }
})();
