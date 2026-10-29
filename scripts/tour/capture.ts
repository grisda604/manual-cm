/**
 * Step 2 — run every tour against the real UI and save screenshots.
 *   npm run tour:capture                  # all tours, dark theme
 *   npm run tour:capture -- --theme=light
 *   npm run tour:capture -- --only=create-user,add-bank
 *   npm run tour:capture -- --headed      # watch it run
 *
 * Output: public/tours/<id>/<theme>/01.png … + public/tours/<id>/manifest.json
 */
import { chromium, type Locator, type Page } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG } from "./config";
import { openReady, waitReady } from "./ready";
import { TOURS } from "../../tours";
import type { Scope, Step, Target, Then, Tour } from "../../tours/types";

const ROOT = process.cwd(); // run via npm scripts from the project root
const DRIVER_JS = readFileSync(path.join(ROOT, "node_modules/driver.js/dist/driver.js.iife.js"), "utf8");
const DRIVER_CSS = readFileSync(path.join(ROOT, "node_modules/driver.js/dist/driver.css"), "utf8");
const TOUR_CSS = readFileSync(path.join(ROOT, "scripts/tour/tour-theme.css"), "utf8");

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  }),
) as Record<string, string | true>;
const THEME = (args.theme === "light" ? "light" : "dark") as "dark" | "light";
const ONLY = typeof args.only === "string" ? args.only.split(",") : null;

/* ---------- element resolution ---------- */

function scope(page: Page, s?: Scope): Page | Locator {
  switch (s) {
    case "dialog": return page.getByRole("dialog").last();
    case "main": return page.locator("main:not(:has(main))").first(); // inner content <main>
    case "sidebar": return page.locator("[data-slot=sidebar-container], [data-side]").first();
    case "header": return page.locator("main header").first();
    default: return page;
  }
}

/** Returns [elementToHighlight, elementToInteractWith] */
async function resolve(page: Page, t: Target): Promise<[Locator | null, Locator | null]> {
  if ("page" in t) return [null, null];
  const root = scope(page, t.within);
  let el: Locator;
  if ("role" in t) el = root.getByRole(t.role as any, t.name ? { name: t.name, exact: t.exact } : undefined);
  else if ("text" in t) el = root.getByText(t.text, { exact: t.exact });
  else if ("placeholder" in t) el = root.getByPlaceholder(t.placeholder);
  else if ("css" in t) el = root.locator(t.css);
  else {
    // label: highlight the whole field group, interact with its input
    const byLabel = root.getByLabel(t.label, { exact: true });
    const label = root.locator("label").filter({ hasText: t.label }).first();
    const group = label.locator("xpath=..");
    if (await byLabel.count()) return [group, byLabel.first()];
    return [group, group.locator("input, textarea, [role=combobox], [role=switch], button").first()];
  }
  el = el.first();
  return [el, el];
}

/* ---------- driver.js ---------- */

async function ensureDriver(page: Page) {
  const has = await page.evaluate(() => !!(window as any).driver?.js?.driver);
  if (has) return;
  await page.addStyleTag({ content: DRIVER_CSS + "\n" + TOUR_CSS });
  await page.addScriptTag({ content: DRIVER_JS });
}

async function highlight(page: Page, el: Locator | null, step: Step, n: number, total: number) {
  await ensureDriver(page);
  const handle = el ? await el.elementHandle() : null;
  await page.evaluate(
    ({ handle, popover }) => {
      const d = (window as any).driver.js.driver({
        animate: false,
        allowClose: false,
        overlayOpacity: 0.62,
        stagePadding: 6,
        stageRadius: 10,
        popoverClass: "doc-tour",
        showButtons: [],
      });
      (window as any).__tour = d;
      d.highlight({ element: handle ?? undefined, popover });
    },
    {
      handle,
      popover: {
        title: `<span class="doc-tour-n">${n}/${total}</span>${step.title}`,
        description: step.description ?? "",
        side: step.side,
        align: step.align ?? "start",
      },
    },
  );
}

async function clearHighlight(page: Page) {
  await page.evaluate(() => (window as any).__tour?.destroy()).catch(() => {});
}

