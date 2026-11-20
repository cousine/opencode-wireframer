import { chromium } from "@playwright/test";

const url = process.env.APP_URL ?? "http://127.0.0.1:4317";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

await page.goto(url);
await page.getByRole("button", { name: "Load sample scene" }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: "docs/assets/m0-workspace.png" });

await browser.close();
console.log("Saved docs/assets/m0-workspace.png");
