import test from "node:test";
import assert from "node:assert/strict";
import {
  analyze,
  tickRows,
  calibrate,
  mergeWords,
  missingRows,
} from "../geometry.ts";

const W = 800,
  H = 500;
function canvas(bg = [255, 255, 255]) {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < px.length; i += 4) {
    px[i] = bg[0];
    px[i + 1] = bg[1];
    px[i + 2] = bg[2];
    px[i + 3] = 255;
  }
  const rect = (x, y, w, h, c) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const k = (j * W + i) * 4;
        px[k] = c[0];
        px[k + 1] = c[1];
        px[k + 2] = c[2];
      }
  };
  return { px, rect };
}
// Stand-in for text: separated blocks right aligned to `right`.
function label(rect, right, cy, digits, ink) {
  let x = right;
  for (let d = 0; d < digits; d++) {
    x -= 7;
    rect(x, cy - 5, 5, 10, ink);
    x -= 0;
  }
}
// Linear axis: 0 at foot, `top` at y = foot - span.
function chart({ ticks, values, bg, bar, ink, grid = true, title = true }) {
  const { px, rect } = canvas(bg);
  const foot = 440,
    span = 360;
  const max = Math.max(...ticks);
  const yOf = (v) => Math.round(foot - (v / max) * span);
  if (grid) for (const t of ticks) rect(90, yOf(t), 700, 1, [200, 200, 200]);
  rect(90, 60, 2, foot - 60, ink); // axis line
  const slot = 140;
  values.forEach((v, i) => {
    const top = yOf(v);
    rect(90 + 28 + i * slot, top, 84, foot - top, bar);
  });
  for (const t of ticks) {
    label(rect, 82, yOf(t), String(t).length, ink);
    rect(86, yOf(t), 4, 1, ink); // tick mark
  }
  if (title) {
    // rotated axis title: short vertical fragments at the far left
    for (let k = 0; k < 6; k++) rect(14, 150 + k * 22, 10, 14, ink);
  }
  return { px, yOf, foot };
}

const base = { ticks: [0, 2, 4, 6, 8, 10], values: [3, 7, 9, 5] };
const light = {
  ...base,
  bg: [255, 255, 255],
  bar: [31, 119, 180],
  ink: [30, 30, 30],
};

test("analyze finds bars, foot and edge from pixels", () => {
  const { px } = chart(light);
  const s = analyze(px, W, H);
  assert.equal(s.best.length, 4);
  assert.equal(s.dark, false);
  assert.ok(Math.abs(s.edge - 90) <= 2);
});

test("tickRows finds every tick line incl. single digits, ignores title and gridlines", () => {
  const { px, yOf } = chart(light);
  const s = analyze(px, W, H);
  const rows = tickRows(px, W, H, s);
  assert.equal(rows.length, base.ticks.length);
  rows.forEach((r, i) => {
    const expected = yOf(base.ticks[base.ticks.length - 1 - i]);
    assert.ok(Math.abs((r.y0 + r.y1) / 2 - expected) <= 1.5);
    assert.ok(r.x1 <= s.edge);
  });
});

test("tickRows works on a dark theme and without gridlines", () => {
  const { px } = chart({
    ...base,
    bg: [30, 30, 46],
    bar: [79, 195, 247],
    ink: [230, 230, 230],
    grid: false,
  });
  const s = analyze(px, W, H);
  assert.equal(s.dark, true);
  assert.equal(tickRows(px, W, H, s).length, base.ticks.length);
});

test("tickRows returns nothing without a shape", () => {
  assert.deepEqual(tickRows(new Uint8ClampedArray(16), 2, 2, undefined), []);
});

test("missingRows and mergeWords fill in skipped single digit ticks", () => {
  const { px, yOf } = chart(light);
  const s = analyze(px, W, H);
  const rows = tickRows(px, W, H, s);
  // Sparse OCR only saw the two-digit tick.
  const first = [{ n: 10, x: 60, y: yOf(10), c: 90 }];
  const miss = missingRows(rows, first, s);
  assert.equal(miss.length, rows.length - 1);
  const extra = rows.map((r, i) => ({
    n: 10 - i * 2,
    x: r.x0,
    y: (r.y0 + r.y1) / 2,
    c: 80,
  }));
  const merged = mergeWords(first, extra, s);
  assert.equal(merged.length, rows.length);
  assert.deepEqual(merged.map((v) => v.n).sort((a, b) => a - b), [
    0, 2, 4, 6, 8, 10,
  ]);
});

test("calibrate recovers values from fallback ticks", () => {
  const { px, yOf } = chart(light);
  const s = analyze(px, W, H);
  const words = base.ticks.map((n) => ({ n, x: 70, y: yOf(n), c: 80 }));
  const fit = calibrate(s, words);
  assert.equal(fit.base, 0);
  fit.numbers.forEach((v, i) => assert.ok(Math.abs(v - base.values[i]) < 0.1));
});

test("calibrate tolerates one misread tick and a missing zero tick", () => {
  const { px, yOf } = chart(light);
  const s = analyze(px, W, H);
  const words = [2, 4, 6, 8, 10].map((n) => ({ n, x: 70, y: yOf(n), c: 80 }));
  words[2] = { ...words[2], n: 9 }; // 6 read as 9
  const fit = calibrate(s, words);
  assert.ok(fit);
  assert.equal(fit.base, 0);
  fit.numbers.forEach((v, i) => assert.ok(Math.abs(v - base.values[i]) < 0.15));
});

test("calibrate gives up on too little or inconsistent evidence", () => {
  const { px, yOf } = chart(light);
  const s = analyze(px, W, H);
  assert.equal(calibrate(s, [{ n: 4, x: 70, y: yOf(4), c: 80 }]), undefined);
  assert.equal(calibrate(undefined, []), undefined);
  const flat = [10, 10, 10].map((n, i) => ({ n, x: 70, y: yOf(2 * i), c: 80 }));
  assert.equal(calibrate(s, flat), undefined);
});

test("calibrate keeps the most confident reading of a repeated tick", () => {
  const { px, yOf } = chart(light);
  const s = analyze(px, W, H);
  const words = base.ticks.map((n) => ({ n, x: 70, y: yOf(n), c: 80 }));
  words.push({ n: 7, x: 72, y: yOf(4) + 1, c: 20 });
  const fit = calibrate(s, words);
  assert.ok(fit);
  assert.ok(Math.abs(fit.numbers[0] - 3) < 0.1);
});
