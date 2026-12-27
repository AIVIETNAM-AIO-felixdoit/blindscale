// Detect one solid, flat-colored pie on a white background from raw RGBA pixels.
// Pure math, no DOM. Returns null for anything that is not clearly such a pie.
//
// Slices are ordered clockwise starting with the slice that covers 12 o'clock.
// Adjacent slices of the same color (including across the 12 o'clock seam) merge.
export type PieSlice = { color: string; percent: number };
export type Pie = { cx: number; cy: number; r: number; slices: PieSlice[] };

type RGB = [number, number, number];

const FG_DIST = 30; // distance from white that counts as ink
const SAME = 24; // colors closer than this (max channel) are the same
const FLAT = 12; // max deviation of a sample from its slice color
const RINGS = [0.3, 0.45, 0.6, 0.75, 0.88];
const SAMPLES = 2880; // angular samples, 0.125 degrees each
const MIN_RUN = SAMPLES / 360; // runs shorter than 1 degree are edge noise
const MAX_SLICES = 24;

const dist = (a: RGB, b: RGB) =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
const hex = (c: RGB) =>
  "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const median = (v: number[]) => {
  const s = v.slice().sort((a, b) => a - b);
  return s[s.length >> 1];
};

export function detectPie(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Pie | null {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 20 ||
    height < 20 ||
    !pixels ||
    pixels.length < width * height * 4
  )
    return null;
  const n = width * height;

  // Colors composited over white, so transparent pixels read as background.
  const rgb = (x: number, y: number): RGB | null => {
    if (x < 0 || y < 0 || x >= width || y >= height) return null;
    const i = (y * width + x) * 4;
    const a = pixels[i + 3] / 255;
    return [
      pixels[i] * a + 255 * (1 - a),
      pixels[i + 1] * a + 255 * (1 - a),
      pixels[i + 2] * a + 255 * (1 - a),
    ];
  };
  const white: RGB = [255, 255, 255];
  const fg = new Uint8Array(n);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (dist(rgb(x, y)!, white) > FG_DIST) fg[y * width + x] = 1;

  // Largest 4-connected ink component. Small specks (text) are tolerated.
  const label = new Int32Array(n);
  const stack = new Int32Array(n);
  const sizes: number[] = [0];
  for (let s = 0; s < n; s++) {
    if (!fg[s] || label[s]) continue;
    const id = sizes.length;
    let top = 0,
      size = 0;
    stack[top++] = s;
    label[s] = id;
    while (top) {
      const p = stack[--top];
      size++;
      const x = p % width;
      const y = (p - x) / width;
      if (x > 0 && fg[p - 1] && !label[p - 1]) (label[p - 1] = id), (stack[top++] = p - 1);
      if (x < width - 1 && fg[p + 1] && !label[p + 1]) (label[p + 1] = id), (stack[top++] = p + 1);
      if (y > 0 && fg[p - width] && !label[p - width]) (label[p - width] = id), (stack[top++] = p - width);
      if (y < height - 1 && fg[p + width] && !label[p + width]) (label[p + width] = id), (stack[top++] = p + width);
    }
    sizes.push(size);
  }
  if (sizes.length < 2) return null;
  let main = 1;
  for (let i = 2; i < sizes.length; i++) if (sizes[i] > sizes[main]) main = i;
  for (let i = 1; i < sizes.length; i++)
    if (i !== main && sizes[i] > sizes[main] * 0.1) return null; // not a single shape

  // Bounding box must be a square: a disc has equal width and height.
  let minx = width,
    maxx = -1,
    miny = height,
    maxy = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (label[y * width + x] === main) {
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
      }
  const bw = maxx - minx + 1,
    bh = maxy - miny + 1;
  if (Math.abs(bw - bh) > Math.max(2, 0.03 * Math.max(bw, bh))) return null;
  const r = (bw + bh) / 4;
  if (r < 15) return null;
  const cx = minx + bw / 2,
    cy = miny + bh / 2;
  const inMain = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && label[y * width + x] === main;

  // The outline must be a circle: the outermost ink along every ray sits at r.
  const rays = 120;
  let bad = 0;
  for (let k = 0; k < rays; k++) {
    const a = (k / rays) * 2 * Math.PI;
    const sx = Math.sin(a),
      sy = -Math.cos(a);
    let edge = 0;
    for (let p = r * 1.25; p > 0; p -= 0.5)
      if (inMain(Math.floor(cx + p * sx), Math.floor(cy + p * sy))) {
        edge = p;
        break;
      }
    if (Math.abs(edge - r) > Math.max(2, 0.04 * r)) bad++;
  }
  if (bad > 2) return null;

  // The disc must be filled: no hole, no missing wedge.
  let inside = 0,
    total = 0;
  const lim = 0.95 * r;
  for (let y = Math.floor(cy - lim); y <= Math.ceil(cy + lim); y++)
    for (let x = Math.floor(cx - lim); x <= Math.ceil(cx + lim); x++) {
      const dx = x + 0.5 - cx,
        dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > lim * lim) continue;
      total++;
      if (inMain(x, y)) inside++;
    }
  if (!total || inside / total < 0.98) return null;

  // Sample several rings. At each angle the color most rings agree on wins;
  // fewer than 3 of 5 agreeing means the angle is uncertain.
  const colors: (RGB | null)[] = new Array(SAMPLES).fill(null);
  for (let i = 0; i < SAMPLES; i++) {
    const a = (i / SAMPLES) * 2 * Math.PI;
    const sx = Math.sin(a),
      sy = -Math.cos(a);
    const seen: RGB[] = [];
    for (const f of RINGS) {
      const c = rgb(Math.floor(cx + f * r * sx), Math.floor(cy + f * r * sy));
      if (c && dist(c, white) > FG_DIST) seen.push(c);
    }
    let bestC: RGB | null = null,
      bestN = 0;
    for (const c of seen) {
      const agree = seen.filter((d) => dist(c, d) <= SAME).length;
      if (agree > bestN) (bestN = agree), (bestC = c);
    }
    if (bestC && bestN >= 3) colors[i] = bestC;
  }

  // Build a palette. Anti-aliased edges create a few in-between colors, so a
  // cluster that lies on the line between two more common colors is a blend.
  const clusters: { color: RGB; count: number }[] = [];
  for (const c of colors) {
    if (!c) continue;
    const k = clusters.find((q) => dist(q.color, c) <= FLAT);
    if (k) k.count++;
    else clusters.push({ color: c, count: 1 });
  }
  clusters.sort((p, q) => q.count - p.count);
  const blend = (c: RGB, a: RGB, b: RGB) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    if (!len) return false;
    const t = ((c[0] - a[0]) * d[0] + (c[1] - a[1]) * d[1] + (c[2] - a[2]) * d[2]) / len;
    if (t <= 0 || t >= 1) return false;
    return dist(c, [a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2]]) <= FLAT;
  };
  const palette: RGB[] = [];
  for (const q of clusters) {
    if (q.count < MIN_RUN) break;
    if (dist(q.color, white) <= FG_DIST) continue;
    let mixed = false;
    for (let i = 0; i < palette.length && !mixed; i++)
      for (let j = i + 1; j < palette.length && !mixed; j++)
        mixed = blend(q.color, palette[i], palette[j]);
    if (!mixed) palette.push(q.color);
    if (palette.length > MAX_SLICES) return null;
  }
  if (palette.length < 2) return null;
  // Snap each sample to its palette color, or mark it uncertain.
  const snap: number[] = colors.map((c) => {
    if (!c) return -1;
    let best = -1,
      bd = Infinity;
    palette.forEach((p, k) => {
      const d = dist(p, c);
      if (d < bd) (bd = d), (best = k);
    });
    return bd <= SAME ? best : -1;
  });

  // Runs of one palette color; runs shorter than a degree are edge noise.
  type Run = { start: number; end: number; color: RGB };
  let runs: { start: number; end: number; k: number }[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const k = snap[i];
    if (k < 0) continue;
    const last = runs.at(-1);
    if (last && last.end === i && last.k === k) last.end = i + 1;
    else runs.push({ start: i, end: i + 1, k });
  }
  runs = runs.filter((q) => q.end - q.start >= MIN_RUN);
  if (runs.length < 2 || runs.length > MAX_SLICES * 2) return null;

  // Flat means samples in the core of each run sit close to the run's median
  // color; gradients fail this. Edge samples blend with neighbors, so skip them.
  const flat: Run[] = [];
  let confident = 0;
  for (const q of runs) {
    const cs: RGB[] = [];
    for (let i = q.start; i < q.end; i++) cs.push(colors[i]!);
    const color: RGB = [
      median(cs.map((c) => c[0])),
      median(cs.map((c) => c[1])),
      median(cs.map((c) => c[2])),
    ];
    const trim = Math.min(16, Math.floor(cs.length / 4));
    const core = cs.slice(trim, cs.length - trim);
    if (core.filter((c) => dist(c, color) > FLAT).length > core.length * 0.05)
      return null;
    confident += cs.length;
    flat.push({ start: q.start, end: q.end, color });
  }  if (confident < SAMPLES * 0.9) return null; // too much uncertainty

  // Merge neighbors with the same color, including across the 12 o'clock seam.
  // A merged slice takes the color of its longest part.
  type Merged = { start: number; end: number; color: RGB; longest: number };
  const merged: Merged[] = [];
  const add = (target: Merged, q: Run) => {
    if (q.end - q.start > target.longest) {
      target.longest = q.end - q.start;
      target.color = q.color;
    }
  };
  for (const q of flat) {
    const last = merged.at(-1);
    if (last && dist(last.color, q.color) <= SAME) {
      last.end = q.end;
      add(last, q);
    } else merged.push({ start: q.start, end: q.end, color: q.color, longest: q.end - q.start });
  }
  if (merged.length > 1 && dist(merged[0].color, merged.at(-1)!.color) <= SAME) {
    const tail = merged.pop()!;
    merged[0].start = tail.start - SAMPLES;
    if (tail.longest > merged[0].longest) {
      merged[0].longest = tail.longest;
      merged[0].color = tail.color;
    }
  }
  if (merged.length < 2 || merged.length > MAX_SLICES) return null;
  // Boundaries sit halfway through the uncertain gap between neighbors.
  const m = merged.length;
  const bound: number[] = [];
  for (let k = 0; k < m; k++) {
    const next = k + 1 < m ? merged[k + 1].start : merged[0].start + SAMPLES;
    bound.push(merged[k].end + (next - merged[k].end) / 2);
  }
  const slices: PieSlice[] = merged.map((q, k) => {
    const from = k ? bound[k - 1] : bound[m - 1] - SAMPLES;
    return {
      color: hex(q.color),
      percent: Math.round(((bound[k] - from) / SAMPLES) * 10000) / 100,
    };
  });
  if (slices.some((s) => !(s.percent > 0))) return null;
  return { cx, cy, r, slices };
}
