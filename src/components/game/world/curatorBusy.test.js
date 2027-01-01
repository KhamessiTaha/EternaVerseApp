import { test } from "node:test";
import assert from "node:assert/strict";
import { curatorBusy, HIT_QUIET_MS } from "./curatorBusy.js";

const calm = { situationActive: false, surge: { active: false }, now: 60000, lastHitAt: undefined };

test("the Curator is free when nothing is happening", () => {
  // SurgeSystem.getSurge() returns { active: false } between surges - an
  // object, so a plain truthiness check read it as a surge in progress.
  assert.equal(curatorBusy(calm), false);
});

test("a running surge keeps the Curator busy", () => {
  assert.equal(curatorBusy({ ...calm, surge: { active: true, total: 4 } }), true);
});

test("a situation keeps the Curator busy", () => {
  assert.equal(curatorBusy({ ...calm, situationActive: true }), true);
});

test("a recent hit keeps the Curator busy, an old one doesn't", () => {
  assert.equal(curatorBusy({ ...calm, lastHitAt: calm.now - HIT_QUIET_MS + 1 }), true);
  assert.equal(curatorBusy({ ...calm, lastHitAt: calm.now - HIT_QUIET_MS }), false);
});

test("no surge system at all counts as no surge", () => {
  assert.equal(curatorBusy({ ...calm, surge: undefined }), false);
});
