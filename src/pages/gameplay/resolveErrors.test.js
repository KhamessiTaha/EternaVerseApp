// src/pages/gameplay/resolveErrors.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyResolveError } from "./resolveErrors.js";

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
