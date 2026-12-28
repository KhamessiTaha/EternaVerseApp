import { test } from "node:test";
import assert from "node:assert/strict";
import { createTextureCache } from "./textureCache.js";

function cacheWithLog(capacity) {
  const evicted = [];
  const cache = createTextureCache({ capacity, onEvict: (k) => evicted.push(k) });
  return { cache, evicted };
}

test("over capacity, the least recently unpinned texture goes first", () => {
  const { cache, evicted } = cacheWithLog(2);
  cache.add("a");
  cache.add("b");
  cache.add("c");
  cache.unpin("a");
  cache.unpin("b");
  assert.equal(cache.evictOverflow(), 1);
  assert.deepEqual(evicted, ["a"]);
  assert.equal(cache.has("a"), false);
  assert.equal(cache.has("b"), true);
  assert.equal(cache.size(), 2);
});

test("pinned (on-screen) textures are never evicted, even over capacity", () => {
  const { cache, evicted } = cacheWithLog(1);
  for (const k of ["a", "b", "c", "d"]) cache.add(k);
  assert.equal(cache.evictOverflow(), 0);
  assert.deepEqual(evicted, []);
  assert.equal(cache.size(), 4);
});

test("pinning again after unpinning protects a texture", () => {
  const { cache, evicted } = cacheWithLog(0);
  cache.add("a");
  cache.unpin("a");
  cache.pin("a");
  assert.equal(cache.evictOverflow(), 0);
  cache.unpin("a");
  assert.equal(cache.evictOverflow(), 1);
  assert.deepEqual(evicted, ["a"]);
  assert.equal(cache.has("a"), false);
});

test("a texture shown twice stays pinned until both are released", () => {
  const { cache } = cacheWithLog(0);
  cache.add("a");
  cache.pin("a");
  cache.unpin("a");
  assert.equal(cache.evictOverflow(), 0);
  cache.unpin("a");
  assert.equal(cache.evictOverflow(), 1);
});

test("unpinning an unknown or already-free key is harmless", () => {
  const { cache } = cacheWithLog(4);
  cache.unpin("ghost");
  cache.add("a");
  cache.unpin("a");
  cache.unpin("a");
  cache.pin("a");
  assert.equal(cache.evictOverflow(), 0);
});
