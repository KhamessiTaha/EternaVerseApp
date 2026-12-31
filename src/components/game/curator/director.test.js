// The overlay's director: how lines, reactions and beams move the Eye.
import test from "node:test";
import assert from "node:assert/strict";
import { createBrain, openBeam, applyReaction, lineStarted, lineEnded, settleMood, liveBeamMark } from "./director.js";
import { reaction } from "./mind.js";
import { IDLE_PRESENCE } from "./moods.js";

const recorder = () => { const calls = []; const play = (name, args) => calls.push([name, args]); return { calls, play }; };
const world = { people: { state: "thriving", tier: 0, within: 0.2 }, age: 0.3, stillMs: 0, lostAgoMs: Infinity, answers: {}, marks: {} };

test("never a beam to nothing", () => {
  const b = createBrain();
  assert.equal(openBeam(b, "people", 3, {}), false);
  assert.equal(openBeam(b, "people", 3, { people: { on: false, mode: "ascend" } }), false);
  assert.equal(b.beam, null);
  assert.equal(openBeam(b, "people", 3, { people: { on: true, x: 10, y: 20 } }), true);
  assert.equal(b.beam.key, "people");
  assert.equal(openBeam(b, "event", 3, { event: { on: false, ang: 1, dist: 900 } }), true);
});

test("a beam ends when its time is up or its mark is gone", () => {
  const b = createBrain();
  openBeam(b, "ship", 2, { ship: { on: true, x: 1, y: 2 } });
  assert.deepEqual(liveBeamMark(b, { ship: { on: true, x: 5, y: 6 } }), { on: true, x: 5, y: 6 });
  assert.equal(liveBeamMark(b, {}), null);
  b.eye.t += 3;
  assert.equal(liveBeamMark(b, { ship: { on: true, x: 5, y: 6 } }), null);
});

test("a reaction sets the face and holds it", () => {
  const b = createBrain(), { calls, play } = recorder();
  applyReaction(b, reaction("hit", null, world), { marks: {}, play });
  assert.equal(b.eye.m, "worried");
  assert.ok(b.eye.squeeze > 0);
  assert.equal(b.focus.key, "ship");
  assert.ok(Math.abs(b.holdUntil - (2.5 + 1.6)) < 1e-9);
  assert.equal(calls.length, 0);
  applyReaction(b, reaction("supernova", null, world), { marks: {}, play });
  assert.deepEqual(calls[0], ["curatorChirp", { up: true }]);
});

test("a line reacts before it speaks", () => {
  const b = createBrain(), { calls, play } = recorder();
  lineStarted(b, { id: 1, script: "{surprised}{act:startle}Oh.", mood: "dry", holdMs: 7000 }, { marks: {}, play });
  assert.equal(b.eye.m, "surprised");
  assert.equal(b.eye.presenceT, 1);
  assert.equal(calls[0][0], "curatorChirp");
  assert.equal(b.speech.stage, "anticipate");
});

test("a pointed line beams for the rest of its hold", () => {
  const b = createBrain(), { play } = recorder();
  b.eye.t = 10;
  lineStarted(b, { id: 2, script: "{point:people}Look.", mood: "fond", holdMs: 7000 }, { marks: { people: { on: true, x: 1, y: 1 } }, play });
  assert.ok(b.beam);
  assert.ok(Math.abs(b.beam.dur - 8.5) < 1e-9);
});

test("the base mood returns only when idle and unheld", () => {
  const b = createBrain(), { play } = recorder();
  applyReaction(b, reaction("wonder", null, world), { marks: {}, play });
  settleMood(b, world);
  assert.equal(b.eye.m, "delighted");
  b.eye.t += 7;
  settleMood(b, world);
  assert.equal(b.eye.m, "dry");
  lineStarted(b, { id: 3, script: "Hm.", mood: "curious", holdMs: 7000 }, { marks: {}, play });
  b.eye.t += 30;
  settleMood(b, world);
  assert.equal(b.eye.m, "curious");
  lineEnded(b);
  assert.equal(b.eye.presenceT, IDLE_PRESENCE);
  b.eye.t += 1;
  settleMood(b, world);
  assert.equal(b.eye.m, "curious");
  b.eye.t += 1;
  settleMood(b, { ...world, stillMs: 12000 });
  assert.equal(b.eye.m, "sleepy");
});
