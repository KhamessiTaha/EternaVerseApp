// src/components/game/world/anomalyLook.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { anomalyLabel, anomalyScale, mapMark, AWAKE_RING } from "./anomalyLook.js";
import { PALETTE } from "../ui/theme.js";

test("the label names the severity, and says awake only when it is", () => {
  assert.equal(anomalyLabel("Cosmic string", 3, false), "Cosmic string, severity 3\nF to resolve");
  assert.equal(anomalyLabel("Strangelet", 5, true), "Strangelet, severity 5, awake\nF to resolve");
});

test("scale grows with severity", () => {
  assert.ok(Math.abs(anomalyScale(10, 1) - 9.5) < 1e-9);
  assert.ok(Math.abs(anomalyScale(10, 5) - 15.5) < 1e-9);
});

test("map marks: awake is filled and pulsing, dormant is hollow", () => {
  assert.deepEqual(mapMark({ severity: 3, awake: true }), { r: 5, filled: true, pulse: true });
  assert.deepEqual(mapMark({ severity: 1, awake: false }), { r: 3, filled: false, pulse: false });
});

test("the awake ring breathes in H-alpha", () => {
  assert.deepEqual(AWAKE_RING, { color: PALETTE.halpha, periodMs: 2000 });
});
