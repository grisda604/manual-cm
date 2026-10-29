/**
 * Component-level capture: opens the small interactive pieces of every page (select / dropdown, date picker,
 * row "⋯" menu, help "?" icons, icon-only buttons, switches, and the buttons that open a dialog) and takes a ZOOMED
 * screenshot of each together with what it shows (options, tooltip, field list).
 *   npm run ui:capture                          # every page + its tabs / sub-menus
 *   npm run ui:capture -- --only=admins,users   # some pages
 *   npm run ui:capture -- --dump=<dir>          # write a text report per view (what an agent reads to write the docs)
 *
 * Output: public/screenshots/<slug>/ui/<view>-<NN>[-dialog|-zoom|...]/dark.png and public/screenshots/<slug>/ui.json
 *
 * SAFETY (stricter than capture.ts — do not weaken):
 *  - EVERY non-GET/HEAD/OPTIONS request is aborted, whatever the URL.
 *  - Only these are ever clicked: tabs, comboboxes, date-picker buttons, "⋯" menus, "คำอธิบาย" help icons, and the
 *    allow-listed "open a form" buttons (เพิ่ม / สร้าง / ดูรายละเอียด / แก้ไข ...) — and never a name on the DENY list.
 *  - Nothing inside a dialog is clicked except its comboboxes / help icons and the final close (ยกเลิก / Escape /
 *    "ออกโดยไม่บันทึก"). Menu items and options are never selected; in a calendar only a start/end day are picked for the illustration and the confirm button is never pressed.
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG } from "./config";
import { PAGES } from "./pages-config";
import { openReady } from "./ready";
import { MAIN, clickTab, collect, firstLine } from "./views";
import { UI, newContext, sweep, report, type View } from "./ui-lib";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : true];
  }),
) as Record<string, string | true>;
const ONLY = typeof args.only === "string" ? args.only.split(",") : null;
UI.DUMP = typeof args.dump === "string" ? args.dump : null;
/** --regions: also crop every card / panel (anything with a heading) — for dashboards and report pages */
UI.REGIONS = !!args.regions;
const OUT = UI.OUT;

(async () => {
  if (!existsSync(CONFIG.authFile)) {
    console.error("ยังไม่มี session — รัน `npm run tour:login` ก่อน");
    process.exit(1);
  }
  const browser = await chromium.launch({ headless: !args.headed });
  const pages = PAGES.filter((p) => p.auth !== false && (!ONLY || ONLY.includes(p.slug)));
  console.log(`UI probes: ${pages.length} page(s) · ${CONFIG.baseURL}`);
  const failed: string[] = [];
  for (const pg of pages) {
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    console.log(`  ${pg.slug}`);
    const views: View[] = [];
    try {
      await openReady(page, pg.path);
      const main = await collect(page);
      views.push(await sweep(page, pg.slug, "index", "หน้าหลัก"));
      let n = 0;
      for (const t of main.tabs.filter((x) => !x.selected)) {
        const key = `s${++n}`;
        try {
          await clickTab(page, t.tl, t.idx);
        } catch (e) {
          n--;
          continue;
        }
        const v = await sweep(page, pg.slug, key, `แท็บ: ${t.label}`);
        views.push(v);
      }
      for (const l of main.links) {
        const key = `s${++n}`;
        await openReady(page, l.href);
        views.push(await sweep(page, pg.slug, key, `เมนูย่อย: ${l.label}`));
        const inner = await collect(page);
        let m = 0;
        for (const t of inner.tabs.filter((x) => !x.selected)) {
          try {
            await clickTab(page, t.tl, t.idx);
          } catch {
            continue;
          }
          views.push(await sweep(page, pg.slug, `${key}-${++m}`, `${l.label} › แท็บ: ${t.label}`));
        }
      }
      for (const v of views) report(pg.slug, v);
      mkdirSync(path.join(OUT, pg.slug), { recursive: true });
      writeFileSync(path.join(OUT, pg.slug, "ui.json"), JSON.stringify({ slug: pg.slug, capturedAt: new Date().toISOString(), views }, null, 2));
    } catch (e) {
      const msg = firstLine(e);
      failed.push(pg.slug);
      console.error(`  ✖ ${pg.slug}: ${msg}`);
      if (/session หมดอายุ/.test(msg)) {
        await ctx.close();
        break;
      }
    }
    await ctx.close();
  }
  await browser.close();
  if (failed.length) {
    console.error(`\nไม่สำเร็จ: ${failed.join(", ")}`);
    process.exit(1);
  }
})();
