// src/components/game/minigames/hostMath.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitLogical, stepDt, toLogical, sfxKey, READY_S, READY_SKIP_S, END_HOLD_S } from "./hostMath.js";

test("the logical stage fits the window, centred", () => {
  assert.deepEqual(fitLogical(1920, 1080), { s: 1.5, ox: 0, oy: 0 });
  assert.deepEqual(fitLogical(1000, 1000), { s: 0.78125, ox: 0, oy: 218.75 });
  const wide = fitLogical(3000, 720);
  assert.equal(wide.s, 1);
  assert.equal(wide.ox, 860);
  assert.equal(wide.oy, 0);
});

test("a zero-sized window never divides by zero", () => {
  const f = fitLogical(0, 0);
  assert.ok(f.s > 0 && Number.isFinite(f.s));
});

test("a long frame is clamped, a negative one is ignored", () => {
  assert.equal(stepDt(2000), 0.04);
  assert.equal(stepDt(16), 0.016);
  assert.equal(stepDt(-5), 0);
  assert.equal(stepDt(NaN), 0);
});

test("toLogical inverts the fit", () => {
  const fit = fitLogical(1000, 1000);
  const p = toLogical(fit.ox + 640 * fit.s, fit.oy + 360 * fit.s, fit);
  assert.ok(Math.abs(p.x - 640) < 1e-9 && Math.abs(p.y - 360) < 1e-9);
});

test("sound names map to the audio table", () => {
  assert.equal(sfxKey("chirp"), "mgChirp");
  assert.equal(sfxKey("hit2"), "mgHit2");
  assert.equal(sfxKey("miss"), "minigameMiss");
  assert.equal(sfxKey("win"), null);
  assert.equal(sfxKey("lose"), null);
});

test("timings are pinned", () => {
  assert.equal(READY_S, 1.9);
  assert.equal(READY_SKIP_S, 0.3);
  assert.equal(END_HOLD_S, 0.55);
});
