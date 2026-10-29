"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import MiniSearch from "minisearch";
import { CornerDownLeft, FileText, Hash, Search, X } from "lucide-react";
import SYN from "../lib/search-synonyms.json";

type Doc = { id: string; href: string; group: string; page: string; heading: string; num: string; level: number; text: string };
type Hit = Doc & { score: number };

const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("th", { granularity: "word" }) : null;

/** Thai has no spaces between words, so split with the browser's Thai dictionary (falls back to whitespace). */
const tokenize = (s: string): string[] => {
  const t = s.toLowerCase();
  if (!seg) return t.split(/[\s/,.;:()[\]"'“”]+/).filter(Boolean);
  return [...seg.segment(t)].filter((x) => x.isWordLike).map((x) => x.segment);
};

/** query → query + synonyms ("ฝาก" also finds "เติมเงิน", "deposit") */
const expand = (q: string) => {
  const extra: string[] = [];
  const low = q.toLowerCase();
  for (const group of SYN as string[][]) if (group.some((w) => low.includes(w.toLowerCase()))) extra.push(...group);
  return extra;
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function Mark({ text, terms }: { text: string; terms: string[] }) {
  const ts = terms.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!ts.length) return <>{text}</>;
  const re = new RegExp(`(${ts.map(esc).join("|")})`, "gi");
  return (
    <>
      {text.split(re).map((p, i) =>
        i % 2 ? (
          <mark key={i} className="rounded-sm bg-selected px-0.5 text-[var(--link-foreground)]">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  );
}

const snippet = (text: string, terms: string[]) => {
  const low = text.toLowerCase();
  let at = -1;
  for (const t of terms) {
    const i = low.indexOf(t.toLowerCase());
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return text.slice(0, 120);
  const s = Math.max(0, at - 40);
  return (s > 0 ? "…" : "") + text.slice(s, s + 150) + (s + 150 < text.length ? "…" : "");
};

/** after navigating, scroll to the heading and flash it so the reader sees where the hit is */
function reveal(path: string, hash: string) {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  let tries = 0;
  const tick = () => {
    // wait for the target page to be the one on screen (route transition committed)
    const el = window.location.pathname === path && id ? document.getElementById(id) : null;
    if (el) {
      el.scrollIntoView({ block: "start" });
      el.classList.remove("search-flash");
      void el.offsetWidth;
      el.classList.add("search-flash");
    } else if (id && tries++ < 100) setTimeout(tick, 80);
  };
  tick();
}

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // index is fetched lazily the first time the dialog opens
  useEffect(() => {
    if (!open || docs) return;
    fetch("/search-index.json")
      .then((r) => r.json())
      .then(setDocs)
      .catch(() => setDocs([]));
  }, [open, docs]);

  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const engine = useMemo(() => {
    if (!docs) return null;
    const ms = new MiniSearch<Doc>({
      fields: ["heading", "page", "text"],
      storeFields: [],
      tokenize,
      searchOptions: { boost: { heading: 4, page: 2 }, prefix: true, combineWith: "AND" },
    });
    ms.addAll(docs);
    return ms;
  }, [docs]);

  const { hits, terms } = useMemo(() => {
    const query = q.trim();
    if (!engine || !docs || !query) return { hits: [] as Hit[], terms: [] as string[] };
    const byId = new Map(docs.map((d) => [d.id, d]));
    const found = new Map<string, Hit>();
    const add = (id: string, score: number) => {
      const d = byId.get(id);
      if (d && !found.has(id)) found.set(id, { ...d, score });
    };
    let r = engine.search(query);
    if (!r.length) r = engine.search(query, { combineWith: "OR" });
    r.forEach((x) => add(x.id as string, x.score));
    // substring fallback: Thai words the segmenter splits differently from the typed query
    const low = query.toLowerCase();
    for (const d of docs) {
      if (found.has(d.id)) continue;
      const inHead = d.heading.toLowerCase().includes(low);
      if (inHead || d.text.toLowerCase().includes(low)) add(d.id, inHead ? 5 : 1);
    }
    // synonyms add lower-ranked hits
    for (const w of expand(query)) for (const x of engine.search(w)) add(x.id as string, x.score * 0.4);
    const hits = [...found.values()].sort((a, b) => b.score - a.score).slice(0, 40);
    return { hits, terms: [...new Set([query, ...tokenize(query)])] };
  }, [q, engine, docs]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const go = (h: Hit) => {
    onClose();
    const [path, hash = ""] = h.href.split("#");
    if (path === window.location.pathname) history.replaceState(null, "", h.href);
    else router.push(h.href);
    reveal(path, hash);
  };

  if (!open) return null;

  // group hits by page, in order of each page's best hit
  const groups: { page: string; group: string; items: { h: Hit; i: number }[] }[] = [];
  hits.forEach((h, i) => {
    let g = groups.find((x) => x.page === h.page);
    if (!g) groups.push((g = { page: h.page, group: h.group, items: [] }));
    g.items.push({ h, i });
  });
  // keyboard order must follow what is drawn
  const ordered = groups.flatMap((g) => g.items.map((x) => x.h));
  const index = new Map(ordered.map((h, i) => [h.id, i]));

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-3 pt-[10vh]" role="dialog" aria-modal="true" aria-label="ค้นหาในคู่มือ">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative flex max-h-[75vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-sidebar shadow-2xl">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="size-4 shrink-0 text-faint" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.nativeEvent.isComposing) return;
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(s + 1, ordered.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(s - 1, 0));
              } else if (e.key === "Enter" && ordered[sel]) go(ordered[sel]);
            }}
            placeholder="ค้นหาในคู่มือ เช่น ฝากเงิน, สร้างแอดมิน, ตั๋ว…"
            className="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-faint"
          />
          <button onClick={onClose} className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent" aria-label="ปิด">
            <X className="size-4" />
          </button>
        </div>

        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-2">
          {!docs && <div className="p-6 text-center text-sm text-faint">กำลังโหลดดัชนีค้นหา…</div>}
          {docs && !q.trim() && <div className="p-6 text-center text-sm text-faint">พิมพ์คำที่ต้องการหา ระบบจะค้นทั้งหัวข้อ เนื้อหา ขั้นตอน และข้อควรรู้</div>}
          {docs && q.trim() && !hits.length && <div className="p-6 text-center text-sm text-faint">ไม่พบ “{q}” — ลองใช้คำที่สั้นลง หรือคำที่เกี่ยวข้อง</div>}
          {groups.map((g) => (
            <div key={g.page} className="mb-2">
              <div className="flex items-center gap-1.5 px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
                <FileText className="size-3" />
                {g.group ? `${g.group} › ` : ""}
                {g.page}
              </div>
              {g.items.map(({ h }) => {
                const i = index.get(h.id)!;
                const on = i === sel;
                return (
                  <button
                    key={h.id}
                    data-i={i}
                    onMouseMove={() => setSel(i)}
                    onClick={() => go(h)}
                    className={`block w-full rounded-lg px-2.5 py-2 text-left ${on ? "bg-accent" : ""}`}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Hash className="size-3.5 shrink-0 text-faint" />
                      {h.num && <span className="tabular-nums text-muted-foreground">{h.num}</span>}
                      <span className="min-w-0 truncate">
                        <Mark text={h.heading} terms={terms} />
                      </span>
                      {on && <CornerDownLeft className="ml-auto size-3.5 shrink-0 text-faint" />}
                    </div>
                    {h.text && (
                      <div className="mt-0.5 line-clamp-2 pl-5 text-[13px] leading-5 text-muted-foreground">
                        <Mark text={snippet(h.text, terms)} terms={terms} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 border-t border-border px-3 py-1.5 text-[11px] text-faint">
          <span>↑↓ เลือก</span>
          <span>Enter เปิด</span>
          <span>Esc ปิด</span>
          {hits.length > 0 && <span className="ml-auto">{hits.length} รายการ</span>}
        </div>
      </div>
    </div>
  );
}

/** Ctrl/⌘+K or "/" (outside inputs) opens the search */
export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open]);
}
