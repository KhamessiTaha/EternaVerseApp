// src/intro/timeline.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { T, SKIP_FADE, INTRO_LENGTH, EMISSION, ABSORPTION, frameState } from "./timeline.js";

test("the run lasts the approved length", () => {
  assert.equal(INTRO_LENGTH, 10.55);
  assert.equal(SKIP_FADE, 0.5);
  assert.deepEqual(T.converge, [8.6, 9.45]);
});

test("every ignition sits on a dark line", () => {
  for (const em of EMISSION) assert.ok(ABSORPTION.some((a) => a.w === em.w), `${em.w} has no absorption line`);
});

test("plays, fades at the end, then is done", () => {
  assert.deepEqual(frameState(0, null), { drawT: 0, fade: 1, done: false });
  const mid = frameState(T.end + T.fade / 2, null);
  assert.ok(mid.fade > 0 && mid.fade < 1 && !mid.done);
  assert.equal(frameState(INTRO_LENGTH + 0.01, null).done, true);
});

test("a skip slows the light and fades it in half a second, even at once", () => {
  const s = frameState(3.2, 3);
  assert.ok(Math.abs(s.drawT - (3 + 0.2 * 0.4)) < 1e-9);
  assert.ok(s.fade < 1 && s.fade > 0);
  assert.equal(frameState(0.1 + SKIP_FADE + 0.01, 0.1).done, true);
});

test("a skip during the closing fade never brightens the picture", () => {
  const at = T.end + T.fade * 0.6;
  const before = frameState(at - 0.001, null).fade;
  for (const dt of [0, 0.05, 0.1, 0.3]) assert.ok(frameState(at + dt, at).fade <= before + 1e-9, `brightened at +${dt}`);
  assert.equal(frameState(T.end + T.fade + 0.01, at).done, true);
});
