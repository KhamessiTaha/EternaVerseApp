import { test } from "node:test";
import assert from "node:assert/strict";
import { setCurrentUniverse, currentUniverseId, scopedKey } from "./universeScope.js";

test("scoped keys follow the current universe", () => {
  setCurrentUniverse(null);
  assert.equal(currentUniverseId(), null);
  assert.equal(scopedKey("ev:opened"), "ev:opened");
  setCurrentUniverse("A");
  assert.equal(currentUniverseId(), "A");
  assert.equal(scopedKey("ev:opened"), "ev:opened:A");
  setCurrentUniverse(null);
});