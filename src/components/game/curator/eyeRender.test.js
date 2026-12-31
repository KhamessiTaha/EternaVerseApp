import { test } from "node:test";
import assert from "node:assert/strict";
import { MOOD_IDS } from "./moods.js";
import { createEyeState, stepEye, applyAct } from "./eyeMotion.js";
import { drawEye, drawBeam, glowSprite, glowCacheSize, setSpriteFactory } from "./eyeRender.js";

// A recording 2D context: logs every call and every property set.
function fakeCtx() {
  const calls = [], sets = [], props = {};
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(_, k) {
      if (k in props) return props[k];
      return (...args) => { calls.push([k, args]); return grad; };
    },
    set(_, k, v) { sets.push(k); props[k] = v; return true; },
  });
  return { ctx, calls, sets };
}
setSpriteFactory(() => ({ width: 0, height: 0, getContext: () => fakeCtx().ctx }));

const inputs = { anchor: { x: 130, y: 130 }, view: { w: 1600, h: 900 }, gazeTarget: { x: 130, y: 300 }, calm: false, iris: [1, 0.5, 0, 0], reduced: false };

test("every mood draws without throwing", () => {
  for (const id of MOOD_IDS) {
    const s = createEyeState(id);
    applyAct(s, "tears");
    for (let i = 0; i < 30; i++) stepEye(s, 1 / 60, inputs);
    const { ctx, calls } = fakeCtx();
    drawEye(ctx, s, { anchor: { x: 130, y: 130 }, age: 0.3 });
    assert.ok(calls.some(([k]) => k === "arc"), id);
  }
});

test("no shadow blur, ever", () => {
  const { ctx, sets } = fakeCtx();
  const s = createEyeState("delighted");
  stepEye(s, 0.5, inputs);
  drawEye(ctx, s, { anchor: { x: 130, y: 130 }, age: 0.9 });
  drawBeam(ctx, { mark: { on: true, x: 400, y: 300 }, t0: 0, dur: 5 }, s, { anchor: { x: 130, y: 130 }, view: { w: 1600, h: 900 } });
  assert.ok(!sets.includes("shadowBlur"));
});

test("the glow cache stays bounded", () => {
  for (let i = 0; i < 200; i++) glowSprite([(i * 37) % 256, (i * 91) % 256, (i * 13) % 256], 4 + (i % 50) * 4);
  assert.ok(glowCacheSize() <= 64);
  assert.equal(glowSprite([10, 20, 30], 40), glowSprite([11, 21, 31], 41)); // same bucket, same sprite
});

test("an off-screen beam ends on the edge", () => {
  const { ctx, calls } = fakeCtx();
  const s = createEyeState();
  s.t = 1;
  drawBeam(ctx, { mark: { on: false, ang: 0, dist: 5000 }, t0: 0, dur: 5, label: "5.0k" }, s, { anchor: { x: 800, y: 800 }, view: { w: 1600, h: 900 } });
  const lines = calls.filter(([k]) => k === "lineTo");
  assert.ok(lines.length > 0);
  assert.ok(Math.abs(lines[lines.length - 1][1][0] - (1600 - 28)) <= 1);
  assert.ok(calls.some(([k, a]) => k === "fillText" && a[0] === "5.0k"));
});

test("reduced motion: the beam is at full reach at once", () => {
  const { ctx, calls } = fakeCtx();
  const s = createEyeState();
  s.t = 0.05;
  drawBeam(ctx, { mark: { on: true, x: 600, y: 130 }, t0: 0, dur: 5 }, s, { anchor: { x: 130, y: 130 }, view: { w: 1600, h: 900 }, reduced: true });
  const lt = calls.find(([k]) => k === "lineTo");
  assert.ok(Math.abs(lt[1][0] - 600) < 1e-6);
});
