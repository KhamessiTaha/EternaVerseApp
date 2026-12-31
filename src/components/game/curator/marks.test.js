import { test } from "node:test";
import assert from "node:assert/strict";
import { projectMark, nearestNotable, pickPlace } from "./marks.js";

const view = { x: 100, y: 200, width: 800, height: 450 }; // zoom 2
const rect = { left: 10, top: 20, width: 1600, height: 900 };

test("a point in view projects to viewport pixels", () => {
  assert.deepEqual(projectMark({ x: 500, y: 425 }, view, rect), { on: true, x: 810, y: 470 });
});

test("the edges count as on screen", () => {
  assert.equal(projectMark({ x: 900, y: 650 }, view, rect).on, true);
  assert.equal(projectMark({ x: 100, y: 200 }, view, rect).on, true);
});

test("above the view is off screen with a bearing", () => {
  const m = projectMark({ x: 500, y: -800 }, view, rect);
  assert.equal(m.on, false);
  assert.ok(Math.abs(m.ang - -Math.PI / 2) < 1e-9);
  assert.ok(m.dist > 0);
});

test("no target, no mark", () => {
  assert.equal(projectMark(null, view, rect), null);
});

test("the nearest notable within reach wins", () => {
  const p = { x: 0, y: 0 };
  const near = { x: 50, y: 0, name: "near" }, far = { x: 0, y: 90, name: "far" };
  assert.equal(nearestNotable(p, [far, near]), near);
  assert.equal(nearestNotable(p, [{ x: 121, y: 0 }, { x: 0, y: 200 }]), null);
  assert.equal(nearestNotable(p, []), null);
});

test("a place is the nearest Wonder on screen, else your people's world, else none", () => {
  const ship = { on: true, x: 500, y: 500 };
  const near = { on: true, x: 540, y: 500 }, far = { on: true, x: 900, y: 500 };
  const offW = { on: false, ang: 0, dist: 10 };
  const people = { on: true, x: 100, y: 100 };
  assert.equal(pickPlace({ wonders: [far, offW, near], people, ship }), near);
  assert.equal(pickPlace({ wonders: [offW], people, ship }), people);
  assert.equal(pickPlace({ wonders: [], people: { on: false, ang: 1, dist: 3 }, ship }), null);
  assert.equal(pickPlace({}), null);
});
