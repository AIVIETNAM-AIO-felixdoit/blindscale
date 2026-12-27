export function claimedChange(title: string) {
  const text = title.toLowerCase();
  if (
    /\b(faster|slower|share|points?|margin|rate|by up to|at least|over|nearly|forecast|could|will|not|to\s+\d+|per year|annual|year.on.year)\b/.test(
      text,
    )
  )
    return null;
  const matches = [...text.matchAll(/([+-]?\d+(?:\.\d+)?)\s*%/g)];
  const up =
    /\b(up|gain(?:ed|s)?|grow(?:s|th)?|grew|rose|rises?|increas(?:e|ed|es)|jump(?:ed|s)?|surge[ds]?)\b/.test(
      text,
    );
  const down =
    /\b(down|fell|falls?|drop(?:ped|s)?|decreas(?:e|ed|es)|declin(?:e|ed|es)|shrank|lost|loss)\b/.test(
      text,
    );
  if (!matches.length && /\bdouble[ds]?\b/.test(text) && !down) return 100;
  if (matches.length !== 1 || up === down || text.includes(",")) return null;
  const n = Number(matches[0][1]);
  if (
    !Number.isFinite(n) ||
    (n < 0 && up) ||
    (down && matches[0][1].startsWith("+"))
  )
    return null;
  return Math.abs(n) * (down ? -1 : 1);
}
export const percent = (n: number) =>
  (n > 0 ? "+" : "") + Number(n.toFixed(2)) + "%";
export function checkTimeline(
  values: number[],
  years: number[],
  positions?: number[],
) {
  if (
    years.length !== values.length ||
    years.some(
      (n, i) =>
        !Number.isInteger(n) ||
        n < 1000 ||
        n > 9999 ||
        (i > 0 && years[i - 1] >= n),
    )
  )
    return null;
  const gaps = years.slice(1).map((n, i) => n - years[i]);
  const xs =
    positions?.length === years.length ? positions : years.map((_, i) => i);
  const rates = gaps.map((n, i) => (xs[i + 1] - xs[i]) / n);
  return {
    gaps,
    distorted: Math.max(...rates) > 1.1 * Math.min(...rates),
    measured: xs === positions,
  };
}
export const change = (a: number, b: number) => (100 * (b - a)) / a;
export function inspectWindow(data: number[], from: number, to: number) {
  const shown = change(data[from], data[to]),
    all = change(data[0], data.at(-1)!);
  return {
    shown,
    all,
    reverses: shown * all < 0,
    omitted: from + data.length - 1 - to,
  };
}
export function compareSlices(observed: number[], declared: number[]) {
  if (
    observed.length !== declared.length ||
    declared.some((x) => !Number.isFinite(x) || x < 0 || x > 100) ||
    Math.abs(declared.reduce((a, b) => a + b, 0) - 100) > 0.05
  )
    return null;
  return observed.map((n, i) => n - declared[i]);
}
