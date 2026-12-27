import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("submission", { recursive: true });
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(45000);
  p.on("pageerror", (e) => console.error(e));
  await p.goto(process.argv[2] || "http://127.0.0.1:4173");
  await p.evaluate(() => document.fonts.ready);
  mkdirSync("submission", { recursive: true });
  const click = (t) => p.getByRole("button", { name: t, exact: true }).click();
  const snap = async (n) => {
    await p.waitForTimeout(1200);
    await p.screenshot({ path: "submission/" + n + ".png" });
  };
  async function pdf(n) {
    const dl = p.waitForEvent("download");
    await click("Download PDF");
    const path = "submission/" + n + ".pdf";
    await (await dl).saveAs(path);
    assert.equal(
      (await PDFDocument.load(readFileSync(path))).getPageCount(),
      1,
    );
  }
  await click("Investigate");
  assert.equal(await p.locator(".warn").count(), 4);
  await snap("08-headline");
  await click("Reconstruct reality");
  await snap("09-rebuilt");
  await pdf("Timeline");
  await click("Pie charts");
  await snap("10-pie");
  await pdf("Slices");
  const file = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 420;
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 420, 420);
    let a = -Math.PI / 2;
    for (const [v, col] of [
      [0.5, "#e75932"],
      [0.3, "#116353"],
      [0.2, "#eeb449"],
    ]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(210, 210);
      g.arc(210, 210, 170, a, a + v * Math.PI * 2);
      g.closePath();
      g.fill();
      a += v * Math.PI * 2;
    }
    return c.toDataURL();
  });
  await p
    .locator(".case input[type=file]")
    .setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: Buffer.from(file.split(",")[1], "base64"),
    });
  await p.locator(".sourcepie").waitFor();
  for (let i = 0; i < 3; i++)
    await p
      .getByLabel("Slice " + (i + 1) + " label")
      .fill(["30", "40", "30"][i]);
  assert.match(
    await p.locator(".case:visible h3").innerText(),
    /20(\.\d)? percentage/,
  );
  await p.setViewportSize({ width: 390, height: 844 });
  for (const t of ["Pie charts", "Investigate", "Bar charts"]) {
    await click(t);
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= 390), t);
  }
  await click("Analyze a chart");
  await p
    .locator("[role=dialog] input[type=file]")
    .setInputFiles("docs/example.png");
  await p.getByText("Investigate headline & timing").click();
  assert.equal(
    await p.getByLabel("Values, including any wider context").inputValue(),
    "100, 102, 101, 103, 105",
  );
  console.log("V3 timeline, two PDFs, pie upload, mobile, OCR handoff passed");
} finally {
  await b.close();
}
