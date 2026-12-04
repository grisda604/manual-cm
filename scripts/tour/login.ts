/**
 * Step 1 — log in once by hand, save the session for capture.ts.
 *   npm run tour:login
 * A real browser window opens. Log in yourself (this script never types credentials),
 * then come back to the terminal and press Enter.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import readline from "node:readline/promises";
import { CONFIG } from "./config";

(async () => {
  mkdirSync(".auth", { recursive: true });
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({ viewport: CONFIG.viewport, locale: "th-TH" });
  const page = await context.newPage();
  await page.goto(new URL(CONFIG.loginPath, CONFIG.baseURL).toString());

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  await rl.question(`\nเข้าสู่ระบบในหน้าต่าง Chromium ให้เรียบร้อย แล้วกด Enter ที่นี่… `);
  rl.close();

  await context.storageState({ path: CONFIG.authFile });
  console.log(`✔ บันทึก session ไว้ที่ ${CONFIG.authFile} (อย่า commit ไฟล์นี้)`);
  await browser.close();
})();
