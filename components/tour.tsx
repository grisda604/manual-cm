"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, LayoutList, Presentation } from "lucide-react";

type Manifest = {
  id: string;
  title: string;
  themes: ("dark" | "light")[];
  capturedAt: string;
  steps: { n: number; title: string; description: string; tips?: string[]; image: string }[];
};

/**
 * Step-by-step tutorial from screenshots captured by `npm run tour:capture`.
 *   <Tour id="create-user" />            slideshow (default)
 *   <Tour id="create-user" mode="list" /> every step stacked — good for print/PDF
 */
/** "ข้อควรรู้" list under a step — bold segments written as **text** */
function Tips({ tips }: { tips?: string[] }) {
  if (!tips?.length) return null;
  const bold = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
  return (
    <div className="mt-5">
      <div className="mb-2 text-sm font-semibold text-foreground">ข้อควรรู้ / การกรอกข้อมูล</div>
      <ul className="!m-0 !list-disc space-y-2 !pl-5 text-sm leading-relaxed text-muted-foreground lg:text-[15px]">
        {tips.map((x, i) => (
          <li key={i} className="!m-0">{bold(x)}</li>
        ))}
      </ul>
    </div>
  );
}

export function Tour({ id, mode: initial = "slides" }: { id: string; mode?: "slides" | "list" }) {
  const [m, setM] = useState<Manifest | null>(null);
  const [err, setErr] = useState(false);
  const [i, setI] = useState(0);
  const [mode, setMode] = useState(initial);


  useEffect(() => {
    fetch(`/tours/${id}/manifest.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setM)
      .catch(() => setErr(true));
  }, [id]);

  if (err)
    return (
      <div className="my-5 rounded-xl border border-dashed border-hairline p-6 text-center text-sm text-faint">
        ยังไม่มีภาพของ tour <code>{id}</code> — รัน <code>npm run tour:capture -- --only={id}</code>
      </div>
    );
  if (!m) return <div className="my-5 aspect-[16/10] animate-pulse rounded-xl bg-muted" />;

  // screenshots are always the dark set (see Screenshot in docs.tsx)
  const theme = m.themes.includes("dark") ? "dark" : m.themes[0];
  const src = (img: string) => `/tours/${id}/${theme}/${img}`;
  const s = m.steps[i];

  const toggle = (
    <button
      onClick={() => setMode(mode === "slides" ? "list" : "slides")}
      className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      {mode === "slides" ? <LayoutList className="size-3.5" /> : <Presentation className="size-3.5" />}
      {mode === "slides" ? "ดูทุกขั้นตอน" : "ดูทีละขั้น"}
    </button>
  );

  if (mode === "list")
    return (
      <div className="my-6">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-semibold">{m.title}</div>
          {toggle}
        </div>
        <ol className="!list-none !pl-0 divide-y divide-border border-y border-border">
          {m.steps.map((st) => (
            <li key={st.n} className="!my-0 py-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
              <div className="mb-2 lg:col-start-2 lg:row-start-1 lg:mb-0">
                <span className="inline-block rounded-full bg-selected px-2.5 py-0.5 text-xs font-semibold text-[var(--link-foreground)]">{st.n}</span>
                <div className="mt-2 text-base font-semibold leading-snug lg:text-lg">{st.title}</div>
                {st.description && <p className="!mt-2 text-sm leading-relaxed text-muted-foreground lg:text-base">{st.description}</p>}
                <Tips tips={st.tips} />
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src(st.image)} alt={st.title} loading="lazy" className="w-full rounded-xl border border-border lg:col-start-1 lg:row-start-1" />
            </li>
          ))}
        </ol>
      </div>
    );

  return (
    <div className="my-6 overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="min-w-0 truncate text-sm font-semibold">{m.title}</div>
        {toggle}
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src(s.image)} alt={s.title} className="block w-full" />
      <div className="flex flex-col gap-3 border-t border-border px-5 py-4 lg:border-l lg:border-t-0">
      <div>
        <span className="inline-block rounded-full bg-selected px-2.5 py-0.5 text-xs font-semibold text-[var(--link-foreground)]">
          {s.n}/{m.steps.length}
        </span>
        <div className="mt-2.5 min-w-0">
          <div className="text-base font-semibold leading-snug lg:text-lg">{s.title}</div>
          {s.description && <div className="mt-1 text-sm leading-relaxed text-muted-foreground lg:text-base">{s.description}</div>}
          <Tips tips={s.tips} />
        </div>
      </div>
        <div className="flex shrink-0 gap-1 lg:mt-auto">
          <button
            disabled={i === 0}
            onClick={() => setI(i - 1)}
            className="grid size-8 place-items-center rounded-lg border border-border hover:bg-accent disabled:opacity-40"
            aria-label="ก่อนหน้า"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            disabled={i === m.steps.length - 1}
            onClick={() => setI(i + 1)}
            className="grid size-8 place-items-center rounded-lg border border-border hover:bg-accent disabled:opacity-40"
            aria-label="ถัดไป"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      </div>
      <div className="flex gap-1 px-4 pb-3 pt-3 lg:border-t lg:border-border">
        {m.steps.map((st, k) => (
          <button
            key={st.n}
            onClick={() => setI(k)}
            className={`h-1 flex-1 rounded-full ${k <= i ? "bg-selected" : "bg-muted"}`}
            aria-label={`ขั้นที่ ${st.n}`}
          />
        ))}
      </div>
    </div>
  );
}
