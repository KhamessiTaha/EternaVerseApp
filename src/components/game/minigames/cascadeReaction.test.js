// src/components/game/minigames/cascadeReaction.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import cascade, { BAND } from "./games/cascadeReaction.js";

const quiet = { held: () => false, tapped: () => false, mouse: { x: 0, y: 0 }, mouseMoved: () => false, pointerDown: () => false, clicks: () => [], wheel: () => 0, sfx() {}, shake() {} };
// rand() = 0.5 makes the fusion noise exactly zero.
const still = () => 0.5;

test("cores start displaced from the ideal, outside the band's middle third", () => {
  for (let i = 0; i < 50; i++) {
    const g = cascade.create(3, quiet, Math.random);
    for (const c of g.cores) {
      const d = Math.abs(c.T - 1);
      assert.ok(d >= 0.07 && d <= 0.15, String(c.T));
    }
  }
});

test("the meter only fills while every core is in band", () => {
  const g = cascade.create(1, quiet, still);
  for (const c of g.cores) c.T = 1;
  g.t = 2; // past the opening grace
  const m0 = g.meter;
  for (let i = 0; i < 60; i++) { for (const c of g.cores) c.T = 1; g.update(1 / 60); }
  assert.ok(g.meter > m0, "rises with every core held");

  const m1 = g.meter;
  for (let i = 0; i < 60; i++) { g.cores[0].T = 1.3; for (const c of g.cores.slice(1)) c.T = 1; g.update(1 / 60); }
  assert.ok(g.meter < m1, "falls with one core out of band");
});

test("a breached core re-ignites just outside the band", () => {
  const g = cascade.create(2, quiet, still);
  g.cores[0].T = 2.5;
  g.update(1 / 60);
  assert.equal(g.breaches, 1);
  const T = g.cores[0].T;
  assert.ok(T < BAND[0] || T > BAND[1], `re-ignited at ${T}`);
  assert.ok(Math.abs(T - 1) < 0.25, `re-ignited at ${T}`);
});

test("three breaches lose", () => {
  const g = cascade.create(2, quiet, still);
  for (let k = 0; k < 3; k++) {
    g.cores[k % g.cores.length].cd = 0;
    g.cores[k % g.cores.length].T = 0.1;
    g.update(1 / 60);
  }
  assert.equal(g.state, "lost");
  assert.ok(g.reason);
});

test("focus moves with the arrow keys and wraps", () => {
  let tap = "ArrowLeft";
  const env = { ...quiet, tapped: (c) => c === tap };
  const g = cascade.create(3, env, still);
  g.update(1 / 60);
  assert.equal(g.focus, g.cores.length - 1);
  tap = "ArrowRight";
  g.update(1 / 60);
  assert.equal(g.focus, 0);
});
