import test from "node:test";
import assert from "node:assert/strict";
import { detectPie } from "../pie.ts";

// Render a scene by supersampling `shade(x, y) -> [r,g,b] | null` (null = white).
function render(w, h, shade, ss = 3) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0,
        g = 0,
        b = 0;
      for (let j = 0; j < ss; j++)
        for (let i = 0; i < ss; i++) {
          const c = shade(x + (i + 0.5) / ss, y + (j + 0.5) / ss) || [255, 255, 255];
          r += c[0];
          g += c[1];
          b += c[2];
        }
      const k = (y * w + x) * 4;
      px[k] = Math.round(r / ss / ss);
      px[k + 1] = Math.round(g / ss / ss);
      px[k + 2] = Math.round(b / ss / ss);
      px[k + 3] = 255;
    }
  return px;
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// Pie drawn clockwise from 12 o'clock, rotated by `offset` turns.
function pieShade(cx, cy, r, parts, offset = 0) {
  const total = parts.reduce((s, p) => s + p[1], 0);
  return (x, y) => {
    const dx = x - cx,
      dy = y - cy;
    if (dx * dx + dy * dy > r * r) return null;
    let t = Math.atan2(dx, -dy) / (2 * Math.PI) - offset;
    t = ((t % 1) + 1) % 1;
    let acc = 0;
    for (const [c, v] of parts) {
      acc += v / total;
      if (t < acc) return rgb(c);
    }
    return rgb(parts.at(-1)[0]);
  };
}
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("reads slice colors and shares clockwise from 12 o'clock", () => {
  const parts = [["#e41a1c", 40], ["#377eb8", 30], ["#4daf4a", 20], ["#ffd92f", 10]];
  const out = detectPie(render(300, 300, pieShade(150, 150, 120, parts)), 300, 300);
  assert.ok(out);
  near(out.cx, 150, 1);
  near(out.cy, 150, 1);
  near(out.r, 120, 1.5);
  assert.deepEqual(out.slices.map((s) => s.color), parts.map((p) => p[0]));
  out.slices.forEach((s, i) => near(s.percent, parts[i][1], 0.6));
  near(out.slices.reduce((s, v) => s + v.percent, 0), 100, 0.01);
});

test("off-center pie in a wide image, many slices incl. a 2% sliver", () => {
  const parts = [["#1b9e77", 25], ["#d95f02", 2], ["#7570b3", 18], ["#e7298a", 15],
    ["#66a61e", 20], ["#a6761d", 10], ["#666666", 10]];
  const out = detectPie(render(520, 340, pieShade(330, 160, 130, parts)), 520, 340);
  assert.ok(out);
  near(out.cx, 330, 1);
  near(out.cy, 160, 1);
  assert.equal(out.slices.length, 7);
  out.slices.forEach((s, i) => {
    assert.equal(s.color, parts[i][0]);
    near(s.percent, parts[i][1], 0.7);
  });
});

test("merges a slice that straddles 12 o'clock and same-color neighbors", () => {
  // Red covers 20% before 12 and 10% after it; blue and green follow.
  const parts = [["#e41a1c", 10], ["#377eb8", 30], ["#4daf4a", 40], ["#e41a1c", 20]];
  const out = detectPie(render(300, 300, pieShade(150, 150, 120, parts)), 300, 300);
  assert.ok(out);
  assert.deepEqual(out.slices.map((s) => s.color), ["#e41a1c", "#377eb8", "#4daf4a"]);
  near(out.slices[0].percent, 30, 0.6);
  near(out.slices[1].percent, 30, 0.6);
  near(out.slices[2].percent, 40, 0.6);
});

test("merges adjacent equal colors away from the seam", () => {
  const parts = [["#377eb8", 30], ["#4daf4a", 20], ["#4daf4a", 15], ["#ffd92f", 35]];
  const out = detectPie(render(300, 300, pieShade(150, 150, 110, parts)), 300, 300);
  assert.ok(out);
  assert.deepEqual(out.slices.map((s) => s.color), ["#377eb8", "#4daf4a", "#ffd92f"]);
  near(out.slices[1].percent, 35, 0.6);
});

test("rotated pie starts with the slice that covers 12 o'clock", () => {
  const parts = [["#e41a1c", 50], ["#377eb8", 50]];
  const out = detectPie(render(300, 300, pieShade(150, 150, 120, parts, 0.75)), 300, 300);
  assert.ok(out);
  // Blue covers 12 o'clock when the pie is turned a quarter back.
  assert.equal(out.slices[0].color, "#e41a1c");
  near(out.slices[0].percent, 50, 0.6);
});

