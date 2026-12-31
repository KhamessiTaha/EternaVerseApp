import { test } from "node:test";
import assert from "node:assert/strict";
import { eraseUniverseRecords, sweepForeignRecords, PER_UNIVERSE_PREFIXES } from "./universeRecords.js";

const mem = (o = {}) => {
  const m = new Map(Object.entries(o));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _m: m,
  };
};

test("every per-universe store is covered", () => {
  assert.deepEqual(PER_UNIVERSE_PREFIXES, [
    "ev:charted:", "ev:rumours:", "ev:travel:", "ev:directives:", "ev:opened:", "ev:lit:",
    "eterna:genesis:", "eterna:firstlight:",
  ]);
});

test("erasing also takes the first-session checklist and the first-light marker", () => {
  const s = mem({ "eterna:genesis:A": "{}", "eterna:firstlight:A": "1", "eterna:genesis:B": "{}", "eterna:warden:u1": "{}" });
  assert.equal(eraseUniverseRecords("A", s), 2);
  assert.deepEqual([...s._m.keys()].sort(), ["eterna:genesis:B", "eterna:warden:u1"]);
});

test("erasing a universe removes only its records", () => {
  const s = mem({
    "ev:charted:A": "x", "ev:travel:A": "x", "ev:lit:A": "[]", "ev:directives:A": "[]", "ev:opened:A": "[]",
    "ev:charted:B": "x", "ev:known:u1": "[]", "eterna:curator": "{}", "eterna:warden:u1": "{}", "eternaverse:settings": "{}",
  });
  assert.equal(eraseUniverseRecords("A", s), 5);
  assert.deepEqual([...s._m.keys()].sort(), ["eterna:curator", "eterna:warden:u1", "eternaverse:settings", "ev:charted:B", "ev:known:u1"]);
});

test("the sweep keeps the current universe and every account record", () => {
  const s = mem({ "ev:charted:A": "x", "ev:rumours:B": "x", "ev:opened": "[]", "ev:known:u1": "[]", "ev:minigameBests": "{}" });
  assert.equal(sweepForeignRecords("A", s), 2);
  assert.deepEqual([...s._m.keys()].sort(), ["ev:charted:A", "ev:known:u1", "ev:minigameBests", "ev:records:one-world"]);
});

test("with no universe the sweep clears every per-universe record", () => {
  const s = mem({ "ev:charted:A": "x", "ev:lit:B": "[]", "eterna:curator": "{}" });
  sweepForeignRecords(null, s);
  assert.deepEqual([...s._m.keys()], ["eterna:curator", "ev:records:one-world"]);
});

test("after the first sweep, another account's universe on this device is left alone", () => {
  const s = mem({
    "ev:records:one-world": "1", "ev:owned:u1": JSON.stringify(["A"]),
    "ev:charted:A": "x", "ev:lit:A": "[]", // u1's old universe, erased elsewhere
    "ev:charted:B": "x", "ev:rumours:B": "{}", // another account's universe
  });
  assert.equal(sweepForeignRecords("C", s, { owner: "u1" }), 2);
  assert.deepEqual([...s._m.keys()].filter((k) => k.startsWith("ev:charted") || k.startsWith("ev:rumours")).sort(), ["ev:charted:B", "ev:rumours:B"]);
  assert.equal(s.getItem("ev:owned:u1"), JSON.stringify(["C"]));
});

test("the first sweep on a device clears every pre-one-world record and marks the device", () => {
  const s = mem({ "ev:charted:old1": "x", "ev:travel:old2": "{}", "ev:charted:C": "x" });
  assert.equal(sweepForeignRecords("C", s, { owner: "u2" }), 2);
  assert.equal(s.getItem("ev:records:one-world"), "1");
  assert.equal(s.getItem("ev:owned:u2"), JSON.stringify(["C"]));
  // An account that does not know its owner sweeps nothing after that.
  s.setItem("ev:charted:D", "x");
  assert.equal(sweepForeignRecords("C", s), 0);
});

test("broken storage never throws", () => {
  const bad = { get length() { throw new Error("no"); }, key() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
  assert.equal(eraseUniverseRecords("A", bad), 0);
  assert.equal(sweepForeignRecords("A", bad), 0);
  assert.equal(eraseUniverseRecords("A", undefined), 0);
});