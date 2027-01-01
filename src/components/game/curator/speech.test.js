import { test } from "node:test";
import assert from "node:assert/strict";
import { createSpeech, startSpeech, stepSpeech, resetSpeech, finishSpeech } from "./speech.js";
import { PACE } from "./pace.js";
import { revealCount } from "./voicePlan.js";

const eye = (m = "dry") => ({ m });

// Steps the speech for `ms` in 10 ms frames; returns every effect and the text.
function run(sp, e, ms, onEffect) {
  let out = { shown: sp.shown, effects: [] };
  for (let t = 0; t < ms; t += 10) {
    out = stepSpeech(sp, 0.01, e);
    for (const fx of out.effects) { onEffect?.(fx, sp.shown); if (fx.mood) e.m = fx.mood; }
  }
  return out;
}

test("leading tokens act before the first letter", () => {
  const sp = createSpeech();
  const fx = startSpeech(sp, { id: 1, script: "{surprised}{act:startle}Oh." }, eye());
  assert.ok(fx.some((f) => f.mood === "surprised"));
  assert.ok(fx.some((f) => f.act === "startle"));
  assert.equal(sp.shown, "");
  assert.equal(sp.stage, "anticipate");
});

test("it waits, then types at the mood's speed", () => {
  const sp = createSpeech(), e = eye("dry");
  startSpeech(sp, { id: 1, script: "Abc", quick: true }, e);
  assert.equal(run(sp, e, 240).shown, "");
  const out = run(sp, e, 120);
  assert.equal(out.shown, "Abc");
  assert.equal(out.stage, "done");
});

test("pauses hold the typing", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "a{pp}b", quick: true }, e);
  let t = 0;
  while (sp.shown !== "a") { stepSpeech(sp, 0.01, e); t += 10; assert.ok(t < 2000); }
  assert.equal(run(sp, e, 900).shown, "a");
  assert.equal(run(sp, e, 200).shown, "ab");
});

test("a mid-line mood is an effect", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "a{fond}b", quick: true }, e);
  const seen = [];
  run(sp, e, 1000, (fx, shown) => { if (fx.mood) seen.push({ mood: fx.mood, shown }); });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].mood, "fond");
});

test("stopping mid-line and resuming continues", () => {
  const sp = createSpeech(), e = eye();
  const line = "The long dark is patient, and so am I.";
  startSpeech(sp, { id: 1, script: line, quick: true }, e);
  let prev = "";
  for (let i = 0; i < 60; i++) { const o = stepSpeech(sp, 0.01, e); assert.ok(o.shown.length >= prev.length); prev = o.shown; }
  const mid = sp.shown;
  assert.ok(mid.length > 0 && mid.length < line.length);
  // (paused: no calls for 10 s)
  for (let i = 0; i < 300; i++) { const o = stepSpeech(sp, 0.01, e); assert.ok(o.shown.length >= prev.length); assert.ok(o.shown.startsWith(mid)); prev = o.shown; }
  assert.equal(sp.shown, line);
});

test("blips are throttled", () => {
  const sp = createSpeech(), e = eye("laughing");
  startSpeech(sp, { id: 1, script: "abcdefghijabcdefghij", quick: true }, e);
  const at = [];
  let t = 0;
  for (let i = 0; i < 200; i++) {
    const o = stepSpeech(sp, 0.01, e); t += 10;
    for (const fx of o.effects) if (fx.blip) at.push(t);
  }
  assert.ok(at.length >= 5);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 45, `blips ${at[i - 1]} and ${at[i]}`);
});

test("talk follows the letter and reset goes idle", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "a", quick: true }, e);
  let talk = null;
  for (let i = 0; i < 40 && talk === null; i++) { const o = stepSpeech(sp, 0.01, e); if (o.typed) talk = o.talk; }
  assert.equal(talk, 1);
  resetSpeech(sp);
  assert.equal(stepSpeech(sp, 0.01, e).stage, "idle");
  assert.equal(sp.shown, "");
});