test("dark theme colors on white and very light slices", () => {
  const parts = [["#000000", 25], ["#f0e442", 25], ["#cc79a7", 50]];
  const out = detectPie(render(260, 260, pieShade(130, 130, 100, parts)), 260, 260);
  assert.ok(out);
  assert.deepEqual(out.slices.map((s) => s.color), parts.map((p) => p[0]));
});

test("tolerates small text-like specks outside the pie", () => {
  const parts = [["#e41a1c", 60], ["#377eb8", 40]];
  const base = pieShade(150, 160, 110, parts);
  const shade = (x, y) =>
    x > 10 && x < 40 && y > 8 && y < 14 ? [20, 20, 20] : base(x, y);
  const out = detectPie(render(300, 320, shade), 300, 320);
  assert.ok(out);
  assert.equal(out.slices.length, 2);
});

test("rejects rectangles, ellipses, and a bar chart", () => {
  const rect = () => [31, 119, 180];
  assert.equal(detectPie(render(300, 300, (x, y) => (x > 40 && x < 260 && y > 40 && y < 260 ? rect() : null)), 300, 300), null);
  const two = (x, y) =>
    x > 40 && x < 260 && y > 40 && y < 260 ? (x < 150 ? [200, 30, 30] : [30, 30, 200]) : null;
  assert.equal(detectPie(render(300, 300, two), 300, 300), null);
  const ellipse = (x, y) => {
    const dx = (x - 150) / 130,
      dy = (y - 150) / 80;
    return dx * dx + dy * dy < 1 ? (x < 150 ? [200, 30, 30] : [30, 30, 200]) : null;
  };
  assert.equal(detectPie(render(300, 300, ellipse), 300, 300), null);
  const bars = (x, y) => {
    const i = Math.floor((x - 30) / 50);
    if (x < 30 || i > 4 || (x - 30) % 50 > 40) return null;
    return y > 280 - [100, 200, 150, 80, 220][i] && y < 280 ? [31, 119, 180] : null;
  };
  assert.equal(detectPie(render(300, 300, bars), 300, 300), null);
});

test("rejects blank, a single-color disc, a donut and a missing wedge", () => {
  assert.equal(detectPie(new Uint8ClampedArray(200 * 200 * 4).fill(255), 200, 200), null);
  const disc = (x, y) => ((x - 100) ** 2 + (y - 100) ** 2 < 80 ** 2 ? [30, 140, 60] : null);
  assert.equal(detectPie(render(200, 200, disc), 200, 200), null);
  const parts = [["#e41a1c", 50], ["#377eb8", 50]];
  const p = pieShade(100, 100, 80, parts);
  const donut = (x, y) => ((x - 100) ** 2 + (y - 100) ** 2 < 35 ** 2 ? null : p(x, y));
  assert.equal(detectPie(render(200, 200, donut), 200, 200), null);
  const wedge = (x, y) => (x > 100 && y < 100 ? null : p(x, y));
  assert.equal(detectPie(render(200, 200, wedge), 200, 200), null);
});

test("rejects two pies, gradients and noise", () => {
  const a = pieShade(80, 100, 60, [["#e41a1c", 50], ["#377eb8", 50]]);
  const b = pieShade(220, 100, 60, [["#4daf4a", 50], ["#ffd92f", 50]]);
  assert.equal(detectPie(render(300, 200, (x, y) => a(x, y) || b(x, y)), 300, 200), null);
  const grad = (x, y) => {
    if ((x - 100) ** 2 + (y - 100) ** 2 > 80 ** 2) return null;
    const t = Math.atan2(x - 100, 100 - y) / (2 * Math.PI) + 0.5;
    return [Math.round(40 + 200 * t), 80, Math.round(220 - 180 * t)];
  };
  assert.equal(detectPie(render(200, 200, grad), 200, 200), null);
  let s = 12345;
  const px = new Uint8ClampedArray(200 * 200 * 4);
  for (let i = 0; i < px.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    px[i] = i % 4 === 3 ? 255 : s >>> 24;
  }
  assert.equal(detectPie(px, 200, 200), null);
});

test("rejects invalid input", () => {
  assert.equal(detectPie(new Uint8ClampedArray(10), 200, 200), null);
  assert.equal(detectPie(new Uint8ClampedArray(16), 2, 2), null);
});
