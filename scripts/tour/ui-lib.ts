/** Shared component-probing helpers (used by ui.ts and drill.ts). Settings are in the exported `UI` object. */
import { chromium, type Browser, type Locator, type Page } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG } from "./config";
import { PAGES } from "./pages-config";
import { openReady, waitReady } from "./ready";
import { MAIN, clickTab, collect, firstLine } from "./views";

export const UI = { OUT: "public/screenshots", DUMP: null as string | null, REGIONS: false };

/** Buttons that open a form / detail (clicked once, then closed without saving). */
const ALLOW = "^(เพิ่ม|สร้าง|ฝากเงินให้ลูกค้า|ฝากด้วยสลิป|ดูรายละเอียด|แก้ไข|สรุปรายงาน|ตั้งค่า|ดูทั้งหมด|เพิ่มรางวัล|ออกแบบ|กรอง)";
/** Never clicked, anywhere. */
const DENY = "(บันทึก|ยืนยัน|ลบ|ปฏิเสธ|อนุมัติ|จองรายการ|ส่ง|ออกจากระบบ|อ่านทั้งหมด|รีเซ็ต|เปลี่ยนสถานะ|ปิดใช้งาน|เปิดใช้งาน|คัดลอก|ถอด|ผูก|มอบหมาย|Delete|Save|Submit|Logout)";

export const CAP = { select: 8, date: 2, menu: 2, help: 8, icon: 8, switch: 3, action: 6, hover: 10 };

export type Item = { id: string; kind: string; label: string; images: string[]; options?: string[]; text?: string };
export type View = { view: string; label: string; items: Item[] };
export type Cand = { n: number; kind: keyof typeof CAP; label: string };

/** radix tooltips print their text twice (visible + screen-reader copy) */
export function dedupeHalf(t: string): string {
  const half = Math.floor(t.length / 2);
  return t.length > 8 && t.slice(0, half).trim() === t.slice(half).trim() ? t.slice(0, half).trim() : t;
}

export const POPPER = "[data-radix-popper-content-wrapper], [role=listbox], [role=menu], [role=tooltip]";
export type Rect = { x: number; y: number; width: number; height: number };
export const union = (...r: Rect[]): Rect => {
  const x = Math.min(...r.map((q) => q.x));
  const y = Math.min(...r.map((q) => q.y));
  return { x, y, width: Math.max(...r.map((q) => q.x + q.width)) - x, height: Math.max(...r.map((q) => q.y + q.height)) - y };
};
export const clampRect = (r: Rect, p: number, vp = CONFIG.viewport): Rect => {
  const x = Math.max(0, r.x - p);
  const y = Math.max(0, r.y - p);
  return { x, y, width: Math.max(8, Math.min(vp.width - x, r.width + 2 * p)), height: Math.max(8, Math.min(vp.height - y, r.height + 2 * p)) };
};
export const bbox = async (l: Locator) => (await l.boundingBox().catch(() => null)) as Rect | null;

export async function popper(page: Page): Promise<Locator | null> {
  await page.waitForTimeout(650);
  const all = page.locator(POPPER);
  let best: Locator | null = null;
  let area = 0;
  for (let i = 0, n = await all.count(); i < n; i++) {
    const l = all.nth(i);
    const b = await bbox(l);
    if (b && b.width > 24 && b.height > 4 && b.width * b.height > area) {
      area = b.width * b.height;
      best = l;
    }
  }
  return best;
}

export async function newContext(browser: Browser) {
  const ctx = await browser.newContext({
    storageState: CONFIG.authFile,
    viewport: CONFIG.viewport,
    deviceScaleFactor: 3,
    colorScheme: "dark",
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  });
  // tsx injects __name() into functions sent to the page; give the page a no-op version
  await ctx.addInitScript("window.__name = (f) => f;");
  // Stricter than capture.ts: no write of any kind can leave the browser.
  await ctx.route("**/*", (route) => {
    const m = route.request().method();
    return m === "GET" || m === "HEAD" || m === "OPTIONS" ? route.continue() : route.abort();
  });
  return ctx;
}

