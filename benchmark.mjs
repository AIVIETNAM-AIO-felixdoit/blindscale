// Deterministic chart benchmark generator.
// Usage: node benchmark.mjs   (writes benchmark-data/chart-XX.png and chart-XX.json, plus ground-truth.json)
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "benchmark-data",
);
const COUNT = 12;
const SEED = 20240611;
const WIDTH = 800;
const HEIGHT = 500;

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTES = [
  { bar: "#1f77b4", bg: "#ffffff", fg: "#222222" },
  { bar: "#d62728", bg: "#fafafa", fg: "#111111" },
  { bar: "#2ca02c", bg: "#ffffff", fg: "#333333" },
  { bar: "#ff7f0e", bg: "#fffaf0", fg: "#222222" },
  { bar: "#9467bd", bg: "#f5f5ff", fg: "#222222" },
  { bar: "#17becf", bg: "#ffffff", fg: "#1a1a1a" },
  { bar: "#8c564b", bg: "#fdf6ec", fg: "#2b2b2b" },
  { bar: "#e377c2", bg: "#ffffff", fg: "#222222" },
  { bar: "#7f7f7f", bg: "#ffffff", fg: "#000000" },
  { bar: "#bcbd22", bg: "#292929", fg: "#f0f0f0" },
  { bar: "#4fc3f7", bg: "#1e1e2e", fg: "#e6e6e6" },
  { bar: "#ef5350", bg: "#f0f4f8", fg: "#102030" },
];
const SCALES = [
  { min: 0, max: 10, step: 2, unit: "" },
  { min: 0, max: 100, step: 20, unit: "%" },
  { min: 0, max: 50, step: 10, unit: "" },
  { min: 0, max: 1000, step: 200, unit: "" },
  { min: 0, max: 5, step: 1, unit: "" },
  { min: 0, max: 250, step: 50, unit: "" },
  { min: 0, max: 10000, step: 2000, unit: "" },
  { min: 0, max: 1, step: 0.2, unit: "" },
  { min: 0, max: 200, step: 25, unit: "" },
  { min: 0, max: 60, step: 15, unit: "" },
  { min: 0, max: 500, step: 100, unit: "" },
  { min: 0, max: 20, step: 5, unit: "" },
];
const CATS = ["Alpha", "Beta", "Gamma", "Delta", "Eps", "Zeta", "Eta", "Theta"];
const TITLES = [
  "Sales",
  "Traffic",
  "Yield",
  "Load",
  "Score",
  "Output",
  "Demand",
  "Rate",
  "Usage",
  "Growth",
  "Volume",
  "Index",
];

function decimals(step) {
  const s = String(step);
  return s.includes(".") ? s.split(".")[1].length : 0;
}

function buildSpecs() {
  const rnd = mulberry32(SEED);
  return Array.from({ length: COUNT }, (_, i) => {
    const scale = SCALES[i % SCALES.length];
    const palette = PALETTES[i % PALETTES.length];
    const n = 4 + Math.floor(rnd() * 5); // 4..8 bars
    const span = scale.max - scale.min;
    const dec = decimals(scale.step) + (span <= 10 ? 1 : 0);
    const bars = Array.from({ length: n }, (_, k) => {
      const raw = scale.min + span * (0.1 + 0.85 * rnd());
      const value = Number(
        raw.toFixed(span <= 10 ? Math.max(dec, 1) : span <= 100 ? 1 : 0),
      );
      return { label: CATS[k], value };
    });
    const ticks = [];
    for (let v = scale.min; v <= scale.max + 1e-9; v += scale.step)
      ticks.push(Number(v.toFixed(6)));
    return {
      id: `chart-${String(i + 1).padStart(2, "0")}`,
      title: `${TITLES[i]} by Category`,
      yLabel: scale.unit ? `${TITLES[i]} (${scale.unit})` : TITLES[i],
      axis: {
        min: scale.min,
        max: scale.max,
        step: scale.step,
        unit: scale.unit,
        ticks,
      },
      colors: palette,
      bars,
    };
  });
}

// Runs in the browser. Returns a PNG data URL.
function renderInPage({ spec, width, height }) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d");
  const { axis, colors, bars } = spec;
  const font = (px, w = "") => `${w} ${px}px Arial, sans-serif`.trim();
  const m = { l: 90, r: 30, t: 60, b: 60 };
  const pw = width - m.l - m.r;
  const ph = height - m.t - m.b;
  const yOf = (v) => m.t + ph - ((v - axis.min) / (axis.max - axis.min)) * ph;
  const dec = (() => {
    const s = String(axis.step);
    return s.includes(".") ? s.split(".")[1].length : 0;
  })();

  g.fillStyle = colors.bg;
  g.fillRect(0, 0, width, height);
  g.fillStyle = colors.fg;
  g.strokeStyle = colors.fg;
  g.textBaseline = "middle";

  g.font = font(22, "bold");
  g.textAlign = "center";
  g.fillText(spec.title, width / 2, 28);

  g.font = font(14);
  g.textAlign = "right";
  g.lineWidth = 1;
  for (const t of axis.ticks) {
    const y = Math.round(yOf(t)) + 0.5;
    g.globalAlpha = 0.18;
    g.beginPath();
    g.moveTo(m.l, y);
    g.lineTo(m.l + pw, y);
    g.stroke();
    g.globalAlpha = 1;
    g.fillText(t.toFixed(dec), m.l - 10, y);
  }

  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(m.l, m.t);
  g.lineTo(m.l, m.t + ph);
  g.lineTo(m.l + pw, m.t + ph);
  g.stroke();

  const slot = pw / bars.length;
  const bw = slot * 0.6;
  g.textAlign = "center";
  bars.forEach((b, i) => {
    const x = m.l + slot * i + (slot - bw) / 2;
    const y = yOf(b.value);
    g.fillStyle = colors.bar;
    g.fillRect(x, y, bw, m.t + ph - y);
    g.fillStyle = colors.fg;
    g.font = font(14);
    g.fillText(b.label, x + bw / 2, m.t + ph + 20);
  });

  g.save();
  g.translate(18, m.t + ph / 2);
  g.rotate(-Math.PI / 2);
  g.font = font(14);
  g.textAlign = "center";
  g.fillText(spec.yLabel, 0, 0);
  g.restore();

  return c.toDataURL("image/png");
}

async function main() {
  const specs = buildSpecs();
  await mkdir(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    await page.setContent("<!doctype html><html><body></body></html>");

    const manifest = [];
    for (const spec of specs) {
      const dataUrl = await page.evaluate(renderInPage, {
        spec,
        width: WIDTH,
        height: HEIGHT,
      });
      const png = Buffer.from(dataUrl.split(",")[1], "base64");
      const truth = {
        ...spec,
        image: `${spec.id}.png`,
        width: WIDTH,
        height: HEIGHT,
      };
      await writeFile(path.join(OUT_DIR, truth.image), png);
      await writeFile(
        path.join(OUT_DIR, `${spec.id}.json`),
        JSON.stringify(truth, null, 2) + "\n",
      );
      manifest.push(truth);
      console.log(
        `wrote ${truth.image} (${spec.bars.length} bars, axis ${spec.axis.min}-${spec.axis.max})`,
      );
    }
    await writeFile(
      path.join(OUT_DIR, "ground-truth.json"),
      JSON.stringify({ seed: SEED, charts: manifest }, null, 2) + "\n",
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
