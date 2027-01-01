import { test } from "node:test";
import assert from "node:assert/strict";
import { derelictLore, FATES } from "./derelictLore.js";

test("the same wreck always tells the same story", () => {
  assert.deepEqual(derelictLore("w1", { ageGyr: 6 }), derelictLore("w1", { ageGyr: 6 }));
});

test("a wreck has a name, a people, a fate, three logs and a black box", () => {
  const l = derelictLore("w2", { ageGyr: 4 });
  assert.match(l.shipName, /^the [A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.match(l.people, /^the [A-Z][a-z]+$/);
  assert.ok(FATES.includes(l.fate));
  assert.equal(l.logs.length, 3);
  assert.deepEqual(l.logs.map((x) => x.id), ["derelict:w2:0", "derelict:w2:1", "derelict:w2:2"]);
  assert.equal(l.blackBox.id, "derelict:w2:box");
  for (const x of [...l.logs, l.blackBox]) {
    assert.ok(x.title && x.author && x.text, x.id);
    assert.equal(x.ship, l.shipName);
  }
  assert.equal(l.blackBox.blackBox, true);
});

test("no template slot is ever left unfilled", () => {
  for (let i = 0; i < 400; i++) {
    const l = derelictLore(`s${i}`, { ageGyr: 1 + (i % 12) });
    for (const x of [l.era, ...l.logs.map((g) => g.text + g.title + g.author), l.blackBox.text]) {
      assert.ok(!/[{}]|undefined|NaN/.test(x), `s${i}: ${x}`);
    }
  }
});

test("every fate turns up, including the eye", () => {
  const seen = new Set();
  for (let i = 0; i < 600; i++) seen.add(derelictLore(`f${i}`).fate);
  assert.deepEqual([...seen].sort(), [...FATES].sort());
});

test("the era fits inside the universe's age", () => {
  for (let i = 0; i < 100; i++) {
    const l = derelictLore(`e${i}`, { ageGyr: 0.5 });
    assert.ok(l.adriftMyr > 0 && l.adriftMyr < 500, `${l.adriftMyr}`);
  }
  assert.match(derelictLore("e1", { ageGyr: 8 }).era, /^Adrift for [\d,]+ million years$/);
});

test("the last log and the black box belong to the fate", () => {
  const byFate = {};
  for (let i = 0; i < 600 && Object.keys(byFate).length < FATES.length; i++) {
    const l = derelictLore(`g${i}`);
    byFate[l.fate] ??= l;
  }
  assert.match(byFate.eye.logs[2].text + byFate.eye.blackBox.text, /eye/i);
  assert.match(byFate.tear.logs[1].text + byFate.tear.logs[2].text, /tear/i);
});
