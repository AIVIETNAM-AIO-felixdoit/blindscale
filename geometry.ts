// Detect equal-width solid runs sharing a common foot. Ignore text and narrow axis lines.
// Pure functions below take raw RGBA pixels so they can be tested without a DOM.
export type Word = { x: number; y: number; n: number; c: number };
export type Box = { x0: number; x1: number; y0: number; y1: number };
export type Shape = ReturnType<typeof analyze>;

export function geometry(bitmap: ImageBitmap) {
  const c = document.createElement("canvas");
  const w = (c.width = bitmap.width),
    h = (c.height = bitmap.height);
  if (w * h > 12000000) return;
  const g = c.getContext("2d")!;
  g.fillStyle = "white";
  g.fillRect(0, 0, w, h);
  g.drawImage(bitmap, 0, 0);
  return analyze(g.getImageData(0, 0, w, h).data, w, h);
}

export function analyze(pixels: ArrayLike<number>, w: number, h: number) {
  const dist = (i: number, j: number) =>
    Math.max(...[0, 1, 2].map((k) => Math.abs(pixels[i + k] - pixels[j + k])));
  const runs: { x: number; y: number; start: number; end: number }[] = [];
  for (let x = 0; x < w; x++) {
    let start = 0;
    for (let y = 1; y <= h; y++) {
      const i = (start * w + x) * 4;
      if (y === h || dist(i, (y * w + x) * 4) > 9) {
        if (y - start > h * 0.038 && dist(i, 0) > 42)
          runs.push({ x, y, start, end: x });
        start = y;
      }
    }
  }
  const groups: typeof runs = [];
  for (const r of runs.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = groups.at(-1);
    if (
      last &&
      last.y === r.y &&
      last.end + 1 === r.x &&
      Math.abs(last.start - r.start) < 2
    )
      last.end = r.x;
    else groups.push(r);
  }
  const bars = groups.filter(
    (r) => r.end - r.x > w * 0.018 && r.end - r.x < w * 0.45,
  );
  const sets = bars.map((r) =>
    bars.filter(
      (s) =>
        Math.abs(s.y - r.y) < 3 &&
        Math.abs(s.end - s.x - r.end + r.x) < w * 0.012,
    ),
  );
  const best = sets.sort((a, b) => b.length - a.length)[0];
  if (!best || best.length < 2 || best.length > 8) return;
  best.sort((a, b) => a.x - b.x);
  const foot = best[0].y;
  const edge = Math.max(
    0,
    Math.floor(best[0].x - (best[1].x - best[0].end - 1) / 2),
  );
  const dark = pixels[0] + pixels[1] + pixels[2] < 380;
  return { best, foot, edge, dark, w, h };
}

