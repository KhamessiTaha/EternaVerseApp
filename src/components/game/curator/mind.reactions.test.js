// The Curator's newer reactions: streaks, games, scale, coming back, wars.
import test from "node:test";
import assert from "node:assert/strict";
import { REACTION_KINDS, reaction, diffWorld } from "./mind.js";
import { REACT_LINES } from "./lines.js";

const NEW = ["sealStreak", "perfectGame", "failedGame", "shipsLost3", "welcomeBack", "descend", "rise",
  "firstGame", "warEnded", "scanStreakBroken", "rareFind", "scan100"];

const people = (state, over = {}) => ({ state, id: "c1", tier: 1, within: 0.2, ...over });
const world = (p, over = {}) => ({ universeId: "u", age: 0.3, people: p, answers: {}, marks: {}, ...over });

test("every new reaction kind exists with a face", () => {
  for (const kind of NEW) {
    assert.ok(REACTION_KINDS.includes(kind), kind);
    const r = reaction(kind, { n: 3, scale: "galaxy", how: "won" }, world(people("thriving")));
    assert.ok(r.mood, kind);
  }
});

test("sealStreak picks its lines by n", (t) => {
  t.mock.method(Math, "random", () => 0);
  assert.equal(reaction("sealStreak", { n: 3 }).line, REACT_LINES.sealStreak[3][0]);
  assert.equal(reaction("sealStreak", { n: 6 }).line, REACT_LINES.sealStreak[6][0]);
  assert.equal(reaction("sealStreak", { n: 4 }).line, undefined);
});

test("descend picks its lines by scale", (t) => {
  t.mock.method(Math, "random", () => 0);
  assert.equal(reaction("descend", { scale: "galaxy" }).line, REACT_LINES.descend.galaxy[0]);
  assert.equal(reaction("descend", { scale: "system" }).line, REACT_LINES.descend.system[0]);
});

test("warEnded says how", () => {
  assert.equal(reaction("warEnded", { how: "won" }).line, REACT_LINES.warEnded.won);
  assert.equal(reaction("warEnded", { how: "brokered" }).line, REACT_LINES.warEnded.brokered);
});

test("diffWorld reports a war that ended", () => {
  const ev = diffWorld(world(people("war")), world(people("thriving")));
  assert.deepEqual(ev.map((e) => e.kind), ["warEnded"]);
  assert.equal(ev[0].data.how, "brokered");
});

test("a war ends won when the enemy is gone", () => {
  const ev = diffWorld(world(people("siege"), { enemyId: "c9", extinctIds: [] }), world(people("thriving"), { extinctIds: ["c9"] }));
  assert.equal(ev.find((e) => e.kind === "warEnded").data.how, "won");
});

test("a war ending for a different people is not this war", () => {
  const ev = diffWorld(world(people("war")), world(people("thriving", { id: "c2" })));
  assert.ok(!ev.some((e) => e.kind === "warEnded"));
});
