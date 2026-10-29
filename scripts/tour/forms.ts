/**
 * Form rules probe: finds out what each form in the tours really accepts, WITHOUT submitting anything.
 *   npm run forms:probe                    # every form listed in FORMS
 *   npm run forms:probe -- --only=create-user,add-bank --out=<dir>
 *
 * For every field it records: label, placeholder, input type / inputmode / maxlength / min / max, required marks,
 * what the field actually keeps when junk is typed (digits only? max length? letters / symbols allowed?),
 * the options of every select, and the text of every "คำอธิบาย" help icon. Result: <out>/<id>.json + <id>.md
 *
 * SAFETY: new throw-away context per form, ALL non-GET/HEAD/OPTIONS requests aborted, the submit button is never
 * clicked and nothing is picked from a select. Typed junk never leaves the browser.
 */
import { chromium, type Browser, type Locator, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CONFIG } from "./config";
import { openReady, waitReady } from "./ready";
import { MAIN, firstLine } from "./views";

type Form = { id: string; path: string; open?: { css?: string; button?: string }; scope: "dialog" | "page" };

/** Every form that appears in a tour. `open` = what to click first (omit when the form is already on the page). */
const FORMS: Form[] = [
  { id: "create-user", path: "/users", open: { button: "สร้างผู้ใช้งาน" }, scope: "dialog" },
  { id: "deposit-manual", path: "/deposits", open: { button: "ฝากเงินให้ลูกค้า" }, scope: "dialog" },
  { id: "deposit-slip", path: "/deposits", open: { button: "ฝากด้วยสลิป" }, scope: "dialog" },
  { id: "add-bank", path: "/banks", open: { button: "เพิ่มบัญชี" }, scope: "dialog" },
  { id: "add-admin", path: "/admins", open: { button: "เพิ่มแอดมิน" }, scope: "dialog" },
  { id: "create-promotion", path: "/promotions", open: { button: "สร้างโปรโมชั่น" }, scope: "page" },
  { id: "user-credit", path: "/users", open: { css: '[aria-label^="เพิ่มเครดิตให้"]' }, scope: "dialog" },
  { id: "add-coupon", path: "/coupon", open: { button: "สร้างคูปอง" }, scope: "dialog" },
  { id: "add-activity", path: "/activities", open: { button: "สร้างกิจกรรม" }, scope: "dialog" },
  { id: "add-banner", path: "/settings/banners", open: { button: "เพิ่มแบนเนอร์" }, scope: "dialog" },
  { id: "add-popup", path: "/settings/popups", open: { button: "เพิ่มป็อปอัพ" }, scope: "page" },
  { id: "add-channel", path: "/settings/channels", open: { button: "เพิ่มช่องทาง" }, scope: "dialog" },
  { id: "vip-edit", path: "/vip", open: { css: '[aria-label^="แก้ไข VIP"]' }, scope: "dialog" },
  { id: "site-settings", path: "/settings/site", scope: "page" },
];

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : true];
  }),
) as Record<string, string | true>;
const ONLY = typeof args.only === "string" ? args.only.split(",") : null;
const OUT = typeof args.out === "string" ? args.out : "forms-report";

/** Thai letters, Latin letters, digits, symbols, spaces — long enough to hit any maxlength. */
const JUNK = "ก1ab-! 0123456789012345678901234567890";
const DECIMAL = "12.345.67abc";

type Field = {
  label: string;
  kind: string;
  placeholder?: string;
  type?: string;
  inputmode?: string;
  maxlength?: number;
  min?: string;
  max?: string;
  required?: boolean;
  after_junk?: string;
  behaviour?: string;
  options?: string[];
  help?: string;
};

function describe(value: string, typed: string): string {
  if (value === typed) return "รับทุกตัวอักษรที่พิมพ์ (ไม่กรอง ไม่จำกัดความยาวในช่วงทดสอบ)";
  const parts: string[] = [];
  if (/^\d+$/.test(value)) parts.push(`รับ **ตัวเลขเท่านั้น** (ตัวอักษร/สัญลักษณ์/ช่องว่างถูกตัดทิ้ง)`);
  else if (/^[\d.]+$/.test(value)) parts.push("รับเฉพาะตัวเลขและจุดทศนิยม");
  else parts.push(`ถูกกรองเหลือ "${value.slice(0, 40)}"`);
  const digitsTyped = typed.replace(/\D/g, "").length;
  if (/^[\d.]+$/.test(value) && value.length < digitsTyped) parts.push(`จำกัดไม่เกิน ${value.length} ตัว`);
  return parts.join(" · ");
}

