import test from "node:test";
import assert from "node:assert/strict";
import { measure } from "../scale.mjs";
test("100 to 105 with a cropped baseline", () =>
  assert.deepEqual(measure(100, 105, 95), {
    actual: 5,
    visible: 100,
    factor: 20,
  }));
test("zero, negative change, equality and varying baselines", () => {
  for (let a = 1; a <= 100; a++)
    for (let b = 1; b <= 100; b++)
      for (let z of [0, Math.min(a, b) / 2]) {
        const m = measure(a, b, z);
        assert.ok(Math.abs(m.visible - m.actual * m.factor) < 1e-8);
        if (!z) assert.equal(m.factor, 1);
      }
});
test("invalid input", () => {
  for (const z of [NaN, -1, 100, Infinity])
    assert.throws(() => measure(100, 105, z), RangeError);
});
