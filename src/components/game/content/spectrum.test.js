// The spectrum of what you know: twelve lines, six of them dark until play reaches them.
import test from "node:test";
import assert from "node:assert/strict";
import { SPECTRUM, HIDDEN_IDS, PREREQS, lineFor, momentLine, darkAskLine, WHOLE_LINE, numberWord } from "./spectrum.js";
import { parseLine } from "../curator/script.js";

test("twelve lines, six known, six hidden, in spectrum order", () => {
  assert.equal(SPECTRUM.length, 12);
  assert.deepEqual(SPECTRUM.filter((l) => !l.known).map((l) => l.id), HIDDEN_IDS);
  assert.ok(SPECTRUM.every((l, i) => i === 0 || l.x > SPECTRUM[i - 1].x));
  assert.equal(lineFor("elements").short, "Elements");
  assert.equal(lineFor("nope"), null);
});

test("every hidden line has a riddle, a card body and an act", () => {
  for (const id of HIDDEN_IDS) {
    const l = lineFor(id);
    assert.ok(l.riddle && l.body && l.act, id);
  }
});

test("crafting, beacons and monuments need matter first", () => {
  assert.deepEqual(PREREQS, { crafting: ["matter"], beacons: ["matter"], monuments: ["matter"] });
});

test("crafting names the cheapest affordable part from what you hold", () => {
  const u = { materials: { iron: 6 }, upgrades: { thrusters: 1 } };
  assert.equal(momentLine("crafting", { universe: u }),
    "{sly}{point:ship}You are carrying six iron.{p}{fond} That is a better engine,{p} if you want one.");
  assert.equal(momentLine("crafting", { universe: { materials: {}, upgrades: {} } }), null);
  // Mk 1 needs no matter: nothing at level 0 counts, however much you hold.
  assert.equal(momentLine("crafting", { universe: { materials: { iron: 99 }, upgrades: {} } }), null);
});

test("beacons beams only to a place on screen", () => {
  assert.match(momentLine("beacons", { universe: {}, marks: { place: { on: true } } }), /^\{awe\}\{point:place\}This place\./);
  assert.match(momentLine("beacons", { universe: {}, marks: {} }), /^\{awe\}Anywhere you like\./);
});

test("elements drops 'first time' once this universe has made gold", () => {
  assert.match(momentLine("elements", { universe: { materials: {} } }), /for the first time in this universe/);
  assert.doesNotMatch(momentLine("elements", { universe: { materials: { gold: 2 } } }), /first time/);
});

test("monuments counts your iron; self follows why", () => {
  assert.match(momentLine("monuments", { universe: { materials: { iron: 12, gold: 2 } } }), /Gold, and twelve iron\./);
  assert.match(momentLine("self", { universe: {}, why: "aggression" }), /You burned them\./);
  assert.match(momentLine("self", { universe: {}, why: "siege" }), /You turned toward them\./);
});

test("asking about a dark line gives its riddle, nothing more", () => {
  assert.equal(darkAskLine("elements"), "{sly}That dark line?{p}{thinking} Gold isn't made in stars.");
});

test("every moment line parses as a Curator script", () => {
  const u = { materials: { iron: 12, gold: 2, carbon: 4 }, upgrades: { thrusters: 1 } };
  const lines = [...HIDDEN_IDS.map((id) => momentLine(id, { universe: u, marks: { place: { on: true } } })), WHOLE_LINE];
  for (const l of lines) {
    const p = parseLine(l);
    assert.ok(p.plain.length > 10, l);
    assert.doesNotMatch(p.plain, /[{}]/, l);
  }
});

test("copy stays in sentence case (style guard: no shouting)", () => {
  for (const l of SPECTRUM) {
    for (const s of [l.name, l.riddle, l.body, l.act].filter(Boolean)) {
      assert.doesNotMatch(s.replace(/\*\*/g, ""), /\b[A-Z]{3,}\b/, s);
    }
  }
});

test("numbers under thirteen are words", () => {
  assert.equal(numberWord(6), "six");
  assert.equal(numberWord(12), "twelve");
  assert.equal(numberWord(14), "14");
});