// Find the boxes of text lines in the strip left of the first bar, one box per
// right-aligned tick label. Works from pixels only: no OCR, no known text.
export function tickRows(
  pixels: ArrayLike<number>,
  w: number,
  h: number,
  shape: Shape,
): Box[] {
  if (!shape) return [];
  const x1 = Math.min(shape.edge, w);
  const y1 = Math.min(h, Math.ceil(shape.foot + h * 0.03) + 1);
  if (x1 < 6 || y1 < 6) return [];
  const bg = [pixels[0], pixels[1], pixels[2]];
  const mask = new Uint8Array(x1 * y1);
  for (let y = 0; y < y1; y++)
    for (let x = 0; x < x1; x++) {
      const i = (y * w + x) * 4;
      const d = Math.max(
        Math.abs(pixels[i] - bg[0]),
        Math.abs(pixels[i + 1] - bg[1]),
        Math.abs(pixels[i + 2] - bg[2]),
      );
      mask[y * x1 + x] = d > 80 ? 1 : 0;
    }
  // Erase axis lines (tall columns) and gridlines (long horizontal runs).
  for (let x = 0; x < x1; x++) {
    let n = 0;
    for (let y = 0; y < y1; y++) n += mask[y * x1 + x];
    if (n > y1 * 0.4) for (let y = 0; y < y1; y++) mask[y * x1 + x] = 0;
  }
  const longRun = Math.max(14, Math.floor(x1 * 0.35));
  for (let y = 0; y < y1; y++) {
    let s = -1;
    for (let x = 0; x <= x1; x++) {
      const on = x < x1 && mask[y * x1 + x] === 1;
      if (on && s < 0) s = x;
      if (!on && s >= 0) {
        if (x - s >= longRun) for (let k = s; k < x; k++) mask[y * x1 + k] = 0;
        s = -1;
      }
    }
  }
  // Find the label column: cluster the strip's ink columns, then take the
  // rightmost cluster that contains a text-height band (tick marks are 1-2 rows
  // tall, so they never qualify). A rotated axis title lies further left.
  const bandsOf = (a: number, b: number) => {
    const out: [number, number][] = [];
    let open = -1,
      gap = 0;
    for (let y = 0; y <= y1; y++) {
      let any = false;
      if (y < y1)
        for (let x = a; x <= b && !any; x++) any = mask[y * x1 + x] === 1;
      if (any) {
        if (open < 0) open = y;
        gap = 0;
      } else if (open >= 0 && (++gap > 2 || y === y1)) {
        out.push([open, y - gap + 1]);
        open = -1;
      }
    }
    return out;
  };
  const colInk: number[] = [];
  for (let x = 0; x < x1; x++) {
    let n = 0;
    for (let y = 0; y < y1; y++) n += mask[y * x1 + x];
    colInk.push(n);
  }
  const G = Math.max(4, Math.round(w * 0.012));
  const clusters: { a: number; b: number }[] = [];
  for (let x = 0; x < x1; x++) {
    if (!colInk[x]) continue;
    const last = clusters.at(-1);
    if (last && x - last.b <= G) last.b = x;
    else clusters.push({ a: x, b: x });
  }
  const textBand = (v: [number, number]) => v[1] - v[0] >= 5;
  const col = clusters.filter((c) => bandsOf(c.a, c.b).some(textBand)).at(-1);
  if (!col) return [];
  // Trim tick mark columns stuck to the right side of the labels.
  const inks = colInk
    .slice(col.a, col.b + 1)
    .filter(Boolean)
    .sort((p, q) => p - q);
  const median = inks[inks.length >> 1];
  while (col.b > col.a && colInk[col.b] < median * 0.4) col.b--;
  const rows: Box[] = [];
  for (const [y0, yEnd] of bandsOf(col.a, col.b)) {
    const bh = yEnd - y0;
    if (bh < 5 || bh > h * 0.07) continue;
    let a = x1,
      b = -1;
    for (let y = y0; y < yEnd; y++)
      for (let x = col.a; x <= col.b; x++)
        if (mask[y * x1 + x]) {
          a = Math.min(a, x);
          b = Math.max(b, x);
        }
    if (b >= 0) rows.push({ x0: a, x1: b + 1, y0, y1: yEnd });
  }  if (rows.length < 2) return rows;
  // Tick labels are right aligned. Keep the rightmost group of rows that share a
  // right edge; this drops fragments of a rotated axis title further left.
  const tol = Math.max(3, w * 0.008);
  const edges = rows
    .map((r) => rows.filter((s) => Math.abs(s.x1 - r.x1) <= tol))
    .sort((a, b) => Math.max(...b.map((r) => r.x1)) - Math.max(...a.map((r) => r.x1)));
  const pick = edges.find((c) => c.length >= 2) || [rows.at(-1)!];
  let out = pick;
  if (out.length >= 3) {
    const hs = out.map((r) => r.y1 - r.y0).sort((a, b) => a - b);
    const med = hs[hs.length >> 1];
    out = out.filter((r) => {
      const v = r.y1 - r.y0;
      return v >= med * 0.6 && v <= med * 1.6;
    });
  }
  return out.sort((a, b) => a.y0 - b.y0);
}

const sameTick = (a: { y: number }, b: { y: number }, h: number) =>
  Math.abs(a.y - b.y) < Math.max(3, h * 0.015);

