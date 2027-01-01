// The advisor: what's worth saying about where things are, and when.
import test from "node:test";
import assert from "node:assert/strict";
import { createAdvisorMemory, noteActivity, advise, bestAdvice, bearingWords } from "./advisor.js";
import { whatNow } from "./mind.js";

const world = (over = {}) => ({
  people: { state: "thriving", tier: 1, within: 0.3 },
  marks: {},
  stability: 1,
  signals: null,
  hull: 100,
  moving: false,
  situation: false,
  surge: false,
  cometMsLeft: null,
  surveyLeft: null,
  ...over,
});
const tear = (dx, dy) => ({ anomaly: { dx, dy } });

test("bearing words", () => {
  assert.deepEqual(bearingWords(0, -500), { dir: "north", far: "close by" });
  assert.deepEqual(bearingWords(3000, 3000), { dir: "south-east", far: "a few sectors out" });
  assert.deepEqual(bearingWords(9000, 0), { dir: "east", far: "far out" });
});

test("stability speaks once per band, with the nearest tear", () => {
  const m = createAdvisorMemory();
  assert.equal(advise(world({ stability: 0.65, signals: tear(2000, 0) }), m, 0), null);
  const said = advise(world({ stability: 0.58, signals: tear(2000, 0) }), m, 1000);
  assert.equal(said.id, "stability60");
  assert.match(said.script, /east, a few sectors out/);
  assert.equal(said.urgency, "event");
  assert.equal(advise(world({ stability: 0.57, signals: tear(2000, 0) }), m, 200000), null);
});

test("0.3 is an alert", () => {
  const m = createAdvisorMemory();
  advise(world({ stability: 0.35, signals: tear(0, 800) }), m, 0);
  const said = advise(world({ stability: 0.28, signals: tear(0, 800) }), m, 1000);
  assert.equal(said.id, "stability30");
  assert.equal(said.urgency, "alert");
  assert.match(said.script, /south, close by/);
});

test("a crossing with no tear in sight says nothing", () => {
  const m = createAdvisorMemory();
  advise(world({ stability: 0.65 }), m, 0);
  assert.equal(advise(world({ stability: 0.58 }), m, 1000), null);
});

test("the advisor keeps its cooldowns", () => {
  const m = createAdvisorMemory();
  noteActivity(m, 0);
  const w = world({ hull: 20, cometMsLeft: 30000, signals: { salvage: { dx: 1500, dy: 0 }, water: { dx: 0, dy: 2500 } } });
  const first = advise(w, m, 1000);
  assert.equal(first.id, "salvage");
  assert.equal(first.topic, "hull");
  assert.equal(advise(w, m, 20000), null);
  const second = advise(w, m, 26001);
  assert.equal(second.id, "comet");
  assert.equal(second.topic, "comet");
  // Each rule waits 90 s before it repeats.
  assert.equal(advise(w, m, 60000), null);
  assert.equal(advise(w, m, 91001).id, "salvage");
});

test("aimless needs 90 s of flying without activity", () => {
  const m = createAdvisorMemory();
  noteActivity(m, 0);
  const w = world({ moving: true, directive: { label: "Learn to read a sky" } });
  assert.equal(advise(w, m, 89000), null);
  const said = advise(w, m, 91000);
  assert.equal(said.id, "aimless");
  assert.equal(said.urgency, "chatter");
  assert.match(said.script, /Learn to read a sky, if you want something to do/);
});

test("stopping resets the aimless clock", () => {
  const m = createAdvisorMemory();
  noteActivity(m, 0);
  advise(world({ moving: false }), m, 60000);
  assert.equal(advise(world({ moving: true, directive: { label: "x" } }), m, 100000), null);
});

test("afford names each upgrade once", () => {
  const m = createAdvisorMemory();
  noteActivity(m, 0);
  const w = world({ signals: { affordable: { label: "Ion Thrusters" } } });
  const said = advise(w, m, 1000);
  assert.equal(said.id, "afford");
  assert.match(said.script, /Ion Thrusters/);
  assert.equal(advise(w, m, 500000), null);
  const next = advise(world({ signals: { affordable: { label: "Scanner Array" } } }), m, 600000);
  assert.match(next.script, /Scanner Array/);
});

test("afford stays quiet during a surge", () => {
  const m = createAdvisorMemory();
  assert.equal(advise(world({ surge: true, signals: { affordable: { label: "Ion Thrusters" } } }), m, 1000), null);
});

test("a wrong turn during a situation is pointed out", () => {
  const m = createAdvisorMemory();
  noteActivity(m, 0);
  const at = (d, t) => advise(world({ situation: true, signals: { situation: { dx: d, dy: 0 } } }), m, t);
  assert.equal(at(3000, 0), null);
  assert.equal(at(3600, 5000), null);
  const said = at(4200, 10000);
  assert.equal(said.id, "wrongWay");
  assert.match(said.script, /east, a few sectors out/);
});

test("bestAdvice ignores cooldowns and prefers danger", () => {
  const m = createAdvisorMemory();
  noteActivity(m, 0);
  advise(world({ hull: 20, signals: { salvage: { dx: 100, dy: 0 } } }), m, 1000);
  const w = world({ stability: 0.25, hull: 20, signals: { ...tear(-2500, 0), salvage: { dx: 100, dy: 0 } } });
  const best = bestAdvice(w);
  assert.match(best.script, /The universe is close to tearing/);
  assert.match(best.script, /west, a few sectors out/);
});

test("bestAdvice has nothing to say about a calm universe", () => {
  assert.equal(bestAdvice(world()), null);
});

test("whatNow points first", () => {
  const w = world({ stability: 0.25, signals: tear(0, -4000) });
  assert.equal(whatNow(w).text, bestAdvice(w).script);
});

test("without chatter, the chatty rules neither speak nor use up a turn", () => {
  const m = createAdvisorMemory();
  noteActivity(m, 0);
  const w = world({ signals: { affordable: { label: "Ion Thrusters" } } });
  assert.equal(advise(w, m, 1000, { chatter: false }), null);
  const danger = world({ hull: 20, signals: { affordable: { label: "Ion Thrusters" }, salvage: { dx: 100, dy: 0 } } });
  assert.equal(advise(danger, m, 2000, { chatter: false }).id, "salvage");
  assert.equal(advise(w, m, 30000).id, "afford");
});