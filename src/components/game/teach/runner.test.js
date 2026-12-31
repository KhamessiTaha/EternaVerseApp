// The moment runner: signals in, actions out, on the play clock.
import test from "node:test";
import assert from "node:assert/strict";
import { createTeach, stepTeach, isLit, speakMs, GAP_MS, CARD_MS, WHOLE_DELAY_MS } from "./runner.js";
import { momentLine, HIDDEN_IDS } from "../content/spectrum.js";
import { parseLine } from "../curator/script.js";

const S = (id, kind, { line = null, from = "ship" } = {}) => ({ id, kind, line, from });
const stepper = (st) => (now, signals = [], o = {}) =>
  stepTeach(st, { now, blocked: false, promptOpen: false, signals, ...o });
const L = "{fond}Hello.";

test("the pacing constants are the spec's", () => {
  assert.equal(GAP_MS, 45000);
  assert.equal(CARD_MS, 11000);
  assert.equal(WHOLE_DELAY_MS, 12000);
  const p = parseLine(L);
  assert.equal(speakMs(L), p.plain.length * 32 + p.pauseMs + 600);
});

test("a ready system speaks, unveils when its line ends, and holds the card", () => {
  const st = createTeach([]);
  const line = "{fond}Hello.";
  assert.deepEqual(stepTeach(st, { now: 0, blocked: false, promptOpen: false, signals: [S("crafting", "ready", { line })] }), []); // matter not lit yet
  const st2 = createTeach(["matter"]);
  const a = stepTeach(st2, { now: 0, blocked: false, promptOpen: false, signals: [S("crafting", "ready", { line, from: "ship" })] });
  assert.deepEqual(a.map((x) => x.type), ["pending", "say"]);
  assert.deepEqual(stepTeach(st2, { now: speakMs(line) - 1, blocked: false, promptOpen: false, signals: [] }), []);
  assert.deepEqual(stepTeach(st2, { now: speakMs(line), blocked: false, promptOpen: false, signals: [] }), [{ type: "unveil", id: "crafting", from: "ship" }]);
  assert.ok(isLit(st2, "crafting"));
});

test("two ready systems play one at a time, 45 s apart", () => {
  const go = stepper(createTeach(["matter"]));
  const first = go(0, [S("crafting", "ready", { line: L, from: "ship" }), S("beacons", "ready", { line: L, from: "ship" })]);
  assert.deepEqual(first.map((a) => [a.type, a.id]), [["pending", "crafting"], ["say", undefined]]);
  const u = speakMs(L);
  assert.deepEqual(go(u).map((a) => [a.type, a.id]), [["unveil", "crafting"]]);
  assert.deepEqual(go(u + CARD_MS + GAP_MS - 1), []);
  assert.deepEqual(go(u + CARD_MS + GAP_MS).map((a) => [a.type, a.id]), [["pending", "beacons"], ["say", undefined]]);
});

test("a repeated ready signal is one moment, said with its freshest line", () => {
  const go = stepper(createTeach(["matter"]));
  go(0, [S("crafting", "ready", { line: "{fond}Old." })], { blocked: true });
  go(500, [S("crafting", "ready", { line: "{fond}New." })], { blocked: true });
  const a = go(1000, [S("crafting", "ready", { line: "{fond}New." })]);
  assert.deepEqual(a, [{ type: "pending", id: "crafting" }, { type: "say", script: "{fond}New." }]);
  const u = 1000 + speakMs("{fond}New.");
  assert.deepEqual(go(u, [S("crafting", "ready", { line: "{fond}New." })]).map((x) => x.type), ["unveil"]);
  assert.deepEqual(go(u + CARD_MS + GAP_MS + 1, [S("crafting", "ready", { line: "{fond}New." })]), []);
});

test("nothing starts while blocked or while a question is open; it waits", () => {
  const go = stepper(createTeach([]));
  assert.deepEqual(go(0, [S("self", "ready", { line: L, from: "people" })], { blocked: true }), []);
  assert.deepEqual(go(500, [], { promptOpen: true }), []);
  assert.deepEqual(go(1000).map((a) => a.type), ["pending", "say"]);
});