// Rows that look like axis labels but have no OCR word on the same line.
export function missingRows(rows: Box[], words: Word[], shape: Shape): Box[] {
  if (!shape) return [];
  return rows.filter((r) => {
    const y = (r.y0 + r.y1) / 2;
    return !words.some((v) => v.x < shape.edge && sameTick(v, { y }, shape.h));
  });
}

// Combine whole-image words with axis-crop words. On the same tick line the
// crop reading wins unless the whole-image word is clearly more confident.
export function mergeWords(base: Word[], extra: Word[], shape: Shape): Word[] {
  if (!shape) return base;
  const out = base.slice();
  for (const e of extra) {
    const j = out.findIndex(
      (v) => v.x < shape.edge && sameTick(v, e, shape.h),
    );
    if (j < 0) out.push(e);
    else if (e.c + 10 >= out[j].c) out[j] = e;
  }
  return out.sort((a, b) => a.x - b.x);
}

export function calibrate(shape: Shape, words: Word[]) {
  if (!shape) return;
  const { best, foot, edge, h } = shape;
  // One tick per line: keep the most confident reading when lines repeat.
  const ticks: Word[] = [];
  for (const v of words
    .filter((v) => v.x < edge && v.y <= foot + h * 0.025)
    .sort((a, b) => a.y - b.y || b.c - a.c)) {
    const prev = ticks.at(-1);
    if (prev && Math.abs(prev.y - v.y) < h * 0.008) {
      if (v.c > prev.c) ticks[ticks.length - 1] = v;
    } else ticks.push(v);
  }
  const labels = best.map((r) =>
    words.find(
      (v) =>
        v.x >= r.x - 8 &&
        v.x <= r.end + 8 &&
        v.y < r.start &&
        v.y > r.start - h * 0.11,
    ),
  );
  const bottom = ticks.find((t) => Math.abs(t.y - foot) < h * 0.025);
  if (bottom && labels.every(Boolean))
    return {
      numbers: labels.map((v) => v!.n),
      base: bottom.n,
      method: "Printed labels",
    };
  if (ticks.length < 2) return;
  // Try every pair as a line (value = base + k * pixels above the foot) and keep
  // the line that the most ticks agree with, then refit on those ticks.
  let inliers: Word[] = [];
  let bestErr = Infinity;
  for (const t of ticks)
    for (const u of ticks) {
      if (u.y - t.y < h * 0.09 || t.n <= u.n) continue;
      const k = (t.n - u.n) / (u.y - t.y);
      const z = u.n - k * (foot - u.y);
      const hit = ticks.filter(
        (v) => Math.abs(v.n - z - k * (foot - v.y)) < k * h * 0.012,
      );
      const err = hit.reduce(
        (s, v) => s + Math.abs(v.n - z - k * (foot - v.y)),
        0,
      );
      if (
        hit.length > inliers.length ||
        (hit.length === inliers.length && err < bestErr)
      ) {
        inliers = hit;
        bestErr = err;
      }
    }
  // With several ticks a two-tick agreement is too easily a coincidence.
  if (inliers.length < (ticks.length >= 4 ? 3 : 2)) return;
  const count = inliers.length;
  const mx = inliers.reduce((s, v) => s + (foot - v.y), 0) / count;
  const my = inliers.reduce((s, v) => s + v.n, 0) / count;
  let sxx = 0,
    sxy = 0;
  for (const v of inliers) {
    sxx += (foot - v.y - mx) ** 2;
    sxy += (foot - v.y - mx) * (v.n - my);
  }
  const slope = sxy / sxx;
  let base = my - slope * mx;
  if (!(slope > 0) || !Number.isFinite(base)) return;
  if (bottom && Math.abs(bottom.n - base) < slope * h * 0.02) base = bottom.n;
  if (Math.abs(base) < slope * h * 0.01) base = 0;
  return {
    numbers: best.map((r) =>
      Number((base + slope * (foot - r.start)).toPrecision(4)),
    ),
    base: Number(base.toPrecision(4)),
    method:
      "Estimated from " +
      best.length +
      " bar heights and " +
      count +
      " axis ticks",
  };
}
