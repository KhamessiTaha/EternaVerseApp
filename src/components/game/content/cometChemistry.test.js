import { test } from "node:test";
import assert from "node:assert/strict";
import { MOLECULES, LIFE_SET, cometSample, lifeProgress, moleculeById } from "./cometChemistry.js";

test("ten molecules, six of them the ingredients of life", () => {
  assert.equal(MOLECULES.length, 10);
  assert.deepEqual([...LIFE_SET].sort(), ["ammonia", "formaldehyde", "glycine", "hcn", "phosphorus", "water"]);
  for (const id of LIFE_SET) assert.ok(moleculeById(id)?.life, id);
  const ids = new Set(MOLECULES.map((m) => m.id));
  assert.equal(ids.size, MOLECULES.length);
  for (const m of MOLECULES) {
    assert.ok(m.name && m.formula && m.lore, m.id);
    assert.ok(m.lines.length >= 1 && m.lines.every((x) => x > 0 && x < 1), m.id);
  }
});

test("a comet carries three or four molecules, always water, never twice", () => {
  for (let i = 0; i < 300; i++) {
    const s = cometSample(`comet-${i}`);
    assert.ok(s.length === 3 || s.length === 4, `comet-${i}: ${s.length}`);
    assert.equal(s[0], "water");
    assert.equal(new Set(s).size, s.length);
    for (const id of s) assert.ok(moleculeById(id), id);
  }
});

test("the same comet always carries the same things", () => {
  assert.deepEqual(cometSample("abc"), cometSample("abc"));
});

test("every molecule turns up, the rare ones rarely", () => {
  const counts = Object.fromEntries(MOLECULES.map((m) => [m.id, 0]));
  for (let i = 0; i < 2000; i++) for (const id of cometSample(`c${i}`)) counts[id]++;
  for (const [id, n] of Object.entries(counts)) assert.ok(n > 0, id);
  assert.ok(counts.glycine < counts.co, "glycine rarer than carbon monoxide");
  assert.ok(counts.phosphorus < counts.co2, "phosphorus rarer than CO2");
});

test("life progress counts the six, ignoring the rest", () => {
  assert.deepEqual(lifeProgress([]), { have: 0, of: 6, complete: false, missing: [...LIFE_SET] });
  const p = lifeProgress(["water", "co", "glycine", "glycine"]);
  assert.equal(p.have, 2);
  assert.equal(p.complete, false);
  assert.ok(!p.missing.includes("water"));
  assert.equal(lifeProgress([...LIFE_SET]).complete, true);
});