async function newCtx(browser: Browser) {
  const ctx = await browser.newContext({ storageState: CONFIG.authFile, viewport: CONFIG.viewport, locale: "th-TH", timezoneId: "Asia/Bangkok" });
  await ctx.addInitScript("window.__name = (f) => f;");
  await ctx.route("**/*", (route) => {
    const m = route.request().method();
    return m === "GET" || m === "HEAD" || m === "OPTIONS" ? route.continue() : route.abort();
  });
  return ctx;
}

async function readHelp(page: Page, btn: Locator): Promise<string> {
  const tip = page.locator("[role=tooltip], [data-radix-popper-content-wrapper]").first();
  await btn.hover({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(600);
  let txt = await tip.innerText().catch(() => "");
  if (!txt) {
    await btn.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(600);
    txt = await tip.innerText().catch(() => "");
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  // radix prints the text twice (visible + sr-only copy)
  const t = txt.replace(/\s+/g, " ").trim();
  const half = Math.floor(t.length / 2);
  return t.length > 8 && t.slice(0, half).trim() === t.slice(half).trim() ? t.slice(0, half).trim() : t;
}

async function probe(page: Page, scope: Locator): Promise<{ fields: Field[]; text: string }> {
  const fields: Field[] = [];
  // tag every field once, in DOM order
  const tagged = (await scope.evaluate((root) => {
    const out: { n: number; kind: string; label: string }[] = [];
    let n = 0;
    const labelOf = (e: Element) => {
      const id = e.getAttribute("id");
      const byFor = id ? root.querySelector(`label[for="${id}"]`) : null;
      if (byFor?.textContent?.trim()) return byFor.textContent.trim();
      const aria = e.getAttribute("aria-label");
      if (aria && !/^create-|^add-/.test(aria)) return aria;
      let p: Element | null = e.parentElement;
      for (let i = 0; i < 5 && p && p !== root; i++, p = p.parentElement) {
        const l = p.querySelector("label, legend");
        if (l?.textContent?.trim()) return l.textContent.trim();
      }
      return e.getAttribute("placeholder") || aria || "";
    };
    root.querySelectorAll("input:not([type=hidden]):not([type=file]), textarea, [role=combobox], [role=switch], [role=radiogroup], [role=spinbutton]").forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      if (e.closest("[role=listbox]")) return;
      const tag = e.tagName.toLowerCase();
      const role = e.getAttribute("role");
      const kind = role === "combobox" ? "select" : role === "switch" ? "switch" : role === "radiogroup" ? "radios" : role === "spinbutton" ? "number" : tag === "textarea" ? "textarea" : (e as HTMLInputElement).type === "checkbox" ? "checkbox" : "text";
      e.setAttribute("data-fp", String(++n));
      out.push({ n, kind, label: labelOf(e).replace(/\s+/g, " ").slice(0, 80) });
    });
    return out;
  })) as { n: number; kind: string; label: string }[];

  for (const t of tagged) {
    const el = scope.locator(`[data-fp="${t.n}"]`).first();
    const f: Field = { label: t.label, kind: t.kind };
    try {
      if (t.kind === "select") {
        await el.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
        f.placeholder = (await el.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
        await el.click({ timeout: 3000 });
        await page.waitForTimeout(600);
        const list = page.locator("[role=listbox]").first();
        f.options = (await list.locator("[role=option]").allInnerTexts().catch(() => [])).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 40);
        if (!f.options.length) f.options = ["(รายการว่างบนเดโม)"];
        await page.keyboard.press("Escape");
        await page.waitForTimeout(250);
      } else if (t.kind === "switch" || t.kind === "checkbox") {
        f.behaviour = `สวิตช์/ช่องติ๊ก สถานะตอนเปิดหน้า: ${(await el.getAttribute("aria-checked").catch(() => null)) ?? (await el.isChecked().catch(() => false))}`;
      } else if (t.kind === "radios") {
        f.options = (await el.locator("[role=radio]").allInnerTexts().catch(() => [])).map((s) => s.replace(/\s+/g, " ").trim());
      } else {
        const a = await el.evaluate((e: any) => ({ type: e.type, ph: e.placeholder, im: e.inputMode, ml: e.maxLength, min: e.min, max: e.max, req: e.required || e.getAttribute("aria-required") === "true", ro: e.readOnly, dis: e.disabled }));
        f.type = a.type;
        f.placeholder = a.ph || undefined;
        f.inputmode = a.im || undefined;
        f.maxlength = a.ml > 0 ? a.ml : undefined;
        f.min = a.min || undefined;
        f.max = a.max || undefined;
        f.required = a.req || /\*/.test(t.label) || undefined;
        if (!a.ro && !a.dis && a.type !== "date" && a.type !== "datetime-local" && a.type !== "time") {
          await el.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
          await el.click({ timeout: 2000 });
          const money = /จำนวน|เงิน|ยอด|%|โบนัส|วงเงิน|ขั้นต่ำ|สูงสุด|มูลค่า|เทิร์น|เรต|ลำดับ|weight|น้ำหนัก/i.test(t.label + " " + (a.ph || ""));
          const typed = money ? DECIMAL : JUNK;
          await el.fill("");
          await el.pressSequentially(typed, { delay: 8 });
          const v = await el.inputValue();
          f.after_junk = v;
          f.behaviour = a.type === "password" ? `พิมพ์ข้อความทดสอบแล้วได้ความยาว ${v.length} ตัว (ไม่ตัด)` : describe(v, typed);
          await el.fill("");
        } else f.behaviour = a.type === "date" ? "ช่องวันที่" : "อ่านอย่างเดียว/ปิดใช้งาน";
      }
    } catch (e) {
      f.behaviour = `ข้าม: ${firstLine(e)}`;
      await page.keyboard.press("Escape").catch(() => {});
    }
    fields.push(f);
  }

  // help icons ("คำอธิบาย")
  const helps = scope.getByRole("button", { name: "คำอธิบาย" });
  const n = Math.min(await helps.count(), 12);
  for (let i = 0; i < n; i++) {
    const b = helps.nth(i);
    const owner = await b.evaluate((e) => {
      let p: Element | null = e.parentElement;
      for (let k = 0; k < 4 && p; k++, p = p.parentElement) {
        const l = p.querySelector("label, legend, h3, h4");
        if (l?.textContent?.trim()) return l.textContent.trim().replace(/\s+/g, " ").slice(0, 60);
      }
      return "";
    });
    const txt = await readHelp(page, b);
    const target = fields.find((x) => x.label === owner || owner.startsWith(x.label) || x.label.startsWith(owner));
    if (target && owner) target.help = txt;
    else fields.push({ label: owner || `(help ${i + 1})`, kind: "help", help: txt });
  }
  const text = ((await scope.innerText().catch(() => "")) as string).replace(/\n+/g, " | ").slice(0, 3000);
  return { fields, text };
}

function toMd(id: string, res: { fields: Field[]; text: string }) {
  const L = [`# ${id}`, ""];
  for (const f of res.fields) {
    L.push(`## ${f.label || "(ไม่มีชื่อ)"} — ${f.kind}`);
    if (f.placeholder) L.push(`- placeholder/ค่าเริ่มต้น: ${f.placeholder}`);
    if (f.type || f.inputmode) L.push(`- type=${f.type ?? ""} inputmode=${f.inputmode ?? ""} maxlength=${f.maxlength ?? "-"} min=${f.min ?? "-"} max=${f.max ?? "-"} required=${f.required ? "yes" : "-"}`);
    if (f.behaviour) L.push(`- พฤติกรรมเมื่อพิมพ์ข้อมูลทดสอบ: ${f.behaviour}${f.after_junk !== undefined ? `  (ผลลัพธ์: "${f.after_junk}")` : ""}`);
    if (f.options) L.push(`- ตัวเลือก: ${f.options.join(" | ")}`);
    if (f.help) L.push(`- ข้อความช่วยเหลือ (?): ${f.help}`);
    L.push("");
  }
  L.push("## ข้อความทั้งหมดในฟอร์ม", res.text, "");
  return L.join("\n");
}

(async () => {
  const browser = await chromium.launch({ headless: !args.headed });
  mkdirSync(OUT, { recursive: true });
  const forms = FORMS.filter((f) => !ONLY || ONLY.includes(f.id));
  console.log(`Form probes: ${forms.length} · out=${OUT}`);
  for (const f of forms) {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    try {
      await openReady(page, f.path);
      if (f.open) {
        const btn = f.open.css ? page.locator(f.open.css).first() : page.locator(MAIN).first().getByRole("button", { name: f.open.button!, exact: true }).first();
        await btn.click({ timeout: 8000 });
        await page.waitForTimeout(1500);
        await waitReady(page);
      }
      const scope = f.scope === "dialog" ? page.locator("[role=dialog]").last() : page.locator(MAIN).first();
      if (f.scope === "dialog" && !(await scope.isVisible().catch(() => false))) throw new Error("dialog did not open");
      const res = await probe(page, scope);
      writeFileSync(path.join(OUT, `${f.id}.json`), JSON.stringify(res, null, 2));
      writeFileSync(path.join(OUT, `${f.id}.md`), toMd(f.id, res));
      console.log(`  ✔ ${f.id}: ${res.fields.length} ช่อง`);
    } catch (e) {
      console.error(`  ✖ ${f.id}: ${firstLine(e)}`);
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
