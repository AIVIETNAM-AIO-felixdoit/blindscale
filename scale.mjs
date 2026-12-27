export function measure(a, b, z) {
  if (![a, b, z].every(Number.isFinite) || z < 0 || z >= Math.min(a, b))
    throw new RangeError("Check values and baseline");
  return {
    actual: ((b - a) * 100) / a,
    visible: ((b - a) * 100) / (a - z),
    factor: a / (a - z),
  };
}
