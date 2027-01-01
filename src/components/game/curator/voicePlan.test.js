// A line on the audio clock: when each chunk starts, how long it lasts,
// and whether George says it or it types silently.
import test from "node:test";
import assert from "node:assert/strict";
import { planLine, revealCount } from "./voicePlan.js";
import { chunkLine } from "./chunks.js";
import { voiceKey, spokenForm } from "./spoken.js";

test("voiced chunks take the manifest's time, stretched by the depth", () => {
  const chunks = chunkLine("{dry}Go.{p} Now.");
  const m = { [voiceKey({ text: "Go." }, "dry")]: 0.9, [voiceKey({ text: "Now." }, "dry")]: 0.45 };
  const p = planLine(chunks, "dry", m, { charMs: () => 30 });
  assert.equal(p[0].startS, 0.55);
  assert.equal(p[0].durS, 1);
  assert.equal(p[1].startS, 0.55 + 1 + 0.5 + 0.08);
  assert.equal(p[1].voiced, true);
  assert.deepEqual(p[1].keys, [voiceKey({ text: "Now." }, "dry")]);
});

test("a missing chunk plans as silent, on the same timeline", () => {
  const p = planLine(chunkLine("Go. Now."), "dry", {}, { charMs: () => 30 });
  assert.equal(p[0].voiced, false);
  assert.equal(p[0].durS, 3 * 30 / 1000);
  assert.equal(p[1].startS, 0.55 + 0.09 + 0.08);
});

test("a generated name types silently; the rest of the line is voiced", () => {
  const chunks = chunkLine("{curious}Andromeda.{p} Someone down there just looked up.");
  const said = spokenForm("Someone down there just looked up.")[0];
  const m = { [voiceKey(said, "curious")]: 1.8 };
  const p = planLine(chunks, "curious", m, { charMs: () => 30, anticipationS: 0.25, beat: 0.6 });
  assert.equal(p[0].voiced, false);
  assert.equal(p[0].startS, 0.25);
  assert.equal(p[1].voiced, true);
  assert.equal(p[1].startS, 0.25 + 0.3 + 0.3 + 0.08);
});

test("a hum and its sentence play back to back in one chunk", () => {
  const chunks = chunkLine("{thinking}Hm... you again.");
  const pieces = spokenForm(chunks[0].text);
  const m = Object.fromEntries(pieces.map((pc, i) => [voiceKey(pc, "thinking"), i ? 0.9 : 0.45]));
  const p = planLine(chunks, "thinking", m, { charMs: () => 30 });
  assert.equal(p[0].keys.length, 2);
  assert.ok(Math.abs(p[0].durS - 1.35 / 0.9) < 1e-9);
});

test("reveal leads the ear a little and never overshoots", () => {
  assert.equal(revealCount(10, 0, 1), 0);
  assert.equal(revealCount(10, 0.5, 1), 6);
  assert.equal(revealCount(10, 2, 1), 10);
  assert.equal(revealCount(10, 0.3, 0), 10);
});
