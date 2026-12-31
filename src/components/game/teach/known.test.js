// Who knows what: taught ids persist per user; a returning player's systems are derived.
import test from "node:test";
import assert from "node:assert/strict";
import { getTaught, markTaught, resetTaught, getLit, markLit, clearLit } from "./knownStore.js";
import { derivedKnown } from "./derived.js";
import { userScopedKey } from "../tutorialGate.js";

const memStore = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
  };
};
const throwingStore = () => ({
  getItem() { throw new Error("no"); },
  setItem() { throw new Error("no"); },
  removeItem() { throw new Error("no"); },
});

test("taught ids persist, dedupe and survive a broken store", () => {
  const s = memStore();
  markTaught("matter", s); markTaught("matter", s); markTaught("self", s);
  assert.deepEqual(getTaught(s), ["matter", "self"]);
  resetTaught(s); assert.deepEqual(getTaught(s), []);
  assert.deepEqual(getTaught(throwingStore()), []);
  assert.doesNotThrow(() => markTaught("matter", throwingStore()));
  assert.doesNotThrow(() => resetTaught(throwingStore()));
});

test("taught ids are kept per signed-in user", () => {
  const s = memStore({ user: JSON.stringify({ userId: "u1" }) });
  markTaught("matter", s);
  assert.ok(s.keys().includes("ev:known:u1"));
  assert.equal(userScopedKey("ev:known", memStore()), "ev:known:local");
  assert.equal(userScopedKey("ev:known", throwingStore()), "ev:known:local");
});

test("a returning player's systems are derived", () => {
  const known = derivedKnown({
    universe: { materials: { iron: 3, gold: 1 }, upgrades: { thrusters: 2 }, artifacts: [{ kind: "beacon" }] },
    opened: (p) => p === "self", directivesDone: [],
  });
  assert.deepEqual([...known].sort(), ["beacons", "crafting", "elements", "matter", "self"]);
});

test("opened panels, a built monument and the gold directive count too", () => {
  const known = derivedKnown({
    universe: { materials: {}, upgrades: { thrusters: 1 }, artifacts: [{ kind: "monument" }] },
    opened: (p) => p === "materials" || p === "outfitting", directivesDone: ["gold"],
  });
  assert.deepEqual([...known].sort(), ["crafting", "elements", "matter", "monuments"]);
});

test("a new player knows none of the six", () => {
  assert.equal(derivedKnown({ universe: {}, opened: () => false, directivesDone: [] }).size, 0);
  assert.equal(derivedKnown({ universe: { materials: { iron: 0 }, upgrades: { scanner: 1 } }, opened: () => false }).size, 0);
});

test("lit lines are per universe, and taught ones stay with the Warden", () => {
  const s = memStore();
  markLit("A", "matter", s); markLit("A", "matter", s);
  assert.deepEqual(getLit("A", s), ["matter"]);
  assert.deepEqual(getLit("B", s), []);
  assert.ok(s.keys().includes("ev:lit:A"));
  clearLit("A", s);
  assert.deepEqual(getLit("A", s), []);
  assert.deepEqual(getLit(null, s), []);
  assert.deepEqual(getLit("A", throwingStore()), []);
  assert.doesNotThrow(() => markLit("A", "matter", throwingStore()));
});