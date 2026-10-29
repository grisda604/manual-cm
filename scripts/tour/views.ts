import type { Page } from "playwright";
import { CONFIG } from "./config";
import { waitReady } from "./ready";

/** The page's own content area (the inner <main>, without the app shell). */
export const MAIN = "main:not(:has(main))";

export const firstLine = (e: unknown) => String((e as Error).message ?? e).split(/\r?\n/)[0];

export async function clickTab(page: Page, tl: number, idx: number) {
  const tab = page.locator(`${MAIN} [data-doc-tl="${tl}"] [role=tab]`).nth(idx);
  await tab.scrollIntoViewIfNeeded({ timeout: 5_000 });
  await tab.click({ timeout: 8_000 });
  await page.waitForTimeout(CONFIG.settleMs);
  await waitReady(page);
}

/** Tabs (not filters inside side panels / dialogs) and sub-menu links currently visible in the inner <main>. */
export async function collect(page: Page) {
  const here = new URL(page.url()).pathname;
  const tabs: { tl: number; idx: number; label: string; selected: boolean }[] = await page.locator(MAIN).first().evaluate((main) => {
    const out: { tl: number; idx: number; label: string; selected: boolean }[] = [];
    let n = 0;
    main.querySelectorAll("[role=tablist]").forEach((tl) => {
      if (tl.closest("aside, [role=complementary], [role=dialog], table")) return;
      const items = [...tl.querySelectorAll("[role=tab]")];
      if (items.length < 2 || items.length > 12) return;
      tl.setAttribute("data-doc-tl", String(n));
      items.forEach((t, idx) =>
        out.push({ tl: n, idx, label: (t.textContent || "").trim().replace(/\s+/g, " "), selected: t.getAttribute("aria-selected") === "true" || t.getAttribute("data-state") === "active" }),
      );
      n++;
    });
    return out;
  });
  const links: { label: string; href: string }[] = await page.locator(MAIN).first().evaluate((main) => {
    const seen = new Set<string>();
    const out: { label: string; href: string }[] = [];
    main.querySelectorAll("nav a[href^='/']").forEach((a) => {
      const href = a.getAttribute("href")!;
      if (seen.has(href)) return;
      seen.add(href);
      const text = (a.textContent || "").trim() || a.getAttribute("aria-label") || a.getAttribute("title") || href.split("/").pop() || href;
      out.push({ label: text.replace(/\s+/g, " "), href });
    });
    return out;
  });
  return { tabs, links: links.filter((l) => l.href.split("?")[0] !== here) };
}

