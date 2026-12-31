// The Kardashev climb, shared by PurposePanel's bar and the Curator's iris.
import test from "node:test";
import assert from "node:assert/strict";
import { TIERS, TIER_NAME, ascensionOf } from "./ascension.js";

test("ascensionOf follows the bands", () => {
  assert.deepEqual(ascensionOf({ type: "Type1", technology: 35 }), { tier: 1, within: 0.5, overall: 0.5 });
  assert.deepEqual(ascensionOf({ type: "Type3" }), { tier: 3, within: 1, overall: 1 });
  assert.deepEqual(ascensionOf({ type: "??" }), { tier: 0, within: 0, overall: 0 });
  assert.deepEqual(ascensionOf(null), { tier: 0, within: 0, overall: 0 });
});

test("PurposePanel progress is unchanged", () => {
  assert.ok(Math.abs(ascensionOf({ type: "Type2", technology: 65 }).overall - 2.5 / 3) < 1e-9);
  assert.equal(ascensionOf({ type: "Type0", technology: 999 }).within, 1);
});

test("names for the four tiers", () => {
  assert.deepEqual(TIERS, ["Type0", "Type1", "Type2", "Type3"]);
  assert.equal(TIER_NAME.Type2, "Type II");
});
