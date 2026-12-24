// src/components/game/world/chartedStore.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { createChartedStore, encodeCharted, decodeCharted, CHARTED_MAX } from "./chartedStore.js";

const memoryStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, v),
    raw: m,
  };
};

test("charting a chunk is remembered and only counts once", () => {
  const s = createChartedStore("u1", { storage: memoryStorage() });
  assert.equal(s.add(2, -3), true);
  assert.equal(s.add(2, -3), false);
  assert.equal(s.has(2, -3), true);
  assert.equal(s.has(3, -3), false);
  assert.equal(s.size, 1);
});

test("the chart survives a reload (persisted per universe)", () => {
  const storage = memoryStorage();
  const a = createChartedStore("u1", { storage });
  a.add(0, 0);
  a.add(-5, 7);
  a.flush();
  const b = createChartedStore("u1", { storage });
  assert.equal(b.has(0, 0) && b.has(-5, 7), true);
  assert.equal(createChartedStore("other", { storage }).size, 0, "universes don't share a chart");
});

test("writes are throttled, then flushed", () => {
  const storage = memoryStorage();
  let t = 0;
  const s = createChartedStore("u", { storage, now: () => t });
  s.add(1, 1);
  assert.equal(storage.raw.size, 0, "no write inside the throttle window");
  t = 5000;
  s.add(1, 2);
  assert.equal(storage.raw.size, 1, "write once the window has passed");
});

test("inRadius returns only charted chunks in the square", () => {
  const s = createChartedStore("u", { storage: memoryStorage() });
  [[0, 0], [1, 1], [3, 0], [-2, -2]].forEach(([x, y]) => s.add(x, y));
  const got = s.inRadius(0, 0, 2).map((p) => p.join(":")).sort();
  assert.deepEqual(got, ["-2:-2", "0:0", "1:1"]);
});

test("decode ignores junk and survives a broken store", () => {
  assert.deepEqual([...decodeCharted("1:2;nope;-3:-4;;5")], ["1:2", "-3:-4"]);
  assert.equal(decodeCharted(null).size, 0);
  const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  const s = createChartedStore("u", { storage: broken });
  assert.equal(s.add(1, 1), true, "still charts for the session");
  assert.doesNotThrow(() => s.flush());
});

test("the chart is capped", () => {
  const big = new Set(Array.from({ length: CHARTED_MAX }, (_, i) => `${i}:0`));
  const storage = memoryStorage();
  storage.setItem("ev:charted:u", encodeCharted(big));
  const s = createChartedStore("u", { storage });
  assert.equal(s.size, CHARTED_MAX);
  assert.equal(s.add(-1, -1), false);
});
