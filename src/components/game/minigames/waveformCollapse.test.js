// src/components/game/minigames/waveformCollapse.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import seedrandom from "seedrandom";
import waveform from "./games/waveformCollapse.js";

const quiet = { held: () => false, tapped: () => false, mouse: { x: 0, y: 0 }, mouseMoved: () => false, pointerDown: () => false, clicks: () => [], wheel: () => 0, sfx() {}, shake() {} };

test("coherence drains and ends the game", () => {
  const g = waveform.create(3, quiet, seedrandom("w"));
  assert.equal(g.coherence, 1);
  let t = 0;
  while (g.state === "play" && t < 35) { g.update(1 / 60); t += 1 / 60; }
  assert.equal(g.state, "lost");
  assert.equal(g.reason, "The superposition decohered into noise.");
});

test("a successful collapse refills coherence", () => {
  let measure = false;
  const env = { ...quiet, tapped: (c) => c === "Space" && measure };
  const g = waveform.create(1, env, seedrandom("w"));
  for (let i = 0; i < 120; i++) g.update(1 / 60);
  const before = g.coherence;
  assert.ok(before < 1);
  // Pin the packet on the target so the measurement is all but certain.
  g.center = g.target;
  g.width = 0.4;
  measure = true;
  g.update(1 / 60);
  measure = false;
  assert.equal(g.collapses, 1);
  assert.ok(g.coherence > before, `${g.coherence} <= ${before}`);
});