/** Tag the interesting elements of the content area with data-ui="<n>" and describe them. */
export async function candidates(page: Page, scope: string): Promise<Cand[]> {
  return page.locator(scope).first().evaluate(
    (root, cfg) => {
      const allow = new RegExp(cfg.allow);
      const deny = new RegExp(cfg.deny);
      const vis = (e: Element) => {
        const r = e.getBoundingClientRect();
        const s = getComputedStyle(e);
        return r.width > 4 && r.height > 4 && s.visibility !== "hidden" && s.display !== "none";
      };
      const txt = (e: Element) => (e.textContent || "").replace(/\s+/g, " ").trim();
      const near = (e: Element) => {
        let p: Element | null = e.parentElement;
        for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
          const l = p.querySelector("label, legend, h3, h4");
          if (l && txt(l)) return txt(l);
        }
        return "";
      };
      const seen: Record<string, number> = {};
      const used = new Set<string>();
      const out: { n: number; kind: string; label: string }[] = [];
      let n = 0;
      const add = (e: Element, kind: string, label: string) => {
        if (!vis(e) || e.closest("[role=dialog]") && cfg.skipDialog) return;
        // icon buttons repeated per table row ("เพิ่มเครดิตให้ <user>") count once
        const key = kind + "|" + (kind === "icon" ? label.replace(/\s+\S+$/, "") : label);
        if (used.has(key) && kind !== "select" && kind !== "help") return;
        used.add(key);
        seen[kind] = (seen[kind] || 0) + 1;
        if (seen[kind] > cfg.cap[kind]) return;
        e.setAttribute("data-ui", String(++n));
        out.push({ n, kind, label });
      };
      root.querySelectorAll("[role=combobox]").forEach((e) => add(e, "select", (e.getAttribute("aria-label") || near(e) || txt(e)).slice(0, 60)));
      root.querySelectorAll("button").forEach((e) => {
        const aria = e.getAttribute("aria-label") || e.getAttribute("title") || "";
        const t = txt(e);
        const name = aria || t;
        if (!name) return;
        if (aria === "คำอธิบาย") return add(e, "help", near(e) || "คำอธิบาย");
        if (/ปฏิทิน|เลือกวัน/.test(name)) return add(e, "date", name);
        if (e.getAttribute("aria-haspopup") === "menu" || /^(Open menu|เมนู)/i.test(name)) return add(e, "menu", name);
        if (/Toggle Sidebar|^Chat$|Toggle theme/.test(name) || deny.test(name)) return;
        if (!t && aria) return add(e, "icon", aria);
        if (allow.test(t) && !e.hasAttribute("disabled")) return add(e, "action", t.slice(0, 40));
      });
      // things whose detail only shows on hover: admin notes on flagged users (wavy-underlined links), tooltip triggers,
      // anything with a title attribute, status chips / badges / dots that have a tooltip
      root.querySelectorAll("a[href]").forEach((a) => {
        if (getComputedStyle(a).textDecorationStyle === "wavy") add(a, "hover", "หมายเหตุแอดมิน: " + txt(a).slice(0, 40));
      });
      root.querySelectorAll("[data-slot=tooltip-trigger], [data-state=closed][aria-describedby], span[title], div[title], a[title]").forEach((e) => {
        if (e.tagName === "BUTTON" || e.matches("[role=combobox], [role=switch], [role=tab], a[href]")) return;
        const label = (e.getAttribute("aria-label") || e.getAttribute("title") || txt(e)).slice(0, 50);
        if (label) add(e, "hover", label);
      });
      root.querySelectorAll("[role=switch]").forEach((e) => add(e, "switch", (e.getAttribute("aria-label") || near(e) || "สวิตช์").slice(0, 60)));
      return out;
    },
    { allow: ALLOW, deny: DENY, cap: CAP, skipDialog: scope === MAIN },
  ) as Promise<Cand[]>;
}

/**
 * Replace IP addresses on screen by a mask before any screenshot (the demo shows real-looking IPs in login / session
 * tables). Only the local DOM text changes; it is re-applied before every shot because React re-renders.
 */
export async function maskSensitive(page: Page) {
  await page.evaluate(() => {
    const re = /[0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,3}/g;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = w.nextNode())) if (n.nodeValue && re.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(re, "•••.•••.•••.•••");
  }).catch(() => {});
}

export async function snap(page: Page, rel: string, clip?: Rect) {
  const file = path.join(UI.OUT, rel, "dark.png");
  mkdirSync(path.dirname(file), { recursive: true });
  await maskSensitive(page);
  await page.screenshot({ path: file, ...(clip ? { clip } : {}) });
  return rel;
}

