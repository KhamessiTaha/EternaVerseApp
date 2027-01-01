// src/components/game/minigames/structuralRealignment.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import seedrandom from "seedrandom";
import structural from "./games/structuralRealignment.js";

const quiet = { held: () => false, tapped: () => false, mouse: { x: 0, y: 0 }, mouseMoved: () => false, pointerDown: () => false, clicks: () => [], wheel: () => 0, sfx() {}, shake() {} };

test("a node nobody holds never moves", () => {
  const g = structural.create(3, quiet, seedrandom("s"));
  const before = g.nodes.map((n) => [n.x, n.y]);
  for (let i = 0; i < 300; i++) g.update(1 / 60);
  assert.deepEqual(g.nodes.map((n) => [n.x, n.y]), before);
});

test("the meter is the time left, and running out loses", () => {
  const g = structural.create(1, quiet, seedrandom("s"));
  assert.equal(g.meter, 1);
  for (let i = 0; i < 60 * 15; i++) g.update(1 / 60);
  assert.ok(Math.abs(g.meter - 0.5) < 0.01, String(g.meter));
  for (let i = 0; i < 60 * 16 && g.state === "play"; i++) g.update(1 / 60);
  assert.equal(g.state, "lost");
});

test("a held node follows the pointer and stays where it is dropped", () => {
  const mouse = { x: 0, y: 0 };
  let down = false, clicks = [];
  const env = { ...quiet, mouse, pointerDown: () => down, clicks: () => clicks.splice(0) };
  const g = structural.create(2, env, seedrandom("s"));
  const i = g.nodes.findIndex((n) => !n.anchor);
  const n = g.nodes[i];
  Object.assign(mouse, { x: n.x, y: n.y });
  clicks = [{ x: n.x, y: n.y }];
  down = true;
  g.update(1 / 60);
  Object.assign(mouse, { x: 500, y: 400 });
  g.update(1 / 60);
  assert.deepEqual([n.x, n.y], [500, 400]);
  down = false;
  g.update(1 / 60);
  Object.assign(mouse, { x: 100, y: 100 });
  g.update(1 / 60);
  assert.deepEqual([n.x, n.y], [500, 400]);
});

test("putting every node on its target wins", () => {
  const g = structural.create(4, quiet, seedrandom("s"));
  for (const n of g.nodes) { n.x = n.tx; n.y = n.ty; }
  for (let i = 0; i < 60 && g.state === "play"; i++) g.update(1 / 60);
  assert.equal(g.state, "won");
});
