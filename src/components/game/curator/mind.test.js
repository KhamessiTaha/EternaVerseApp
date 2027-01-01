// The Curator's mind: what it knows about the world, how it feels about it,
// and what it says when asked. Pure functions over plain data.
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCuratorWorld, diffWorld, baseMood, irisState, whatNow, howPeople, whatsThat, pokeReply, reaction,
  REACTION_KINDS,
} from "./mind.js";
import { MOOD_IDS, resolveMood } from "./moods.js";
import { CURATOR_PROMPTS } from "../content/curatorPrompts.js";

const civ = (over = {}) => ({ id: "c1", type: "Type1", technology: 35, ...over });
const uni = (over = {}) => ({
  _id: "u1", chosenCivId: "c1", civilizations: [civ()], activeWars: [], legacies: [],
  currentState: { cosmicPhase: "stellar_peak" }, ...over,
});
const build = (u, hud = {}, extra = {}) => buildCuratorWorld(u, hud, { stillMs: 0, lostAgoMs: Infinity, answers: {}, ...extra });
const W = (over = {}) => ({
  universeId: "u1", age: 0.5, stillMs: 0, lostAgoMs: Infinity, answers: {}, marks: {},
  situation: false, surge: false, comet: false, directive: null,
  people: { state: "thriving", id: "c1", name: "XW-1", tier: 1, within: 0.5 }, ...over,
});
const P = (over) => ({ state: "thriving", id: "c1", name: "XW-1", tier: 1, within: 0.5, ...over });

test("people state, each case", () => {
  assert.equal(build(uni({ chosenCivId: null })).people.state, "none");
  assert.equal(build(uni()).people.state, "thriving");
  assert.equal(build(uni({ activeWars: [{ a: "c1", b: "c2" }], civilizations: [civ(), { id: "c2", type: "Type1" }] })).people.state, "war");
  assert.equal(build(uni({ activeWars: [{ a: "c1", b: "c2" }], civilizations: [civ(), { id: "c2", type: "Type2" }] })).people.state, "siege");
  // The backend clears chosenCivId on extinction and on ascension, so the
  // last chosen id (remembered by the overlay) tells the two apart.
  assert.equal(build(uni({ chosenCivId: null, civilizations: [civ({ extinct: true })] }), {}, { lastChosenId: "c1" }).people.state, "lost");
  assert.equal(build(uni({ civilizations: [civ({ extinct: true })] })).people.state, "lost");
  assert.equal(build(uni({ chosenCivId: null, legacies: [{ civId: "c1" }] }), {}, { lastChosenId: "c1" }).people.state, "ascended");
  assert.equal(build(uni({ chosenCivId: null, legacies: [{ civId: "old" }] })).people.state, "ascended");
});

test("people carry their tier, progress and name", () => {
  const w = build(uni(), {}, { nameOf: (id) => `N-${id}` });
  assert.equal(w.people.tier, 1);
  assert.equal(w.people.within, 0.5);
  assert.equal(w.people.name, "N-c1");
});

test("age from the cosmic phase", () => {
  assert.equal(build(uni({ currentState: { cosmicPhase: "dark_ages" } })).age, 0);
  assert.equal(build(uni({ currentState: { cosmicPhase: "degenerate_era" } })).age, 1);
  assert.equal(build(uni({ currentState: { cosmicPhase: "???" } })).age, 0.5);
});

test("the snapshot carries marks, flags and the directive", () => {
  const marks = { people: { on: true, x: 1, y: 2 } };
  const w = build(uni(), { curatorMarks: marks, situation: { id: 1 }, lifeComet: null }, { directive: { label: "L", hint: "h" } });
  assert.equal(w.marks, marks);
  assert.equal(w.situation, true);
  assert.equal(w.comet, false);
  assert.deepEqual(w.directive, { label: "L", hint: "h" });
  assert.equal(w.universeId, "u1");
});