/** Open the small thing, capture it with its pop-over, close it again. */
export async function probe(page: Page, slug: string, view: string, nn: string, c: Cand): Promise<Item | null> {
  const t = page.locator(`[data-ui="${c.n}"]`).first();
  if (!(await t.count())) return null;
  await t.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
  const tb = await bbox(t);
  if (!tb) return null;
  const id = `${view}-${nn}`;
  const rel = `${slug}/ui/${id}`;
  const item: Item = { id, kind: c.kind, label: c.label, images: [] };
  try {
    if (c.kind === "icon" || c.kind === "switch" || c.kind === "hover") {
      // small controls come in groups (+ and − side by side): crop the whole group so no sibling is cut off
      const grp = (await t.evaluate((el) => {
        let g: Element = el;
        for (let i = 0; i < 3 && g.parentElement; i++) {
          const p = g.parentElement;
          const r = p.getBoundingClientRect();
          const controls = p.querySelectorAll("button, a[href], [role=switch]").length;
          if (r.width > 360 || r.height > (p.querySelector("img") ? 320 : 110) || controls > 4) break;
          g = p;
          if (controls >= 2) break;
        }
        const r = g.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      })) as Rect;
      if (grp.width > 4 && grp.height > 4) Object.assign(tb, union(tb, grp));
      await t.hover({ timeout: 3000 });
      const tip = await popper(page);
      const tr = tip ? await bbox(tip) : null;
      // bars fixed to the viewport edge (e.g. the "ยังไม่มีการเปลี่ยนแปลง / บันทึก" bar) can cover the group: hide them for the shot
      const hiddenBars = await page.evaluate((r) => {
        let n = 0;
        document.querySelectorAll<HTMLElement>("body *").forEach((e) => {
          const pos = getComputedStyle(e).position;
          if (pos !== "fixed" && pos !== "sticky") return;
          const b = e.getBoundingClientRect();
          const overlap = b.right > r.x && b.left < r.x + r.width && b.bottom > r.y && b.top < r.y + r.height;
          if (overlap && b.width > 0 && b.height < 120 && !e.matches("[role=tooltip], [data-radix-popper-content-wrapper]") && !e.querySelector("[role=tooltip]")) {
            e.setAttribute("data-was-vis", e.style.visibility || "-");
            e.style.visibility = "hidden";
            n++;
          }
        });
        return n;
      }, tb);
      item.text = dedupeHalf(tip ? (await tip.innerText().catch(() => "")).replace(/\s+/g, " ").trim() : "");
      // a hover candidate that shows nothing is not worth a picture
      if (c.kind === "hover" && !item.text) return null;
      item.images.push(await snap(page, rel, clampRect(tr ? union(tb, tr) : tb, 18)));
      if (hiddenBars) await page.evaluate(() => document.querySelectorAll<HTMLElement>("[data-was-vis]").forEach((e) => { const v = e.getAttribute("data-was-vis"); e.style.visibility = v === "-" ? "" : (v as string); e.removeAttribute("data-was-vis"); }));
      return item;
    }
    if (c.kind === "action") {
      const before = page.url();
      await t.click({ timeout: 4000 });
      await page.waitForTimeout(1200);
      if (page.url() !== before) {
        await waitReady(page);
        item.text = `เปิดหน้า ${new URL(page.url()).pathname}`;
        item.images.push(await snap(page, `${rel}-page`));
        item.options = (await page.locator(MAIN).first().ariaSnapshot({ timeout: 8000 }).catch(() => "")).split("\n").slice(0, 80);
        await page.goBack({ waitUntil: "load" }).catch(() => {});
        await waitReady(page);
        return item;
      }
      // CSS, not getByRole: while a select list is open the dialog is aria-hidden to the accessibility tree
      const dlg = page.locator("[role=dialog]").last();
      if (!(await dlg.isVisible().catch(() => false))) {
        item.text = "ไม่มีหน้าต่างเปิดขึ้น";
        return item;
      }
      item.images.push(await snap(page, `${rel}-dialog`));
      const db = await bbox(dlg);
      if (db) item.images.push(await snap(page, `${rel}-zoom`, clampRect(db, 8)));
      item.text = (await dlg.ariaSnapshot({ timeout: 8000 }).catch(() => "")).slice(0, 5000);
      // comboboxes / help icons inside the dialog: open to read the options, never choose one
      const inner = dlg.locator("[role=combobox]");
      const opts: string[] = [];
      for (let i = 0, n = Math.min(await inner.count(), 6); i < n; i++) {
        const cb = inner.nth(i);
        const cbb = await bbox(cb);
        if (!cbb) continue;
        await cb.click({ timeout: 3000 }).catch(() => {});
        const pop = await popper(page);
        if (pop) {
          const pb = await bbox(pop);
          const name = ((await cb.getAttribute("aria-label", { timeout: 500 }).catch(() => null)) || (await cb.innerText().catch(() => "")) || `select${i + 1}`).replace(/\s+/g, " ").trim().slice(0, 50);
          const listText = (await pop.innerText().catch(() => "")).replace(/\n+/g, " | ").trim().slice(0, 400);
          opts.push(`${name}: ${listText || "(รายการว่าง — ไม่มีตัวเลือกบนเดโม)"}`);
          if (pb) item.images.push(await snap(page, `${rel}-sel${i + 1}`, clampRect(union(cbb, pb), 16)));
        }
        await page.keyboard.press("Escape"); // closes only the list; the dialog stays
        await page.waitForTimeout(300);
        if (!(await dlg.isVisible().catch(() => false))) {
          // Escape closed the whole dialog (not just the list): open it again for the next field
          await t.click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(900);
          if (!(await dlg.isVisible().catch(() => false))) break;
        }
      }
      item.options = opts;
      // leave without saving
      for (let k = 0; k < 3 && (await page.locator("[role=dialog]").last().isVisible().catch(() => false)); k++) {
        const leave = page.getByRole("button", { name: /^(ออกโดยไม่บันทึก|ละทิ้ง|ออก)$/ }).last();
        if (k > 0 && (await leave.isVisible().catch(() => false))) await leave.click().catch(() => {});
        else await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
      }
      return item;
    }
    // select / date / menu / help: click, read, close
    await t.click({ timeout: 4000 });
    const pop = await popper(page);
    if (!pop) {
      item.text = "ไม่มีรายการ/คำอธิบายเด้งขึ้น";
      await page.keyboard.press("Escape");
      return item;
    }
    const pb = await bbox(pop);
    item.text = dedupeHalf((await pop.innerText().catch(() => "")).replace(/\n+/g, " | ").replace(/\s+/g, " ").trim()).slice(0, 700);
    if (c.kind === "select" || c.kind === "menu") {
      item.options = (await pop.locator("[role=option], [role=menuitem], li").allInnerTexts().catch(() => [])).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 40);
    }
    item.images.push(await snap(page, rel, clampRect(pb ? union(tb, pb) : tb, 18)));
    // date pickers: also show it USED (a start and an end day picked, never confirmed) — local UI state only
    if (c.kind === "date" && pb) {
      try {
        const days = pop.locator("button:not([disabled])").filter({ hasText: /^\d{1,2}$/ });
        const n = await days.count();
        const pick = async (want: string, from = 0) => {
          for (let i = from; i < n; i++) if ((await days.nth(i).innerText()).trim() === want) { await days.nth(i).click({ timeout: 2000 }); return i; }
          return -1;
        };
        const i1 = await pick("10");
        if (i1 >= 0 && (await pick("18", i1 + 1)) >= 0) {
          await page.waitForTimeout(400);
          const pb2 = await bbox(pop);
          item.images.push(await snap(page, `${rel}-range`, clampRect(pb2 ? union(tb, pb2) : tb, 18)));
          item.text += " | (ทดลองเลือกช่วงวันที่ 10–18 โดยไม่กดยืนยัน)";
        }
      } catch {}
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    return item;
  } catch (e) {
    item.text = `ข้าม: ${firstLine(e)}`;
    await page.keyboard.press("Escape").catch(() => {});
    return item;
  }
}

