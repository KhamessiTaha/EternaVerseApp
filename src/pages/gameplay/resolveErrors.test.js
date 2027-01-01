// src/pages/gameplay/resolveErrors.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyResolveError, sealRetryDelay, SEAL_RETRY_DELAYS } from "./resolveErrors.js";

test("409 is a duplicate", () => {
  assert.equal(classifyResolveError(409, {}), "duplicate");
  assert.equal(classifyResolveError(400, { duplicate: true }), "duplicate");
});

test("400 means the anomaly is gone", () => {
  assert.equal(classifyResolveError(400, { error: "not found" }), "gone");
});

test("a server error is retried", () => {
  assert.equal(classifyResolveError(500, {}), "retry");
});

test("a network error with no status is retried", () => {
  assert.equal(classifyResolveError(undefined, undefined), "retry");
});

test("a timeout or rate limit is retried", () => {
  assert.equal(classifyResolveError(408, {}), "retry");
  assert.equal(classifyResolveError(429, {}), "retry");
});

test("any other 4xx is a refusal that asking again won't change", () => {
  assert.equal(classifyResolveError(401, {}), "rejected");
  assert.equal(classifyResolveError(403, {}), "rejected");
  assert.equal(classifyResolveError(404, {}), "rejected");
});

test("seal retries back off, then give up", () => {
  assert.deepEqual(SEAL_RETRY_DELAYS, [2000, 5000, 15000, 30000, 60000]);
  assert.equal(sealRetryDelay(1), 2000);
  assert.equal(sealRetryDelay(3), 15000);
  assert.equal(sealRetryDelay(5), 60000);
  assert.equal(sealRetryDelay(6), null);
  assert.equal(sealRetryDelay(0), null);
});
