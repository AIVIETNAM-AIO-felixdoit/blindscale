import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("docs", { recursive: true });
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  p.on("pageerror", console.error);
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await p.goto("http://127.0.0.1:4173");
  await p.waitForSelector("article");
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "docs/compare.png", fullPage: true });
  await p.locator(".plot svg").first().screenshot({ path: "docs/example.png" });
  await p.getByText("Analyze a chart").click();
  await p.locator("[role=dialog] input[type=file]").setInputFiles("docs/example.png");
  await p
    .getByRole("button", { name: "Choose image", disabled: false })
    .waitFor();
  console.log(await p.getByRole("status").innerText());
  const fields = p.locator("[role=dialog] label input");
  console.log(await fields.evaluateAll((es) => es.map((e) => e.value)));
  await p.screenshot({ path: "docs/read.png" });
  await fields.first().fill("100,102,101,103,105");
  await fields.last().fill("95");
  await p.getByText("Confirm and compare").click();
  assert.equal(await p.locator("aside strong").textContent(), "20×");
  await p.getByText("How it works").click();
  await p.screenshot({ path: "docs/formula.png" });
  await p.getByText("Try a zero baseline").click();
  assert.equal(await p.locator("aside strong").textContent(), "1×");
  const dl = p.waitForEvent("download");
  await p.getByText("Report", { exact: true }).click();
  console.log((await dl).suggestedFilename());
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= 390));
} finally {
  await browser.close();
}