test("a dying star is said once; the harvest unveils with no second line", () => {
  const go = stepper(createTeach([]));
  const pre = momentLine("matter", { universe: {} });
  const star = S("matter", "pending", { line: pre, from: "event" });
  assert.deepEqual(go(0, [star]).map((a) => a.type), ["pending", "say"]);
  assert.deepEqual(go(speakMs(pre) + 10, [star]), []);          // still on screen: not said again
  assert.deepEqual(go(60000, [S("matter", "ready", { line: null, from: "event" })]),
    [{ type: "unveil", id: "matter", from: "event" }]);
});

test("harvesting right after the warning unveils at once, not 45 s later", () => {
  const go = stepper(createTeach([]));
  const pre = momentLine("matter", { universe: {} });
  go(0, [S("matter", "pending", { line: pre, from: "event" })]);
  const end = speakMs(pre);
  go(end);
  assert.deepEqual(go(end + 2000, [S("matter", "ready", { from: "event" })]), [{ type: "unveil", id: "matter", from: "event" }]);
});

test("harvesting while the warning is still being said unveils when it ends", () => {
  const go = stepper(createTeach([]));
  const pre = momentLine("matter", { universe: {} });
  go(0, [S("matter", "pending", { line: pre, from: "event" })]);
  assert.deepEqual(go(1000, [S("matter", "ready", { from: "event" })]), []);
  assert.deepEqual(go(speakMs(pre)), [{ type: "unveil", id: "matter", from: "event" }]);
});

test("a harvest with no pre-line unveils directly", () => {
  const st = createTeach([]);
  assert.deepEqual(stepTeach(st, { now: 0, blocked: false, promptOpen: false, signals: [S("matter", "ready", { line: null, from: "event" })] }),
    [{ type: "unveil", id: "matter", from: "event" }]);
});

test("an opened panel lights silently and cancels its moment", () => {
  const go = stepper(createTeach([]));
  assert.deepEqual(go(0, [S("matter", "ready", { line: L, from: "event" })], { blocked: true }), []);
  assert.deepEqual(go(500, [S("matter", "silent")], { blocked: true }), [{ type: "light", id: "matter" }]);
  assert.deepEqual(go(1000), []);
  assert.deepEqual(go(120000), []);
});

test("a silent light ignores prerequisites: you found it yourself", () => {
  const go = stepper(createTeach([]));
  assert.deepEqual(go(0, [S("crafting", "silent")]), [{ type: "light", id: "crafting" }]);
});

test("the spectrum turns whole once, 12 s after the last unveil", () => {
  const go = stepper(createTeach(HIDDEN_IDS.filter((id) => id !== "self")));
  go(0, [S("self", "ready", { line: L, from: "people" })]);
  const u = speakMs(L);
  go(u);                                                         // unveil self
  assert.deepEqual(go(u + WHOLE_DELAY_MS - 1), []);
  assert.deepEqual(go(u + WHOLE_DELAY_MS).map((a) => a.type), ["whole"]);
  assert.deepEqual(go(u + WHOLE_DELAY_MS + 60000), []);
});

test("all lit at creation never plays whole", () => {
  const st = createTeach(HIDDEN_IDS);
  assert.deepEqual(stepTeach(st, { now: 1e9, blocked: false, promptOpen: false, signals: [] }), []);
});

test("a line taught in an earlier universe lights silently when used again", () => {
  const st = createTeach([], { taught: ["matter"] });
  const actions = stepTeach(st, { now: 0, blocked: false, promptOpen: false, signals: [{ id: "matter", kind: "ready", from: "ship", line: "x" }] });
  assert.deepEqual(actions, [{ type: "light", id: "matter" }]);
  assert.equal(isLit(st, "matter"), true);
  const pre = createTeach([], { taught: ["matter"] });
  assert.deepEqual(stepTeach(pre, { now: 0, blocked: false, promptOpen: false, signals: [{ id: "matter", kind: "pending", from: "ship", line: "x" }] }),
    [{ type: "light", id: "matter" }]);
});

test("whole is not said again in a later universe", () => {
  assert.equal(createTeach([], { taught: HIDDEN_IDS }).wholeDone, true);
  assert.equal(createTeach([], { taught: HIDDEN_IDS.slice(1) }).wholeDone, false);
});