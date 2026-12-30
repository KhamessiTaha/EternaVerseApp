// src/components/game/world/travelOdometer.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createOdometer, feedOdometer, startTotal, stepFraction, owedSteps,
  galacticPosition, resumePosition,
} from "./travelOdometer.js";

const feedAll = (state, frames) =>
  frames.reduce((s, f) => feedOdometer(s, { galactic: true, teleport: false, ...f }), state);

test("galactic flight accumulates", () => {
  const s = feedAll(createOdometer(0), [{ x: 0, y: 0 }, { x: 300, y: 400 }]);
  assert.equal(s.total, 500);
});

test("flight at other scales does not", () => {
  const s = feedAll(createOdometer(0), [
    { x: 0, y: 0 },
    { x: 5000, y: 0, galactic: false },
    { x: 0, y: 0 },
  ]);
  assert.equal(s.total, 0);
});

test("a teleport frame adds nothing", () => {
  const s = feedAll(createOdometer(0), [
    { x: 0, y: 0 },
    { x: 9000, y: 0, teleport: true },
    { x: 9100, y: 0 },
  ]);
  assert.equal(s.total, 100);
});

test("feeding returns a new state and never mutates the old one", () => {
  const a = createOdometer(10);
  const b = feedOdometer(a, { x: 1, y: 1, galactic: true, teleport: false });
  assert.notEqual(a, b);
  assert.equal(a.last, null);
});

test("the higher of server and local totals wins", () => {
  assert.equal(startTotal({ odometer: 9000 }, { total: 9600 }), 9600);
  assert.equal(startTotal({ odometer: 9000 }, null), 9000);
  assert.equal(startTotal(null, null), 0);
});

test("the galactic anchor is used while descended", () => {
  const stack = [{ playerX: 12000, playerY: -400 }, { playerX: 5, playerY: 5 }];
  assert.deepEqual(galacticPosition({ scale: "stellar" }, stack, { x: 1, y: 1 }), { x: 12000, y: -400 });
  assert.deepEqual(galacticPosition({ scale: "galactic" }, [], { x: 1, y: 2 }), { x: 1, y: 2 });
});

test("reload after the tab closed mid-flight resumes from the local record", () => {
  const universe = { travel: { odometer: 9000, position: { x: 9000, y: 0 } } };
  assert.deepEqual(resumePosition(universe, { total: 12000, position: { x: 12000, y: 0 } }), { x: 12000, y: 0 });
  assert.deepEqual(resumePosition(universe, { total: 8000, position: { x: 8000, y: 0 } }), { x: 9000, y: 0 });
  assert.deepEqual(resumePosition({}, null), { x: 0, y: 0 });
  assert.deepEqual(resumePosition({ lastPlayerPosition: { x: 4, y: 5 } }, null), { x: 4, y: 5 });
});

test("fraction and owed steps", () => {
  assert.equal(stepFraction(4500, 3000), 0.5);
  assert.equal(stepFraction(99999, 0), 1);
  assert.equal(stepFraction(100, 3000), 0);
  assert.equal(owedSteps(7500, 0), 2);
});
