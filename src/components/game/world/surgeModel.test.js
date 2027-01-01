// src/components/game/world/surgeModel.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleStored, surgeRefused, tallySurge, clampSurgeCount } from "./surgeModel.js";

const live = (id, extra = {}) => ({ id, surgeId: "s1", origin: "surge", resolved: false, ...extra });
const reserve = (extra = {}) => live("r", { reserve: true, revealAt: "2027-01-01T00:00:34.000Z", ...extra });
const at = (iso) => Date.parse(iso);

test("a reserve tear is hidden before revealAt", () => {
  const out = visibleStored([live("a"), reserve()], at("2027-01-01T00:00:20.000Z"));
  assert.deepEqual(out.map((a) => a.id), ["a"]);
});

test("a reserve tear shows after revealAt while a live tear is unresolved", () => {
  const out = visibleStored([live("a"), reserve()], at("2027-01-01T00:00:40.000Z"));
  assert.deepEqual(out.map((a) => a.id), ["a", "r"]);
});

test("a reserve tear stays hidden after revealAt when every live tear is resolved", () => {
  const out = visibleStored([live("a", { resolved: true }), reserve()], at("2027-01-01T00:00:40.000Z"));
  assert.deepEqual(out, []);
});

test("an expired tear is dropped before the server settles it", () => {
  const tear = live("a", { expiresAt: "2027-01-01T00:01:50.000Z" });
  assert.deepEqual(visibleStored([tear], at("2027-01-01T00:01:49.000Z")).map((a) => a.id), ["a"]);
  assert.deepEqual(visibleStored([tear], at("2027-01-01T00:01:50.000Z")), []);
});

test("resolved entries are dropped", () => {
  const flare = { id: "x", origin: "flare", resolved: true };
  const open = { id: "y", origin: "flare", resolved: false };
  assert.deepEqual(visibleStored([flare, open], 0).map((a) => a.id), ["y"]);
});

test("a refused surge is retried 20 s later", () => {
  assert.equal(surgeRefused(1000), 21000);
});

test("tallySurge counts sealed tears and tears still out there", () => {
  const ids = ["a", "b", "c", "d"];
  const out = tallySurge(ids, new Set(["a", "x"]), new Set(["b", "c", "a"]));
  assert.deepEqual(out, { resolved: 1, present: 2 });
});

test("a surge's size is what the server will open (3 to 8 live tears)", () => {
  assert.equal(clampSurgeCount(10), 8);
  assert.equal(clampSurgeCount(6), 6);
  assert.equal(clampSurgeCount(1), 3);
  assert.equal(clampSurgeCount(6.7), 6);
});