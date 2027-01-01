import { test } from "node:test";
import assert from "node:assert/strict";
import { getLore, addMolecules, addLog, addElements, visitRemnant, subscribeLore, resetLore } from "./loreStore.js";

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test("an empty store reads as nothing found", () => {
  assert.deepEqual(getLore(memory()), { molecules: [], logs: [], elements: [], remnants: 0, blackBoxes: 0 });
});

test("molecules are added once and the new ones are reported", () => {
  const s = memory();
  assert.deepEqual(addMolecules(["water", "co"], s), ["water", "co"]);
  assert.deepEqual(addMolecules(["water", "glycine"], s), ["glycine"]);
  assert.deepEqual(getLore(s).molecules, ["water", "co", "glycine"]);
});

test("a ship's logs are kept once per log id, newest first", () => {
  const s = memory();
  const a = { id: "ship1:0", ship: "the Quiet Meridian", title: "Day 4", text: "All well." };
  const b = { id: "ship1:1", ship: "the Quiet Meridian", title: "Day 9", text: "Not well." };
  assert.equal(addLog(a, s), true);
  assert.equal(addLog(a, s), false);
  addLog(b, s);
  assert.deepEqual(getLore(s).logs.map((l) => l.id), ["ship1:1", "ship1:0"]);
});

test("logs are capped so the store can't grow forever", () => {
  const s = memory();
  for (let i = 0; i < 80; i++) addLog({ id: `s:${i}`, ship: "x", title: "t", text: "y" }, s);
  assert.equal(getLore(s).logs.length, 60);
  assert.equal(getLore(s).logs[0].id, "s:79");
});

test("elements and remnants accumulate; black boxes count up", () => {
  const s = memory();
  addElements(["C", "O", "Fe"], s);
  addElements(["Fe", "Ni"], s);
  visitRemnant(s);
  visitRemnant(s);
  addLog({ id: "b", ship: "x", title: "Black box", text: "z", blackBox: true }, s);
  const lore = getLore(s);
  assert.deepEqual(lore.elements, ["C", "O", "Fe", "Ni"]);
  assert.equal(lore.remnants, 2);
  assert.equal(lore.blackBoxes, 1);
});

test("a broken or foreign record reads as nothing, never throws", () => {
  const s = memory();
  s.setItem("ev:lore", "{not json");
  assert.deepEqual(getLore(s).molecules, []);
  s.setItem("ev:lore", JSON.stringify({ molecules: "water", logs: [null, 3], remnants: -2 }));
  assert.deepEqual(getLore(s), { molecules: [], logs: [], elements: [], remnants: 0, blackBoxes: 0 });
  assert.doesNotThrow(() => addMolecules(["water"], { getItem: () => null, setItem: () => { throw new Error("full"); } }));
});

test("subscribers hear every change until they leave", () => {
  const s = memory();
  let calls = 0;
  const off = subscribeLore(() => calls++);
  addMolecules(["water"], s);
  visitRemnant(s);
  off();
  addMolecules(["co"], s);
  assert.equal(calls, 2);
  resetLore(s);
  assert.deepEqual(getLore(s).molecules, []);
});
