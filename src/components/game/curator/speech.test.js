import { test } from "node:test";
import assert from "node:assert/strict";
import { createSpeech, startSpeech, stepSpeech, resetSpeech } from "./speech.js";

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
