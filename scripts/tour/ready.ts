import type { Page } from "playwright";
import { CONFIG } from "./config";

/**
 * Open a back-office path and wait until the real UI is on screen:
 * past the "Loading components…" splash, no spinner/skeleton left, network quiet.
 * Throws if the session expired (redirected to the login page) — never tries to log in.
 */
export async function openReady(page: Page, p: string) {
  await page.goto(CONFIG.baseURL + p, { waitUntil: "load", timeout: 60_000 });
  await waitReady(page);
}

export async function waitReady(page: Page) {
  if (/\/(auth\/)?(login|signin)/i.test(new URL(page.url()).pathname)) {
    throw new Error("session หมดอายุ — ให้ผู้ใช้รัน `npm run tour:login` ใหม่");
  }
  // inner <main> only exists once the app shell has mounted
  await page.locator("main main").first().waitFor({ timeout: 40_000 }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  await page.getByText(/Loading components/i).first().waitFor({ state: "hidden", timeout: 20_000 }).catch(() => {});
  // skeletons / spinners that are still animating
  await page
    .waitForFunction(() => !document.querySelector("main [class*=animate-pulse], main [class*=animate-spin], main [aria-busy=true]"), null, { timeout: 15_000 })
    .catch(() => {});
  if (/\/(auth\/)?(login|signin)/i.test(new URL(page.url()).pathname)) {
    throw new Error("session หมดอายุ — ให้ผู้ใช้รัน `npm run tour:login` ใหม่");
  }
  await page.waitForTimeout(CONFIG.settleMs + 600);
}
