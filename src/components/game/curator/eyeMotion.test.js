// How the Eye moves: springs between feelings, saccades, blinks, dozing, and
// the iris lighting toward your people's climb.
import test from "node:test";
import assert from "node:assert/strict";
import { createEyeState, setEyeMood, applyAct, stepEye, pupilLook, pickWanderTarget } from "./eyeMotion.js";

const inputs = (over = {}) => ({
  anchor: { x: 800, y: 800 }, view: { w: 1600, h: 900 }, gazeTarget: { x: 800, y: 400 },
  calm: false, iris: [0, 0, 0, 0], reduced: false, ...over,
});
const run = (s, secs, over, each) => {
  const n = Math.round(secs * 60);
  for (let i = 0; i < n; i++) { stepEye(s, 1 / 60, inputs(over)); each?.(s); }
};

test("a mood change settles within a second and a half", () => {
  const s = createEyeState("dry");
  setEyeMood(s, "surprised");
  run(s, 1.5);
  assert.ok(Math.abs(s.v.top - 1.32) < 0.02, `top ${s.v.top}`);
});

test("springs overshoot a little, never wildly", () => {
  const s = createEyeState("dry");
  setEyeMood(s, "surprised");
  let max = 0;
  run(s, 2, {}, (st) => { max = Math.max(max, st.v.top); });
  assert.ok(max < 1.32 + 0.25, `max ${max}`);
  assert.ok(max > 1.32, "it does overshoot: alive, not mechanical");
});

test("an eye-roll ends", () => {
  const s = createEyeState("annoyed");
  assert.equal(applyAct(s, "roll"), "curatorBreath");
  assert.equal(s.roll, 0);
  run(s, 1.2);
  assert.equal(s.roll, -1);
});

test("acts name the sound they make", () => {
  const s = createEyeState();
  assert.equal(applyAct(s, "startle"), "curatorChirp");
  assert.equal(applyAct(s, "laugh"), "curatorLaugh");
  assert.equal(applyAct(s, "flinch"), null);
  applyAct(s, "tears");
  assert.ok(s.tearsUntil >= s.t + 6 - 1e-9);
  applyAct(s, "squeeze");
  assert.equal(s.squeeze, 1.2);
});

test("blinks happen and end", () => {
  const s = createEyeState("dry");
  let starts = 0, was = -1;
  run(s, 12, {}, (st) => {
    if (was < 0 && st.blinkPh >= 0) starts++;
    was = st.blinkPh;
  });
  assert.ok(starts >= 2, `blinks ${starts}`);
  run(s, 0.5, { iris: [0, 0, 0, 0] });
  // Whatever phase it ended in, a finished blink leaves the lids open.
  if (s.blinkPh < 0) assert.equal(s.blink, 0);
});

test("reduced motion has no jitter and no squash", () => {
  const s = createEyeState("dry");
  applyAct(s, "startle", { reduced: true });
  applyAct(s, "roll", { reduced: true });
  let maxStretch = 0;
  run(s, 1, { reduced: true }, (st) => {
    maxStretch = Math.max(maxStretch, Math.abs(st.stretch));
    assert.deepEqual([st.jitter.x, st.jitter.y], [0, 0]);
  });
  assert.equal(maxStretch, 0);
  assert.equal(s.roll, -1, "no eye-roll either");
});

test("reduced motion cross-fades moods instead of springing", () => {
  const s = createEyeState("dry");
  setEyeMood(s, "surprised");
  let max = 0;
  run(s, 2, { reduced: true }, (st) => { max = Math.max(max, st.v.top); });
  assert.ok(max <= 1.32 + 1e-9, "never overshoots");
  assert.ok(Math.abs(s.v.top - 1.32) < 0.01);
});

test("the iris lights toward its target and flashes on a new quarter", () => {
  const s = createEyeState("dry");
  stepEye(s, 1 / 60, inputs({ iris: [1, 0, 0, 0] }));
  assert.ok(s.segFlash[0] > 0.9);
  run(s, 3, { iris: [1, 0, 0, 0] });
  assert.ok(s.seg[0] > 0.95);
  assert.ok(s.seg[1] < 0.01);
});

test("sleepy dozes and catches itself", () => {
  const s = createEyeState("sleepy");
  let peaked = false, caught = false;
  run(s, 4, {}, (st) => {
    if (st.doze > 0.9) peaked = true;
    if (peaked && st.doze < 0.05) caught = true;
  });
  assert.ok(caught);
});

test("the time keeps its own clock", () => {
  const s = createEyeState();
  run(s, 1);
  assert.ok(Math.abs(s.t - 1) < 1e-6);
});

test("pupilLook stays inside the iris", () => {
  const s = createEyeState("thinking");
  run(s, 1, { gazeTarget: { x: -5000, y: -5000 } });
  const p = pupilLook(s);
  assert.ok(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1);
});

test("form follows its target and tears fall", () => {
  const s = createEyeState();
  assert.equal(s.form, 0.5);
  s.formT = 1;
  s.tears.push({ x: 0, t: 0 });
  for (let i = 0; i < 120; i++) stepEye(s, 1 / 60, inputs());
  assert.ok(s.form > 0.99);
  assert.ok(Math.abs(s.tears[0].t - 2) < 1e-6);
});

test("wander never looks at people who aren't on screen", () => {
  const s = createEyeState();
  const marks = { people: { on: false, ang: 1, dist: 9 }, ship: { on: true, x: 700, y: 450 } };
  const t = pickWanderTarget(s, marks, { x: 0, y: 0, movedAgo: 99 }, { w: 1600, h: 900 }, () => 0.1);
  assert.deepEqual(t, { x: 700, y: 450 });
  const s2 = createEyeState();
  const seen = pickWanderTarget(s2, { ...marks, people: { on: true, x: 10, y: 20 } }, { x: 0, y: 0, movedAgo: 99 }, { w: 1600, h: 900 }, () => 0.1);
  assert.deepEqual(seen, { x: 10, y: 20 });
});
