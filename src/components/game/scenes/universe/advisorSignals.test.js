// What the advisor can see of the scene: vectors from the player.
import test from "node:test";
import assert from "node:assert/strict";
import { advisorSignals, cheapestUpgrade } from "./advisorSignals.js";

const scene = (over = {}) => ({
  time: { now: 0 },
  player: { x: 0, y: 0 },
  chunkSystem: { loadedChunks: new Map([["0,0", { salvage: [{ x: 900, y: 0, collected: true }, { x: 0, y: 1200 }], objects: [] }]]) },
  anomalySystem: { all: () => [{ x: 5000, y: 0, awake: false }, { x: -3000, y: 0, awake: true }] },
  universe: { research: { points: 0 }, upgrades: {}, materials: {} },
  ...over,
});

test("the nearest awake tear and uncollected salvage, as vectors", () => {
  const s = advisorSignals(scene());
  assert.deepEqual(s.anomaly, { dx: -3000, dy: 0 });
  assert.deepEqual(s.salvage, { dx: 0, dy: 1200 });
  assert.equal(s.water, null);
  assert.equal(s.people, null);
  assert.equal(s.leadInside, false);
});

test("inside a lead, and whether the sweep was heard there", () => {
  const sc = scene({
    rumourSystem: { store: { list: () => [{ x: 1000, y: 0, r: 3500 }] } },
    signalSystem: { lastSweep: { origin: { x: 200, y: 0 } } },
  });
  const s = advisorSignals(sc);
  assert.equal(s.leadInside, true);
  assert.equal(s.swept, true);
  assert.deepEqual(s.lead, { dx: 1000, dy: 0 });
});

test("cached for a second", () => {
  const sc = scene();
  const a = advisorSignals(sc);
  sc.player = { x: 100, y: 0 };
  sc.time.now = 500;
  assert.equal(advisorSignals(sc), a);
  sc.time.now = 1200;
  assert.notEqual(advisorSignals(sc), a);
});

test("the cheapest upgrade the points cover", () => {
  assert.equal(cheapestUpgrade({ research: { points: 10 }, upgrades: {}, materials: {} }), null);
  assert.deepEqual(cheapestUpgrade({ research: { points: 45 }, upgrades: {}, materials: {} }), { label: "Ion Thrusters" });
});

test("no player, no signals", () => {
  assert.equal(advisorSignals(scene({ player: null })), null);
});