/* ---------- actions ---------- */

async function run(page: Page, el: Locator | null, then: Then) {
  if ("click" in then) await el!.click();
  else if ("fill" in then) await el!.fill(then.fill);
  else if ("press" in then) await page.keyboard.press(then.press);
  else if ("hover" in then) await el!.hover();
  else if ("goto" in then) { await page.goto(CONFIG.baseURL + then.goto, { waitUntil: "load" }); await waitReady(page); }
  else if ("wait" in then) await page.waitForTimeout(then.wait);
}

async function applyTheme(page: Page) {
  await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), THEME === "dark");
}

/* ---------- main ---------- */

async function captureTour(page: Page, tour: Tour) {
  const dir = path.join(CONFIG.outDir, tour.id, THEME);
  mkdirSync(dir, { recursive: true });
  await openReady(page, tour.start);

  const shots = tour.steps.filter((s) => !s.noShot).length;
  const manifest: any[] = [];
  let n = 0;

  for (const step of tour.steps) {
    const [hl, act] = await resolve(page, step.target);
    if (hl) await hl.waitFor({ state: "visible", timeout: 10_000 });
    if (hl) await hl.scrollIntoViewIfNeeded();
    await applyTheme(page);
    await page.waitForTimeout(CONFIG.settleMs);

    if (!step.noShot) {
      n++;
      const file = `${String(n).padStart(2, "0")}.png`;
      await highlight(page, hl, step, n, shots);
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(dir, file) });
      await clearHighlight(page);
      manifest.push({ n, title: step.title, description: step.description ?? "", tips: step.tips ?? [], image: file });
    }

    for (const t of [step.then ?? []].flat()) await run(page, act, t);
  }

  const mfile = path.join(CONFIG.outDir, tour.id, "manifest.json");
  const prev = existsSync(mfile) ? JSON.parse(readFileSync(mfile, "utf8")) : {};
  writeFileSync(
    mfile,
    JSON.stringify(
      { id: tour.id, title: tour.title, docs: tour.docs, themes: [...new Set([...(prev.themes ?? []), THEME])], capturedAt: new Date().toISOString(), steps: manifest },
      null,
      2,
    ),
  );
  console.log(`  ✔ ${tour.id}: ${n} ภาพ → ${dir}`);
}

(async () => {
  if (!existsSync(CONFIG.authFile)) {
    console.error("ยังไม่มี session — รัน `npm run tour:login` ก่อน");
    process.exit(1);
  }
  const browser = await chromium.launch({ headless: !args.headed });
  const context = await browser.newContext({
    storageState: CONFIG.authFile,
    viewport: CONFIG.viewport,
    deviceScaleFactor: CONFIG.deviceScaleFactor,
    colorScheme: THEME,
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  });

  // Safety net: no tour can create/modify/delete anything
  await context.route("**/*", (route) => {
    const req = route.request();
    if (req.method() !== "GET" && req.method() !== "HEAD" && CONFIG.blockMutations.some((r) => r.test(req.url()))) {
      console.warn(`  ⛔ blocked ${req.method()} ${req.url()}`);
      return route.abort();
    }
    return route.continue();
  });

  const page = await context.newPage();
  const tours = TOURS.filter((t) => !ONLY || ONLY.includes(t.id));
  console.log(`Capturing ${tours.length} tour(s) · theme=${THEME} · ${CONFIG.baseURL}`);
  const failed: string[] = [];
  for (const tour of tours) {
    try {
      await captureTour(page, tour);
    } catch (e) {
      failed.push(tour.id);
      console.error(`  ✖ ${tour.id}: ${(e as Error).message.split("\n")[0]}`);
      await page.screenshot({ path: path.join(CONFIG.outDir, `${tour.id}-ERROR.png`) }).catch(() => {});
    }
  }
  await browser.close();
  if (failed.length) {
    console.error(`\nไม่สำเร็จ: ${failed.join(", ")} — ดูภาพ *-ERROR.png ใน ${CONFIG.outDir}`);
    process.exit(1);
  }
})();
