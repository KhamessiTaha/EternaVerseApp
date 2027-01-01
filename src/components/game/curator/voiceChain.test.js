import { test } from "node:test";
import assert from "node:assert/strict";
import { VOID, MOOD_FX, CHORUS_TAPS, moodGains } from "./voiceChain.js";

test("the Void chain is the audition's", () => {
  assert.deepEqual(VOID, { dry: 0.92, chorus: 0.34, wet: 0.5, comb: 0.11 });
  assert.deepEqual(MOOD_FX.warning, { dry: 1.12, wet: 0.65, comb: 1.6 });
  assert.deepEqual(CHORUS_TAPS, [[0.017, 0.21, -0.8], [0.024, 0.33, 0.8], [0.031, 0.27, 0]]);
});

test("moodGains leans the mix by mood", () => {
  assert.deepEqual(moodGains("neutral"), VOID);
  assert.deepEqual(moodGains(undefined), VOID);
  const w = moodGains("warning");
  assert.ok(Math.abs(w.dry - 0.92 * 1.12) < 1e-12);
  assert.ok(Math.abs(w.wet - 0.5 * 0.65) < 1e-12);
  assert.ok(Math.abs(w.comb - 0.11 * 1.6) < 1e-12);
  assert.equal(w.chorus, 0.34);
  const a = moodGains("awe");
  assert.ok(Math.abs(a.wet - 0.5 * 1.35) < 1e-12);
  assert.ok(Math.abs(a.chorus - 0.34 * 1.2) < 1e-12);
});