test("baseMood priority", () => {
  const war = P({}); war.state = "war";
  assert.equal(baseMood(W({ stillMs: 10000, people: { ...war } })), "sleepy");
  assert.equal(baseMood(W({ stillMs: 8000, people: { ...war } })), "worried");
  assert.equal(baseMood(W({ people: P({ state: "lost" }), lostAgoMs: 39999 })), "grief");
  assert.equal(baseMood(W({ people: P({ state: "lost" }), lostAgoMs: 40000 })), "wistful");
  assert.equal(baseMood(W({ people: P({ state: "ascended" }) })), "fond");
  assert.equal(baseMood(W({ age: 0.81 })), "wistful");
  assert.equal(baseMood(W({ age: 0.5 })), "dry");
});

test("irisState", () => {
  assert.deepEqual(irisState(W({ people: { state: "none" } })).lit, [0, 0, 0, 0]);
  assert.deepEqual(irisState(W()).lit, [1, 0.5, 0, 0]);
  assert.deepEqual(irisState(W({ people: P({ tier: 0, within: 0 }) })).lit, [1 / 18, 0, 0, 0]);
  assert.deepEqual(irisState(W({ people: P({ tier: 3, within: 1 }) })).lit, [1, 1, 1, 1]);
  assert.deepEqual(irisState(W({ people: P({ state: "ascended" }) })).lit, [1, 1, 1, 1]);
  assert.deepEqual(irisState(W({ people: P({ state: "lost" }) })).lit, [0, 0, 0, 0]);
});

