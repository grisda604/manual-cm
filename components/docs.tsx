"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight, Info, Lightbulb, OctagonAlert, ImageIcon } from "lucide-react";
import { FLAT } from "./nav";

/* Card wrapper used by the docs layout — same look as the back office cards */
export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-border bg-card text-card-foreground ${className}`}>{children}</div>;
}

const CALLOUT = {
  info: { icon: Info, cls: "border-shift-sky/40 bg-shift-sky/10 text-shift-sky", label: "ข้อมูล" },
  tip: { icon: Lightbulb, cls: "border-shift-emerald/40 bg-shift-emerald/10 text-shift-emerald", label: "เคล็ดลับ" },
  warning: { icon: AlertTriangle, cls: "border-warning/40 bg-warning/10 text-warning", label: "ข้อควรระวัง" },
  danger: { icon: OctagonAlert, cls: "border-destructive/40 bg-destructive/10 text-destructive", label: "สำคัญ" },
} as const;

export function Callout({
  type = "info",
  title,
  children,
}: {
  type?: keyof typeof CALLOUT;
  title?: string;
  children: React.ReactNode;
}) {
  const c = CALLOUT[type];
  const Icon = c.icon;
  return (
    <div className={`my-4 flex gap-3 rounded-lg border px-4 py-3 ${c.cls}`}>
      <Icon className="mt-1 size-4 shrink-0" />
      <div className="min-w-0 text-sm text-foreground [&>p]:my-1">
        <div className="font-semibold">{title ?? c.label}</div>
        {children}
      </div>
    </div>
  );
}

export function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="my-4 !list-none !pl-0 [counter-reset:step]">{children}</ol>;
}

export function Step({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <li className="relative !my-0 border-l border-divider pb-5 pl-8 last:border-transparent [counter-increment:step] before:absolute before:-left-3 before:top-0 before:grid before:size-6 before:place-items-center before:rounded-full before:border before:border-hairline before:bg-card before:text-xs before:font-semibold before:content-[counter(step)]">
      <div className="font-medium leading-6">{title}</div>
      {children && <div className="text-sm text-muted-foreground [&>p]:my-1">{children}</div>}
    </li>
  );
}

/**
 * <Screenshot slug="users" alt="..." /> shows /screenshots/<slug>/<theme>.png (from `npm run pages:capture`);
 * add sub="s1" for a sub-page / tab (/screenshots/<slug>/s1/<theme>.png — keys are listed in <slug>/manifest.json),
 * following the site theme. Or pass src="/screenshots/xxx.png" for a hand-made image.
 */
// `wide` only matters to rehype-split (keeps a very wide strip full width instead of putting it beside text)
export function Screenshot({ slug, sub, src, alt, caption }: { slug?: string; sub?: string; src?: string; alt: string; caption?: string; wide?: boolean }) {
  // captured screenshots are always the back office dark theme, whatever theme the manual itself uses
  const theme = "dark";
  const [zoomed, setZoomed] = useState(false);
  const [natural, setNatural] = useState(0);
  const url = src ?? (slug ? `/screenshots/${slug}/${sub ? sub + "/" : ""}${theme}.png` : undefined);
  // zoom crops (layout / ui) are captured at 3x: show them at their real size instead of stretching to the column
  const crop = !!url && /\/(layout|ui)\//.test(url);
  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setZoomed(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomed]);
  const onError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    // only the dark set is captured for sub-pages: fall back to it when the light image is missing
    const img = e.currentTarget;
    if (img.src.includes("/light.png")) img.src = img.src.replace("/light.png", "/dark.png");
  };
  return (
    <figure className="my-5">
      <div className={`overflow-hidden rounded-xl border border-border bg-surface ${crop ? "w-fit max-w-full" : ""}`}>
        {url ? (
          <button type="button" onClick={() => setZoomed(true)} className="block w-full cursor-zoom-in" aria-label={`ขยายภาพ: ${alt}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={alt}
              className={crop ? "block h-auto max-w-full" : "block w-full"}
              style={crop && natural ? { width: natural / 3 } : undefined}
              ref={(el) => {
                // the image may already be loaded before React attached onLoad (cache / SSR)
                if (crop && el && el.complete && el.naturalWidth && el.naturalWidth !== natural) setNatural(el.naturalWidth);
              }}
              onLoad={(e) => crop && setNatural(e.currentTarget.naturalWidth)}
              onError={onError}
            />
          </button>
        ) : (
          <div className="grid aspect-video place-items-center text-faint">
            <div className="flex flex-col items-center gap-2 text-xs">
              <ImageIcon className="size-6" />
              รอใส่ภาพหน้าจอ: {alt}
            </div>
          </div>
        )}
      </div>
      {caption && <figcaption className="mt-2 text-center text-xs text-faint">{caption}</figcaption>}
      {zoomed && url && (
        <div className="fixed inset-0 z-[100] grid cursor-zoom-out place-items-center bg-black/85 p-4" onClick={() => setZoomed(false)} role="dialog" aria-label={alt}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={alt} className="max-h-full max-w-full rounded-lg object-contain" onError={onError} />
        </div>
      )}
    </figure>
  );
}

