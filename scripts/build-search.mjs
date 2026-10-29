/**
 * Builds public/search-index.json for the sidebar search (components/search.tsx).
 * One record per ## / ### section of every docs page; ids match lib/heading-ids.json so a hit can link to /docs/<slug>#<id>.
 * Also folds in the text of <Tour id="…"/> steps (public/tours/<id>/manifest.json) and the hover/tooltip texts
 * captured in public/screenshots/<slug>/ui.json.
 *   node scripts/build-search.mjs        (runs automatically before `npm run dev` / `npm run build`)
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const IDS = JSON.parse(readFileSync(path.join(ROOT, "lib/heading-ids.json"), "utf8"));

// nav.ts -> href -> { group, title }
const nav = {};
{
  const src = readFileSync(path.join(ROOT, "components/nav.ts"), "utf8");
  let group = "";
  for (const line of src.split("\n")) {
    const g = line.match(/^\s*title:\s*"([^"]+)",?\s*$/);
    if (g) group = g[1];
    const re = /\{\s*title:\s*"([^"]+)",\s*href:\s*"([^"]+)"\s*\}/g;
    let m;
    while ((m = re.exec(line))) nav[m[2]] = { group, title: m[1] };
  }
}

const readJson = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);

const tourText = (id) => {
  const m = readJson(path.join(ROOT, "public/tours", id, "manifest.json"));
  if (!m) return "";
  return [m.title, ...m.steps.flatMap((s) => [s.title, s.description, ...(s.tips ?? [])])].filter(Boolean).join(" ");
};

const clean = (s) =>
  s
    .replace(/<Screenshot\b[^>]*\/>/g, (tag) => {
      const attr = (k) => tag.match(new RegExp(`${k}="([^"]*)"`))?.[1] ?? "";
      return ` ${attr("caption") || attr("alt")} `;
    })
    .replace(/<[^>]+>/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>|#]+/g, " ")
    .replace(/^\s*-{3,}\s*$/gm, " ")
    .replace(/\s+/g, " ")
    .trim();

const docs = [];
const pages = [];
const appPage = path.join(ROOT, "app/page.mdx");
if (existsSync(appPage)) pages.push({ href: "/", file: appPage });
for (const d of readdirSync(path.join(ROOT, "app/docs"))) {
  const f = path.join(ROOT, "app/docs", d, "page.mdx");
  if (existsSync(f)) pages.push({ href: `/docs/${d}`, slug: d, file: f });
}

for (const p of pages) {
  const meta = nav[p.href] ?? { group: "", title: p.slug ?? p.href };
  const lines = readFileSync(p.file, "utf8").split("\n");
  const used = new Set();
  let n = 0, sec = 0, sub = 0, fence = false;
  let cur = { heading: meta.title, id: "", num: "", level: 1, body: [] };
  const out = [];
  const flush = () => {
    const text = clean(cur.body.join("\n").replace(/<Tour\s+id="([^"]+)"[^>]*\/>/g, (_, id) => ` ${tourText(id)} `));
    if (text || cur.id) out.push({ ...cur, text });
  };
  for (const raw of lines) {
    if (raw.startsWith("```")) fence = !fence;
    const h = !fence && raw.match(/^(##|###)\s+(.*)$/);
    if (h) {
      flush();
      n++;
      const level = h[1].length;
      if (level === 2) { sec++; sub = 0; } else sub++;
      const heading = h[2].trim().replace(/\s+/g, " ");
      const base = IDS[heading] || `section-${n}`;
      let id = base;
      for (let k = 2; used.has(id); k++) id = `${base}-${k}`;
      used.add(id);
      cur = { heading, id, num: level === 2 ? `${sec}.` : `${sec}.${sub}`, level, body: [] };
    } else if (!/^(import|export)\s/.test(raw)) cur.body.push(raw);
  }
  flush();

  // hover / tooltip / component texts captured by ui:capture
  const ui = p.slug ? readJson(path.join(ROOT, "public/screenshots", p.slug, "ui.json")) : null;
  const extra = [];
  for (const v of ui?.views ?? []) for (const it of v.items ?? []) {
    const t = [it.label, it.text].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    if (t && t.length > 3) extra.push(t.slice(0, 220));
  }

  out.forEach((o, i) => {
    docs.push({
      id: `${p.href}#${o.id || "top"}`,
      href: o.id ? `${p.href}#${o.id}` : p.href,
      group: meta.group,
      page: meta.title,
      heading: o.heading,
      num: o.num,
      level: o.level,
      text: i === 0 && extra.length ? `${o.text} ${[...new Set(extra)].join(" ")}`.trim() : o.text,
    });
  });
}

writeFileSync(path.join(ROOT, "public/search-index.json"), JSON.stringify(docs));
const kb = Math.round(Buffer.byteLength(JSON.stringify(docs)) / 1024);
console.log(`[search] ${docs.length} sections from ${pages.length} pages · ${kb} KB`);
