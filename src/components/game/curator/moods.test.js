// The Curator's 20 moods, ported verbatim from the approved prototype.
import test from "node:test";
import assert from "node:assert/strict";
import { MOODS, MOOD_IDS, SHAPE_KEYS, IDLE_PRESENCE, resolveMood, emotionOf } from "./moods.js";

test("there are exactly the twenty moods, in order", () => {
  assert.deepEqual(MOOD_IDS, [
    "dry", "amused", "laughing", "delighted", "fond", "proud", "curious", "thinking", "surprised", "awe",
    "wistful", "sleepy", "sly", "skeptical", "annoyed", "worried", "afraid", "warning", "grief", "flustered",
  ]);
  assert.equal(IDLE_PRESENCE, 0.5);
});

test("every mood has every shape key, a voice and a speed", () => {
  for (const id of MOOD_IDS) {
    const m = MOODS[id];
    for (const k of SHAPE_KEYS) assert.ok(Number.isFinite(m[k]), `${id}.${k}`);
    assert.ok(m.voice[0] > 0, `${id} voice freq`);
    assert.ok(["sine", "triangle", "square"].includes(m.voice[1]), `${id} voice type`);
    assert.ok(m.speed >= 20, `${id} speed`);
    assert.ok(Array.isArray(m.fx), `${id} fx`);
  }
});

test("prototype values survive the port", () => {
  assert.equal(MOODS.surprised.top, 1.32);
  assert.equal(MOODS.surprised.pupil, 0.58);
  assert.equal(MOODS.sly.slit, 0.6);
  assert.equal(MOODS.warning.tint, "#F2645E");
  assert.equal(MOODS.afraid.tremble, 1);
  assert.deepEqual(MOODS.sleepy.fx, ["z"]);
});

test("old names and unknowns resolve", () => {
  assert.equal(resolveMood("warm"), "fond");
  assert.equal(resolveMood("grim"), "grief");
  assert.equal(resolveMood("nope"), "dry");
  assert.equal(resolveMood(undefined), "dry");
  assert.equal(resolveMood("sly"), "sly");
});

test("proud is its own face now", () => {
  assert.equal(emotionOf("proud").color, "#C6D0FF");
  assert.notEqual(emotionOf("proud").color, emotionOf("dry").color);
});

test("emotionOf keeps the old fields", () => {
  const e = emotionOf("annoyed");
  assert.equal(e.color, "#DD9CBC");
  assert.equal(e.label, "The Curator");
  assert.equal(e.blip.freq, 300);
  assert.equal(e.blip.type, "square");
  assert.equal(e.typeSpeed, 26);
  assert.equal(emotionOf("warm").id, "fond");
});
