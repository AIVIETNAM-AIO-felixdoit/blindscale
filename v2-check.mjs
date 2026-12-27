import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(15000);
  await p.goto(process.argv[2] || "http://127.0.0.1:4173");
  await p.getByText(/Baseline lab/).click();
  await p.getByRole("button", { name: "50", exact: true }).click();
  assert.equal(await p.locator("aside strong").innerText(), "2×");
  await p.getByText("Next multiplier").click();
  await p.getByRole("button", { name: "80", exact: true }).click();
  assert.equal(await p.locator("aside strong").innerText(), "5×");
  assert.equal(await p.locator("tbody tr").count(), 4);
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await p.screenshot({ path: "submission/06-lab.png" });
  await p.getByText("Analyze a chart").click();
  const upload = async (file) => {
    await p.locator("[role=dialog] input[type=file]").setInputFiles(file);
    await p
      .getByRole("button", { name: "Choose image", disabled: false })
      .waitFor();
    return p.locator("[role=dialog] label input").evaluateAll((ns) => ns.map((n) => n.value));
  };
  const original = await upload("docs/example.png");
  assert.deepEqual(original, ["100, 102, 101, 103, 105", "95"]);
  await p.getByLabel("Inspect bar 5").click();
  assert.match(await p.locator(".trace").innerText(), /Bar E/);
  await p.screenshot({ path: "submission/07-evidence.png" });
  await p.getByText("Hide overlay").click();
  assert.equal(await p.locator(".evidence rect").count(), 0);
  if (!process.argv[2]) {
    const samples = [];
    for (let i = 0; i < 4; i++) {
      const min = [95, 40, 2, 1500][i],
        step = [2, 10, 1, 100][i];
      const values = [1.25, 2.75, 2, 3.25, 4.25].map((n) => min + n * step);
      const png = await p.evaluate(
        ({ min, step, values, i }) => {
          const c = document.createElement("canvas");
          c.width = 700;
          c.height = 420;
          const g = c.getContext("2d");
          g.fillStyle = "#fff";
          g.fillRect(0, 0, 700, 420);
          g.font = "18px Arial";
          g.textAlign = "right";
          for (let j = 0; j <= 5; j++) {
            g.fillStyle = "#111";
            g.fillText(String(min + j * step), 80, 366 - 60 * j);
            g.fillStyle = "#dedede";
            g.fillRect(95, 360 - 60 * j, 565, 1);
          }
          values.forEach((v, j) => {
            const h = ((v - min) * 60) / step;
            g.fillStyle = i % 2 ? "#126e60" : "#b54b33";
            g.fillRect(115 + 110 * j, 360 - h, 70, h);
          });
          return c.toDataURL();
        },
        { min, step, values, i },
      );
      const [v, z] = await upload({
        name: "axis.png",
        mimeType: "image/png",
        buffer: Buffer.from(png.split(",")[1], "base64"),
      });
      const read = v.split(", ").map(Number);
      const withinTolerance =
        +z === min &&
        values.length === read.length &&
        values.every((n, j) => Math.abs(read[j] - n) <= step * 0.075);
      samples.push({ min, step, values, read, baseline: +z, withinTolerance });
    }
    writeFileSync("docs/cropped.json", JSON.stringify(samples, null, 2));
    console.log(samples.map((x) => x.withinTolerance));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= 390));
  console.log("V2 interactions verified");
} finally {
  await browser.close();
}
