import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
const b = await chromium.launch({ channel: "msedge" });
const results = [];
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:4173");
  await p.getByText("Analyze a chart").click();
  for (const t of JSON.parse(readFileSync("benchmark-data/ground-truth.json"))
    .charts) {
    await p
      .locator("[role=dialog] input[type=file]")
      .setInputFiles("benchmark-data/" + t.image);
    await p
      .getByRole("button", { name: "Choose image", disabled: false })
      .waitFor();
    const [v, z] = await p
      .locator("[role=dialog] label input")
      .evaluateAll((ns) => ns.map((n) => n.value));
    const expected = t.bars.map((x) => x.value);
    const got = v.split(", ").map(Number);
    const pass =
      +z === t.axis.min && JSON.stringify(got) === JSON.stringify(expected);
    results.push({
      id: t.id,
      expected,
      got,
      baseline: t.axis.min,
      read: +z,
      pass,
    });
    console.log(t.id, expected.join(","), t.axis.min, "=>", v, z, pass);
  }
  writeFileSync("docs/results.json", JSON.stringify(results, null, 2));
} finally {
  await b.close();
}
