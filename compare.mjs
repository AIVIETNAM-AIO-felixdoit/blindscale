import { chromium } from "playwright";
import { createServer } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
execFileSync(process.execPath, ["benchmark.mjs"], { stdio: "inherit" });
const truth = JSON.parse(
  readFileSync("benchmark-data/ground-truth.json", "utf8"),
);
const server = await createServer({
  server: { host: "127.0.0.1", port: 5193, open: false },
  logLevel: "error",
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0], { timeout: 120000 });
  const results = [];
  for (const t of truth.charts) {
    const out = await page.evaluate(async (image) => {
      const { scan } = await import("/ocr.ts");
      const { calibrate } = await import("/geometry.ts");
      const blob = await (await fetch("/benchmark-data/" + image)).blob();
      const { firstPass, shape, fit } = await scan(
        new File([blob], image, { type: "image/png" }),
        () => {},
      );
      const first = calibrate(shape, firstPass);
      return {
        single: first ?? null,
        full: fit ?? null,
        initialTicks: firstPass
          .filter((w) => w.x < shape?.edge)
          .map((w) => w.n),
      };
    }, t.image);
    const expected = t.bars.map((b) => b.value);
    const score = (fit) => {
      if (!fit || fit.numbers.length !== expected.length)
        return { complete: false, withinTolerance: false };
      const errors = expected.map(
        (n, i) => Math.abs(n - fit.numbers[i]) / (t.axis.max - t.axis.min),
      );
      return {
        complete: fit.base === t.axis.min,
        withinTolerance:
          fit.base === t.axis.min && Math.max(...errors) <= 0.015,
        maxError: Math.max(...errors),
      };
    };
    const row = {
      id: t.id,
      expected,
      axis: t.axis,
      ...out,
      singleScore: score(out.single),
      fullScore: score(out.full),
    };
    results.push(row);
    console.log(
      t.id,
      row.singleScore.withinTolerance,
      row.fullScore.withinTolerance,
    );
  }
  for (const key of ["singleScore", "fullScore"])
    console.log(
      key,
      results.filter((r) => r[key].complete).length,
      results.filter((r) => r[key].withinTolerance).length,
    );
  writeFileSync(
    "docs/comparison.json",
    JSON.stringify({ seed: truth.seed, results }, null, 2) + "\n",
  );
} finally {
  await browser?.close();
  await server.close();
}