// Frames (10 ms) from the end of the anticipation to the end of the typing.
function typingFrames(script, pace) {
  const sp = createSpeech(), e = eye("dry");
  startSpeech(sp, { id: 1, script, quick: true }, e, { pace });
  let frames = 0;
  while (sp.stage === "anticipate") stepSpeech(sp, 0.01, e);
  while (sp.stage !== "done") { stepSpeech(sp, 0.01, e); frames++; assert.ok(frames < 10000); }
  return frames;
}

test("slow pace types slower", () => {
  const line = "abcdefghijklmnopqrstuvwxyzabcdefghijklmn";
  const normal = typingFrames(line, PACE.normal);
  const slow = typingFrames(line, PACE.slow);
  assert.ok(Math.abs(slow / normal - 1.6) < 0.05, `${slow} / ${normal}`);
});

test("instant shows the whole line after the anticipation", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "{fond}Hello there.{p} Again.", quick: true }, e, { pace: PACE.instant });
  assert.equal(run(sp, e, 200).shown, "");
  const out = run(sp, e, 60);
  assert.equal(out.shown, "Hello there. Again.");
  assert.equal(out.stage, "done");
});

test("beats are reported at pauses and sentence ends", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "a, b. c{p}d{fond}e", quick: true }, e);
  let beats = 0;
  for (let i = 0; i < 400; i++) if (stepSpeech(sp, 0.01, e).beat) beats++;
  assert.equal(sp.stage, "done");
  assert.equal(beats, 3, "the full stop, the pause and the change of face; not the comma");
});

const TIMELINE = [
  { startS: 0.5, durS: 1, raw: "Hello there. ", text: "Hello there.", effects: [{ mood: "dry" }], voiced: true },
  { startS: 1.7, durS: 1, raw: "Bye.", text: "Bye.", effects: [{ mood: "fond" }], voiced: true },
];

test("timeline mode reveals against the clock", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "{dry}Hello there. {fond}Bye." }, e, { timeline: TIMELINE });
  assert.equal(stepSpeech(sp, 0.01, e, { now: 0.3 }).shown, "");
  const mid = stepSpeech(sp, 0.01, e, { now: 1.0 });
  assert.equal(mid.shown, "Hello there. ".slice(0, revealCount(13, 0.5, 1)));
  assert.ok(!mid.effects.some((f) => f.blip), "no blips over a voice");
  const end1 = stepSpeech(sp, 0.01, e, { now: 1.55 });
  assert.equal(end1.shown, "Hello there. ");
  assert.equal(end1.beat, true);
  assert.equal(stepSpeech(sp, 0.01, e, { now: 1.6 }).beat, false);
  const two = stepSpeech(sp, 0.01, e, { now: 1.7 });
  assert.deepEqual(two.effects, [{ mood: "fond" }]);
  assert.equal(stepSpeech(sp, 0.01, e, { now: 2.0 }).stage, "type");
  const done = stepSpeech(sp, 0.01, e, { now: 2.7 });
  assert.equal(done.shown, "Hello there. Bye.");
  assert.equal(done.stage, "done");
});

test("instant with the voice shows the whole line while the timeline runs", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "{dry}Hello there. {fond}Bye." }, e, { timeline: TIMELINE, pace: PACE.instant });
  const first = stepSpeech(sp, 0.01, e, { now: 0.1 });
  assert.equal(first.shown, "Hello there. Bye.");
  assert.notEqual(first.stage, "done");
  assert.equal(stepSpeech(sp, 0.01, e, { now: 2.7 }).stage, "done");
});

test("a voice clock that has run out shows the whole line and ends", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "{dry}Hello there. {fond}Bye." }, e, { timeline: TIMELINE });
  stepSpeech(sp, 0.01, e, { now: 1.0 });
  const out = stepSpeech(sp, 0.01, e, { now: Infinity });
  assert.equal(out.shown, "Hello there. Bye.");
  assert.equal(out.stage, "done");
});

test("finishSpeech shows everything and ends", () => {
  const sp = createSpeech(), e = eye();
  startSpeech(sp, { id: 1, script: "{fond}The long dark{p} is patient.", quick: true }, e);
  run(sp, e, 400);
  assert.equal(finishSpeech(sp), "The long dark is patient.");
  assert.equal(sp.stage, "done");
  const after = stepSpeech(sp, 0.01, e);
  assert.equal(after.shown, "The long dark is patient.");
  assert.equal(after.stage, "done");
});
