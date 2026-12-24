// src/components/game/discoveryRetry.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { flushPending, queued, MAX_ATTEMPTS, BATCH_SIZE } from "./discoveryRetry.js";

const d = (id) => ({ id });
const http = (status) => Object.assign(new Error(`HTTP ${status}`), { response: { status } });

// A server that crashes on any batch containing a "poison" id - the shape of
// the star/planet schema bug.
const poisonServer = (poison, sent = []) => async (list) => {
  sent.push(list.map((x) => x.id));
  if (list.some((x) => poison.includes(x.id))) throw http(500);
  return { ok: true, n: list.length };
};

test("a healthy batch is sent once and leaves the queue", async () => {
  const queue = [queued(d("a")), queued(d("b"))];
  const sent = [];
  const { results, dropped } = await flushPending(queue, poisonServer([], sent));
  assert.deepEqual(sent, [["a", "b"]]);
  assert.equal(results.length, 1);
  assert.deepEqual(dropped, []);
  assert.equal(queue.length, 0);
});

test("one poisoned discovery no longer blocks the good ones", async () => {
  const queue = [queued(d("good1")), queued(d("bad")), queued(d("good2"))];
  const { results } = await flushPending(queue, poisonServer(["bad"]));
  assert.equal(results.length, 2, "both good discoveries got through");
  assert.deepEqual(queue.map((e) => [e.discovery.id, e.attempts]), [["bad", 1]]);
});

test("a discovery that keeps failing is dropped after MAX_ATTEMPTS", async () => {
  const queue = [queued(d("bad"))];
  const server = poisonServer(["bad"]);
  let dropped = [];
  for (let i = 0; i < MAX_ATTEMPTS; i++) ({ dropped } = await flushPending(queue, server));
  assert.deepEqual(dropped.map((x) => x.id), ["bad"]);
  assert.equal(queue.length, 0, "the queue empties instead of retrying forever");
});

test("a 4xx is permanent: dropped at once", async () => {
  const queue = [queued(d("x"))];
  const { dropped } = await flushPending(queue, async () => { throw http(404); });
  assert.deepEqual(dropped.map((x) => x.id), ["x"]);
  assert.equal(queue.length, 0);
});

test("offline (no response): everything is kept for later, nothing dropped", async () => {
  const queue = [queued(d("a")), queued(d("b"))];
  const { dropped } = await flushPending(queue, async () => { throw new Error("Network Error"); });
  assert.deepEqual(dropped, []);
  assert.deepEqual(queue.map((e) => [e.discovery.id, e.attempts]), [["a", 1], ["b", 1]]);
});

test("only BATCH_SIZE are taken per flush; the rest wait their turn", async () => {
  const queue = Array.from({ length: BATCH_SIZE + 3 }, (_, i) => queued(d(`d${i}`)));
  await flushPending(queue, poisonServer([]));
  assert.equal(queue.length, 3);
  assert.equal(queue[0].discovery.id, `d${BATCH_SIZE}`);
});

test("an empty queue is a no-op", async () => {
  let called = false;
  const out = await flushPending([], async () => { called = true; });
  assert.deepEqual(out, { results: [], dropped: [] });
  assert.equal(called, false);
});