export async function sweep(page: Page, slug: string, view: string, label: string): Promise<View> {
  const out: View = { view, label, items: [] };
  await page.waitForTimeout(400);
  const cands = (await candidates(page, MAIN)).sort((a, b) => Object.keys(CAP).indexOf(a.kind) - Object.keys(CAP).indexOf(b.kind));
  let i = 0;
  for (const c of cands) {
    const it = await probe(page, slug, view, String(++i).padStart(2, "0"), c);
    if (it) out.items.push(it);
    // a stray dialog / navigation must not leak into the next probe
    if (await page.getByRole("dialog").last().isVisible().catch(() => false)) await page.keyboard.press("Escape").catch(() => {});
  }
  if (UI.REGIONS) out.items.push(...(await regions(page, slug, view)));
  console.log(`    ${view.padEnd(6)} ${label}: ${out.items.length} ส่วน (${[...new Set(out.items.map((x) => x.kind))].join(", ")})`);
  return out;
}

/** One zoomed crop per card/panel (a bordered, rounded box that has its own heading). */
export async function regions(page: Page, slug: string, view: string): Promise<Item[]> {
  const found = (await page.locator(MAIN).first().evaluate((root) => {
    const out: { n: number; label: string }[] = [];
    const seen = new Set<Element>();
    let n = 0;
    // cards of this UI = the parent of every ".table-section-body" (header + body, drawn with a 1px ring, no border);
    // other pages fall back to bordered + rounded boxes
    const chosen: Element[] = [];
    const add = (p: Element | null) => {
      if (!p || out.length >= 10 || chosen.some((c) => c === p || c.contains(p) || p.contains(c))) return;
      const r = p.getBoundingClientRect();
      if (r.width < 220 || r.height < 70) return;
      chosen.push(p);
      p.setAttribute("data-card", String(++n));
      const label = ((p as HTMLElement).innerText || "").split(String.fromCharCode(10)).map((t) => t.trim()).find((t) => t.length > 1) || "";
      out.push({ n, label: label.slice(0, 60) });
    };
    root.querySelectorAll("[class*=table-section-body]").forEach((e) => add(e.parentElement));
    if (!out.length) {
      root.querySelectorAll("div, section, article").forEach((p) => {
        const cs = getComputedStyle(p);
        if (parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderTopLeftRadius) > 0) add(p);
      });
    }
    return out;
  })) as { n: number; label: string }[];
  const items: Item[] = [];
  for (const f of found) {
    const el = page.locator(`[data-card="${f.n}"]`).first();
    const id = `${view}-card${String(f.n).padStart(2, "0")}`;
    const file = path.join(UI.OUT, slug, "ui", id, "dark.png");
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      await el.evaluate((e) => {
        e.scrollIntoView({ block: "start", inline: "start" });
        // wide tables sit in horizontally scrollable boxes: show them from their first column
        e.querySelectorAll<HTMLElement>("*").forEach((c) => { if (c.scrollLeft > 0) c.scrollLeft = 0; });
        if (e.scrollLeft > 0) e.scrollLeft = 0;
      });
      await maskSensitive(page);
      await page.waitForTimeout(250);
      // sticky / fixed bars (top bar, sub-menu tabs, table headers outside the card) must not cover the crop
      const hidden = await el.evaluate((card) => {
        const list: HTMLElement[] = [];
        document.querySelectorAll<HTMLElement>("body *").forEach((e) => {
          if (e === card || card.contains(e) || e.contains(card)) return;
          const pos = getComputedStyle(e).position;
          if ((pos === "fixed" || pos === "sticky") && e.getBoundingClientRect().width > 0) {
            list.push(e);
            e.setAttribute("data-was-vis", e.style.visibility || "-");
            e.style.visibility = "hidden";
          }
        });
        return list.length;
      });
      const box = await el.boundingBox();
      if (!box || box.width < 40 || box.height < 30) throw new Error("card not visible");
      // very tall scroll areas: keep the top part (what a reader sees first), never a mostly-black giant
      const vp = CONFIG.viewport;
      const clip = { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.min(box.width, vp.width - Math.max(0, box.x)), height: Math.min(box.height, vp.height - Math.max(0, box.y), 1400) };
      await page.screenshot({ path: file, clip });
      if (hidden) await page.evaluate(() => document.querySelectorAll<HTMLElement>("[data-was-vis]").forEach((e) => { const v = e.getAttribute("data-was-vis"); e.style.visibility = v === "-" ? "" : (v as string); e.removeAttribute("data-was-vis"); }));
      items.push({ id, kind: "region", label: f.label || `ส่วนที่ ${f.n}`, images: [`${slug}/ui/${id}`], text: ((await el.innerText().catch(() => "")) as string).replace(/s+/g, " ").slice(0, 600) });
    } catch {}
  }
  return items;
}

export function report(slug: string, v: View) {
  if (!UI.DUMP) return;
  mkdirSync(UI.DUMP, { recursive: true });
  const lines = [`# ${slug} / ${v.view} — ${v.label}  (component probes)`, ""];
  for (const it of v.items) {
    lines.push(`## [${it.id}] ${it.kind}: ${it.label}`);
    if (it.images.length) lines.push(`images: ${it.images.map((i) => "/screenshots/" + i + "/dark.png").join("  ")}`);
    if (it.options?.length) lines.push(`options/rows:\n  - ${it.options.join("\n  - ")}`);
    if (it.text) lines.push(`text: ${it.text}`);
    lines.push("");
  }
  writeFileSync(path.join(UI.DUMP, `${slug}__${v.view}__ui.txt`), lines.join("\n"));
}
