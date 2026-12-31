// The controls hint learns keys as the spectrum lights.
import test from "node:test";
import assert from "node:assert/strict";
import { hintRows } from "./hintRows.js";

const S = (...ids) => new Set(ids);

test("nothing known, no taught rows", () => {
  assert.deepEqual(hintRows({ lit: S(), fresh: S() }), { materials: null, crafting: null, self: null });
});

test("matter joins as 'Matter', with a dot until its panel is opened", () => {
  const r = hintRows({ lit: S("matter"), fresh: S("matter") });
  assert.deepEqual(r.materials, { label: "Matter", dot: "#F5BA4E" });
  assert.deepEqual(hintRows({ lit: S("matter"), fresh: S() }).materials, { label: "Matter", dot: null });
});

test("beacons or monuments make it 'Matter and building'", () => {
  assert.equal(hintRows({ lit: S("matter", "beacons"), fresh: S() }).materials.label, "Matter and building");
  assert.equal(hintRows({ lit: S("monuments"), fresh: S("monuments") }).materials.dot, "#DFA73F");
});

test("crafting and the Self join with their own keys", () => {
  const r = hintRows({ lit: S("crafting", "self"), fresh: S("self") });
  assert.deepEqual(r.crafting, { label: "Crafting", dot: null });
  assert.deepEqual(r.self, { label: "The Self", dot: "#C9B7FF" });
});