test("whatNow points where it says", () => {
  const civMark = { civ: { on: true, x: 5, y: 5 } };
  assert.match(whatNow(W({ people: { state: "none" }, marks: civMark })).text, /\{point:civ\}/);
  assert.doesNotMatch(whatNow(W({ people: { state: "none" } })).text, /\{point:/);
  assert.match(whatNow(W({ people: P({ state: "siege" }) })).text, /\{point:people\}/);
  assert.match(whatNow(W({ people: P({ state: "war" }) })).text, /\{point:people\}/);
  assert.doesNotMatch(whatNow(W({ people: P({ state: "lost" }) })).text, /\{point:/);
  assert.doesNotMatch(whatNow(W({ people: P({ state: "ascended" }) })).text, /\{point:/);
  assert.match(whatNow(W({ situation: true })).text, /\{point:situation\}/);
  assert.match(whatNow(W({ comet: true })).text, /\{point:comet\}/);
  const d = whatNow(W({ directive: { label: "Hold the fabric", hint: "F at a tear" } })).text;
  assert.match(d, /Hold the fabric/);
  assert.match(d, /F at a tear\./);
  assert.match(whatNow(W()).text, /Raise them/);
});

test("whatNow never points across scales", () => {
  const up = whatNow(W({ people: P({ state: "war" }), marks: { people: { mode: "ascend", on: false } } })).text;
  assert.match(up, /Rise first/);
  assert.doesNotMatch(up, /\{point:people\}/);
  const down = whatNow(W({ people: P({ state: "war" }), marks: { people: { mode: "descend", on: true, x: 1, y: 1 } } })).text;
  assert.match(down, /\[Enter\]/);
  assert.match(down, /\{point:people\}/);
});

test("whatsThat with nothing hovered rolls its eye", () => {
  assert.match(whatsThat(W()).text, /\{act:roll\}/);
  const bh = whatsThat(W({ marks: { hover: { kind: "object", category: "phenomenon", objectClass: "black_hole", on: true, x: 1, y: 1 } } })).text;
  assert.match(bh, /black hole/);
  const mine = whatsThat(W({ marks: { hover: { kind: "civ", mine: true, on: true, x: 1, y: 1 } } })).text;
  assert.match(mine, /Yours/);
  const star = whatsThat(W({ marks: { hover: { kind: "object", category: "star", name: "HD 4821", on: true, x: 1, y: 1 } } })).text;
  assert.match(star, /HD 4821/);
});

test("howPeople phrases progress", () => {
  assert.match(howPeople(W()).text, /halfway to the next/);
  assert.match(howPeople(W({ people: { state: "none" } })).text, /Your people\?/);
  assert.match(howPeople(W({ people: P({ tier: 3, within: 1 }) })).text, /Type III/);
  assert.match(howPeople(W({ age: 0.9 })).text, /stars are going out/);
});

test("pokes escalate", () => {
  assert.deepEqual(pokeReply(1), { openMenu: true });
  assert.equal(pokeReply(3).act, "roll");
  assert.match(pokeReply(5).line, /my eye/);
  const seven = pokeReply(7, { poked7Before: false });
  assert.match(seven.line, /Fourteen universes/);
  assert.equal(seven.setFlag, "poked7");
  assert.deepEqual(pokeReply(7, { poked7Before: true }), { act: "roll" });
  assert.deepEqual(pokeReply(2), {});
});

test("diffWorld: a page load is not a new universe; a different one than last time is", () => {
  const a = W();
  assert.deepEqual(diffWorld(null, a), []);
  assert.deepEqual(diffWorld(null, a, { lastSeen: "u1" }), []);
  assert.deepEqual(diffWorld(null, a, { lastSeen: "u0" }).map((e) => e.kind), ["reset"]);
  assert.deepEqual(diffWorld(null, W({ universeId: null }), { lastSeen: "u0" }), []);
});

test("diffWorld", () => {
  const a = W();
  assert.deepEqual(diffWorld(a, W({ universeId: "u2", people: P({ id: "z" }) })).map((e) => e.kind), ["reset"]);
  assert.deepEqual(diffWorld(W({ people: { state: "none" } }), a).map((e) => e.kind), ["choose"]);
  const climb = diffWorld(W({ people: P({ tier: 0 }) }), a);
  assert.deepEqual(climb.map((e) => e.kind), ["climb"]);
  assert.equal(climb[0].data.tier, 1);
  assert.deepEqual(diffWorld(a, W({ people: P({ state: "war" }) })).map((e) => e.kind), ["war"]);
  assert.deepEqual(diffWorld(W({ people: P({ state: "war" }) }), W({ people: P({ state: "siege" }) })).map((e) => e.kind), ["siege"]);
  assert.deepEqual(diffWorld(a, W({ people: P({ state: "lost" }) })).map((e) => e.kind), ["lost"]);
  assert.deepEqual(diffWorld(W({ people: P({ tier: 3, within: 1 }) }), W({ people: P({ state: "ascended" }) })).map((e) => e.kind), ["ascend"]);
  assert.deepEqual(diffWorld(W({ age: 0.83 }), W({ age: 0.85 })).map((e) => e.kind), ["dusk"]);
  assert.deepEqual(diffWorld(W({ age: 0.85 }), W({ age: 0.86 })), []);
  assert.deepEqual(diffWorld(a, W()), []);
});

test("remembered answers change the line", () => {
  assert.match(reaction("lost", null, W({ answers: { "people-or-numbers": 0 } })).line, /people, not numbers/);
  assert.equal(reaction("lost", null, W({ answers: { "people-or-numbers": 1 } })).line, undefined);
  assert.match(reaction("war", null, W({ answers: { intervene: 0 } })).line, /step in/);
  assert.equal(reaction("war", null, W()).line, undefined);
  assert.match(reaction("choose", null, W()).line, /Good choice/);
});

test("every reaction kind is in the table", () => {
  for (const k of REACTION_KINDS) {
    const r = reaction(k, null, W());
    assert.ok(MOOD_IDS.includes(r.mood), `${k} mood`);
    assert.ok(r.holdMs > 0, `${k} hold`);
  }
  assert.equal(reaction("nope", null, W()), null);
});

test("every prompt's options use real moods", () => {
  assert.equal(CURATOR_PROMPTS.length, 15);
  for (const p of CURATOR_PROMPTS) {
    assert.equal(resolveMood(p.mood), p.mood, p.id);
    for (const o of p.options) assert.equal(resolveMood(o.mood), o.mood, `${p.id}: ${o.label}`);
  }
});

test("learning a hidden system delights it, silently", () => {
  const r = reaction("learned");
  assert.equal(r.mood, "delighted");
  assert.equal(r.holdMs, 3500);
  assert.equal(r.line, undefined);
  assert.equal(r.act, undefined);
});
