// Triggers: what the world shows right now, read as teaching signals.
import test from "node:test";
import assert from "node:assert/strict";
import { evaluateTriggers } from "./triggers.js";

const ev = (kind, on) => ({ event: { kind, on } });
const none = () => false;

test("a dying star on screen is pending matter; a harvest makes it ready", () => {
  assert.deepEqual(evaluateTriggers({ universe: {}, marks: ev("supernova", true), events: [], opened: none })
    .map((s) => [s.id, s.kind, s.from]), [["matter", "pending", "event"]]);
  assert.match(evaluateTriggers({ universe: {}, marks: ev("supernova", true), events: [], opened: none })[0].line, /That star is dying/);
  assert.deepEqual(evaluateTriggers({ universe: {}, marks: ev("supernova", false), events: [], opened: none }), []);
  const r = evaluateTriggers({ universe: {}, marks: {}, events: [{ kind: "harvest", source: "supernova" }], opened: none });
  assert.deepEqual(r.map((s) => [s.id, s.kind, s.line]), [["matter", "ready", null]]);
});

test("a merger harvest also teaches matter; a nebula harvest does not", () => {
  const k = (source) => evaluateTriggers({ universe: {}, marks: {}, events: [{ kind: "harvest", source }], opened: none })
    .filter((s) => s.id === "matter").map((s) => s.kind);
  assert.deepEqual(k("merger"), ["ready"]);
  assert.deepEqual(k("nebula"), []);
});

test("affording a part, a beacon or a monument is ready", () => {
  // Mk 1 needs no matter (requirementFor(track, 0) is null), so a part must be at level 1 to want any.
  const universe = { materials: { iron: 12, carbon: 4, gold: 2 }, upgrades: { thrusters: 1 }, currentState: {} };
  const ids = evaluateTriggers({ universe, marks: {}, events: [], opened: none }).map((s) => s.id);
  assert.deepEqual(ids, ["crafting", "beacons", "monuments"]);
});

test("a beacon beams to a place on screen, otherwise from the ship", () => {
  const universe = { materials: { iron: 6, carbon: 4 }, upgrades: { thrusters: 2, boostReactor: 2, scanner: 2, containment: 2 } };
  const b = (marks) => evaluateTriggers({ universe, marks, events: [], opened: none }).find((s) => s.id === "beacons");
  assert.equal(b({ place: { on: true } }).from, "place");
  assert.match(b({ place: { on: true } }).line, /This place\./);
  assert.equal(b({}).from, "ship");
});

test("a merger is ready elements only while gold can exist", () => {
  const el = (metallicity) => evaluateTriggers({ universe: { currentState: { metallicity } }, marks: ev("merger", false), events: [], opened: none })
    .filter((s) => s.id === "elements").map((s) => [s.kind, s.from]);
  assert.deepEqual(el(0.3), [["ready", "event"]]);   // gold's gate: metallicity >= 0.3
  assert.deepEqual(el(0.1), []);
});

test("a choice that moves the Self is ready self, with its why", () => {
  const r = evaluateTriggers({ universe: {}, marks: {}, events: [{ kind: "self", why: "aggression" }], opened: none });
  assert.match(r[0].line, /You burned them/);
  assert.equal(r[0].from, "people");
  const two = evaluateTriggers({ universe: {}, marks: {}, events: [{ kind: "self", why: "siege" }, { kind: "self", why: "aggression" }], opened: none });
  assert.equal(two.length, 1);
  assert.match(two[0].line, /You turned toward them/);
});

test("an opened panel is a silent signal", () => {
  const r = evaluateTriggers({ universe: {}, marks: {}, events: [], opened: (p) => p === "materials" });
  assert.deepEqual(r.map((s) => [s.id, s.kind]), [["matter", "silent"]]);
  const all = evaluateTriggers({ universe: {}, marks: {}, events: [], opened: () => true });
  assert.deepEqual(all.map((s) => [s.id, s.kind]), [["matter", "silent"], ["crafting", "silent"], ["self", "silent"]]);
});

test("nothing in the world, nothing to teach", () => {
  assert.deepEqual(evaluateTriggers({ universe: undefined, marks: undefined, events: undefined, opened: none }), []);
});
