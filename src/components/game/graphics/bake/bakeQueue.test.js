import { test } from "node:test";
import assert from "node:assert/strict";
import { createBakeQueue } from "./bakeQueue.js";

test("popNearest hands out the closest item first, then the next", () => {
  const q = createBakeQueue();
  q.add("far", { x: 1000, y: 0 });
  q.add("near", { x: 10, y: 10 });
  q.add("mid", { x: 300, y: 0 });
  assert.equal(q.size(), 3);
  assert.equal(q.popNearest(0, 0).x, 10);
  assert.equal(q.popNearest(0, 0).x, 300);
  assert.equal(q.popNearest(0, 0).x, 1000);
  assert.equal(q.size(), 0);
});

test("an empty queue returns null", () => {
  assert.equal(createBakeQueue().popNearest(0, 0), null);
});

test("remove drops a queued item, so an unloaded chunk's bake never lands", () => {
  const q = createBakeQueue();
  q.add("a", { x: 0, y: 0 });
  q.add("b", { x: 5, y: 0 });
  q.remove("a");
  assert.equal(q.has("a"), false);
  assert.equal(q.popNearest(0, 0).x, 5);
  assert.equal(q.popNearest(0, 0), null);
  q.remove("missing"); // harmless
});

test("adding an existing key replaces it instead of duplicating", () => {
  const q = createBakeQueue();
  q.add("a", { x: 0, y: 0, v: 1 });
  q.add("a", { x: 0, y: 0, v: 2 });
  assert.equal(q.size(), 1);
  assert.equal(q.popNearest(0, 0).v, 2);
});
