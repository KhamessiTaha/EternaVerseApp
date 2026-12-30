// src/components/game/world/travelStore.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { createTravelStore } from "./travelStore.js";

const memoryStorage = () => {
  const m = new Map();
  let writes = 0;
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { writes++; m.set(k, v); },
    get writes() { return writes; },
    raw: m,
  };
};

const rec = (total, x = total) => ({ total, position: { x, y: 0 }, epoch: 0 });

test("round-trips a record", () => {
  const storage = memoryStorage();
  const s = createTravelStore("u1", { storage });
  s.save(rec(4200));
  s.flush();
  assert.deepEqual(createTravelStore("u1", { storage }).load(), rec(4200));
  assert.ok(storage.raw.has("ev:travel:u1"));
});

test("universes do not share a record", () => {
  const storage = memoryStorage();
  createTravelStore("u1", { storage }).save(rec(100));
  assert.equal(createTravelStore("u2", { storage }).load(), null);
});

test("saves are throttled but flush always writes", () => {
  const storage = memoryStorage();
  let t = 1000;
  const s = createTravelStore("u1", { storage, now: () => t });
  s.save(rec(1));
  t += 100;
  s.save(rec(2));
  assert.equal(storage.writes, 1);
  assert.equal(createTravelStore("u1", { storage }).load().total, 1);
  s.flush();
  assert.equal(storage.writes, 2);
  assert.equal(createTravelStore("u1", { storage }).load().total, 2);
  s.flush();
  assert.equal(storage.writes, 2, "nothing pending, nothing written");
  t += 2000;
  s.save(rec(3));
  assert.equal(storage.writes, 3, "a save after the window writes at once");
});

test("a broken storage never throws", () => {
  const storage = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("quota"); },
  };
  const s = createTravelStore("u1", { storage });
  assert.equal(s.load(), null);
  assert.doesNotThrow(() => { s.save(rec(5)); s.flush(); });
});

test("a corrupt record loads as null", () => {
  const storage = memoryStorage();
  storage.raw.set("ev:travel:u1", "not json");
  assert.equal(createTravelStore("u1", { storage }).load(), null);
  storage.raw.set("ev:travel:u1", JSON.stringify({ total: "far", position: { x: 1, y: 1 } }));
  assert.equal(createTravelStore("u1", { storage }).load(), null);
});
