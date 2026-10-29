"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type Item = { id: string; text: string; num: string; level: 2 | 3 };

const slug = (s: string) => s.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

/** Distance (px) below the top of the scroll area at which a heading counts as "current". */
const OFFSET = 96;

/**
 * "ในหน้านี้" — table of contents for the open article, highlights the section being read.
 * Reads the h2/h3 of `.doc`, gives them ids, and follows the scroll position of the page's scroll container.
 */
export function Toc() {
  const pathname = usePathname();
  const [items, setItems] = useState<Item[]>([]);
  const [active, setActive] = useState("");
  const [tick, setTick] = useState(0);

  // the new page may mount after the pathname changes — rebuild the list shortly after
  useEffect(() => {
    const ts = [120, 400, 1000].map((ms) => setTimeout(() => setTick((t) => t + 1), ms));
    return () => ts.forEach(clearTimeout);
  }, [pathname]);

  useEffect(() => {
    const heads = [...document.querySelectorAll<HTMLHeadingElement>(".doc h2, .doc h3")];
    const used = new Set<string>();
    let sec = 0;
    let sub = 0;
    const list: Item[] = heads.map((h) => {
      if (h.tagName === "H2") {
        sec++;
        sub = 0;
      } else sub++;
      const num = h.tagName === "H2" ? `${sec}.` : `${sec}.${sub}`;
      const text = (h.textContent || "").trim();
      let id = h.id || slug(text) || "section";
      for (let n = 2; used.has(id); n++) id = `${slug(text) || "section"}-${n}`;
      used.add(id);
      h.id = id;
      return { id, text, num, level: h.tagName === "H2" ? 2 : 3 };
    });
    setItems(list);
    setActive(list[0]?.id ?? "");

    const scroller = (document.querySelector(".doc")?.closest("main") as HTMLElement | null) ?? null;
    const onScroll = () => {
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      let current = list[0]?.id ?? "";
      for (const h of heads) {
        if (h.getBoundingClientRect().top - top <= OFFSET) current = h.id;
        else break;
      }
      // at the very bottom, the last section is the one being read even if its heading never reaches the offset
      if (scroller && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4 && list.length) current = list[list.length - 1].id;
      setActive(current);
    };
    onScroll();
    const target: HTMLElement | Window = scroller ?? window;
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname, tick]);

  if (items.length < 2) return null;

  return (
    <nav aria-label="ในหน้านี้" className="hidden xl:block xl:self-stretch">
      <div className="sticky top-2 max-h-[calc(100vh-7rem)] overflow-y-auto pr-1">
        <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-faint">ในหน้านี้</div>
        <ul className="!m-0 !list-none !p-0 border-l border-border text-[13px] leading-5">
          {items.map((it) => {
            const on = it.id === active;
            return (
              <li key={it.id} className="!m-0">
                <a
                  href={`#${it.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(it.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    history.replaceState(null, "", `#${it.id}`);
                    setActive(it.id);
                  }}
                  aria-current={on ? "location" : undefined}
                  className={`-ml-px block border-l-2 py-1.5 pr-2 no-underline transition-colors hover:!no-underline ${it.level === 3 ? "pl-6" : "pl-3 text-sm font-semibold"} ${
                    on ? "border-[var(--selected)] font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="mr-1.5 tabular-nums opacity-70">{it.num}</span>
                  {it.text}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
