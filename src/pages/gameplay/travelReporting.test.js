// src/pages/gameplay/travelReporting.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldReport } from "./travelReporting.js";

const now = 10_000_000;
const base = { total: 0, accounted: 0, lastReportedTotal: 0, lastReportAt: now, now, ended: false, inFlight: false };

test("reports as soon as a step is owed, at most every 5 s", () => {
  assert.equal(shouldReport({ ...base, total: 3000, lastReportAt: now - 6000 }), true);
  assert.equal(shouldReport({ ...base, total: 3000, lastReportAt: now - 2000 }), false);
});

test("heartbeat saves position every 30 s while moving", () => {
  assert.equal(shouldReport({ ...base, total: 1000, lastReportedTotal: 500, lastReportAt: now - 31000 }), true);
  assert.equal(shouldReport({ ...base, total: 1000, lastReportedTotal: 500, lastReportAt: now - 10000 }), false);
});

test("no calls while stationary", () => {
  assert.equal(shouldReport({ ...base, total: 1000, lastReportedTotal: 1000, lastReportAt: now - 3600000 }), false);
});

test("an ended universe never reports", () => {
  assert.equal(shouldReport({ ...base, total: 15000, lastReportAt: 0, ended: true }), false);
});

test("one request at a time", () => {
  assert.equal(shouldReport({ ...base, total: 15000, lastReportAt: 0, inFlight: true }), false);
});