/** Field reference table: rows = [field, description, required?] */
export function Fields({ rows }: { rows: [string, string, boolean?][] }) {
  // Show the "required" column only for form-field tables (rows with a 3rd value)
  const form = rows.some((r) => r.length > 2);
  return (
    <div className="my-4 overflow-x-auto rounded-xl border border-border">
      <table className="!my-0">
        <thead className="bg-muted/50">
          <tr>
            <th>{form ? "ช่องข้อมูล" : "คอลัมน์"}</th>
            <th>คำอธิบาย</th>
            {form && <th className="w-20">จำเป็น</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(([f, d, req]) => (
            <tr key={f}>
              <td className="font-medium whitespace-nowrap">{f}</td>
              <td className="text-muted-foreground">{d}</td>
              {form && <td>{req ? <Badge tone="rose">จำเป็น</Badge> : <span className="text-faint">—</span>}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TONES = {
  violet: "bg-shift-violet/15 text-shift-violet",
  amber: "bg-shift-amber/15 text-shift-amber",
  sky: "bg-shift-sky/15 text-shift-sky",
  emerald: "bg-shift-emerald/15 text-shift-emerald",
  rose: "bg-shift-rose/15 text-shift-rose",
  slate: "bg-shift-slate/15 text-shift-slate",
} as const;

export function Badge({ tone = "slate", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <span className={`inline-flex h-5 items-center rounded-full px-2 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>
      {children}
    </span>
  );
}

/** UI label as it appears on screen, e.g. <Ui>บันทึก</Ui> */
export function Ui({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-hairline bg-muted px-1.5 py-px text-[0.8125rem] font-medium text-foreground">
      {children}
    </span>
  );
}

export function Pager() {
  const pathname = usePathname();
  const i = FLAT.findIndex((x) => x.href === pathname);
  if (i < 0) return null;
  const prev = FLAT[i - 1];
  const next = FLAT[i + 1];
  return (
    <div className="mt-10 grid gap-3 sm:grid-cols-2">
      {prev ? (
        <Link href={prev.href} className="group rounded-xl border border-border bg-card p-4 hover:border-hairline">
          <div className="flex items-center gap-1 text-xs text-faint"><ChevronLeft className="size-3" /> ก่อนหน้า</div>
          <div className="mt-1 font-medium group-hover:text-link">{prev.title}</div>
        </Link>
      ) : <span />}
      {next && (
        <Link href={next.href} className="group rounded-xl border border-border bg-card p-4 text-right hover:border-hairline">
          <div className="flex items-center justify-end gap-1 text-xs text-faint">ถัดไป <ChevronRight className="size-3" /></div>
          <div className="mt-1 font-medium group-hover:text-link">{next.title}</div>
        </Link>
      )}
    </div>
  );
}
