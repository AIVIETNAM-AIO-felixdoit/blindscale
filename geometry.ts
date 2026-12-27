// Detect equal-width solid runs sharing a common foot. Ignore text and narrow axis lines.
export function geometry(bitmap: ImageBitmap) {
  const c = document.createElement("canvas");
  const w = (c.width = bitmap.width),
    h = (c.height = bitmap.height);
  if (w * h > 12000000) return;
  const g = c.getContext("2d")!;
  g.fillStyle = "white";
  g.fillRect(0, 0, w, h);
  g.drawImage(bitmap, 0, 0);
  const pixels = g.getImageData(0, 0, w, h).data;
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
export function calibrate(
  shape: ReturnType<typeof geometry>,
  words: { x: number; y: number; n: number; c: number }[],
) {
  if (!shape) return;
  const { best, foot, edge, h } = shape;
  const ticks = words
    .filter((v) => v.x < edge && v.y <= foot + h * 0.025)
    .sort((a, b) => a.y - b.y);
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
  let count = 0,
    slope = 0,
    base = 0;
  for (const t of ticks)
    for (const u of ticks) {
      if (u.y - t.y < h * 0.09 || t.n <= u.n) continue;
      const k = (t.n - u.n) / (u.y - t.y);
      const z = u.n - k * (foot - u.y);
      const hits = ticks.filter(
        (v) => Math.abs(v.n - z - k * (foot - v.y)) < k * h * 0.012,
      ).length;
      if (hits > count) {
        count = hits;
        slope = k;
        base = z;
      }
    }
  if (count < 2) return;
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
