import test from "node:test";
import assert from "node:assert/strict";
import {
  claimedChange,
  checkTimeline,
  inspectWindow,
  compareSlices,
} from "../audit.ts";
test("extracts signed claims and rejects ambiguous statements", () => {
  for (const [s, n] of [
    ["Sales rose 100%", 100],
    ["A 12.3% decline", -12.3],
    ["Revenue doubled", 100],
    ["Grew by 20% faster", null],
    ["From 50% to 60%", null],
    ["Grew to 50%", null],
    ["Sales up -30%", null],
    ["Share up 6 points", null],
  ])
    assert.equal(claimedChange(s), n);
});
test("spacing follows elapsed years rather than index", () => {
  const d = [10, 11, 12],
    y = [2019, 2020, 2024];
  assert.equal(checkTimeline(d, y).distorted, true);
  assert.equal(checkTimeline(d, y, [5, 15, 55]).distorted, false);
  assert.equal(checkTimeline(d, [2019, 2019, 2018]), null);
});
test("the supplied wider series changes the sign", () =>
  assert.deepEqual(inspectWindow([120, 100, 103, 102, 105], 1, 4), {
    shown: 5,
    all: -12.5,
    reverses: true,
    omitted: 1,
  }));
test("compare areas in percentage points", () => {
  assert.deepEqual(compareSlices([50, 30, 20], [30, 40, 30]), [20, -10, -10]);
  assert.equal(compareSlices([50, 50], [12, 50]), null);
});
