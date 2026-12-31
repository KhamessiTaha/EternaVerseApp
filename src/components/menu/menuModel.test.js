import { test } from "node:test";
import assert from "node:assert/strict";
import { menuState, menuItems, universeRows, memorialLines, endTitle, quitCopy, stageWorld } from "./menuModel.js";

const alive = { name: "Kestrel Reach", age: 4.8e9, status: "running" };

test("the state comes from the load", () => {
  assert.equal(menuState({ loading: true }), "loading");
  assert.equal(menuState({ loading: false, error: new Error("500") }), "error");
  assert.equal(menuState({ loading: false, universe: null }), "none");
  assert.equal(menuState({ loading: false, universe: { status: "ended" } }), "dead");
  assert.equal(menuState({ loading: false, universe: alive }), "alive");
});

test("the alive menu leads with Continue and greys out Shared universes", () => {
  const items = menuItems("alive", { summary: alive, desktop: true });
  assert.deepEqual(items.map((i) => i.id), ["continue", "universe", "shared", "warden", "settings", "quit"]);
  assert.equal(items[0].primary, true);
  assert.equal(items[0].sub, "Kestrel Reach, 4.8 billion years");
  assert.equal(items[0].color, "hbeta");
  assert.equal(items[2].off, true);
  assert.equal(items[2].sub, "Still in development");
  assert.equal(items[5].label, "Quit to desktop");
  assert.equal(items[5].sub, "Kestrel Reach is saved");
});

test("a dead universe leads to its memorial; no universe leads to the dark", () => {
  const dead = menuItems("dead", { summary: { name: "Kestrel Reach" }, desktop: true });
  assert.deepEqual(dead.map((i) => i.id), ["memorial", "shared", "warden", "settings", "quit"]);
  assert.equal(dead[0].label, "Begin a new universe");
  assert.equal(dead[0].sub, "Kestrel Reach has ended. Look at it one last time");
  const none = menuItems("none", { desktop: true });
  assert.deepEqual(none.map((i) => i.id), ["begin", "shared", "warden", "settings", "quit"]);
  assert.equal(none[0].sub, "The dark before everything");
});

test("the web edition signs out instead of quitting", () => {
  const q = menuItems("none", { desktop: false }).at(-1);
  assert.equal(q.label, "Sign out");
  assert.equal(q.sub, "You can sign in again any time");
});

test("a backend failure offers a retry, settings and quit", () => {
  const items = menuItems("error", { desktop: true });
  assert.deepEqual(items.map((i) => i.id), ["retry", "settings", "quit"]);
  assert.equal(items[0].sub, "Couldn't reach your universe.");
  assert.deepEqual(menuItems("loading", { desktop: true }), []);
});

test("the universe rows say only what is true", () => {
  const rows = universeRows(
    { wars: 0, stability: 0.8, peoples: { count: 3, ascended: 1 }, galaxiesCharted: 9, wondersFound: ["a", "b", "c", "d", "e"] },
    { directivesDone: 3, directiveTotal: 7, litCount: 9 },
  );
  assert.deepEqual(rows, [
    ["Peoples", "Three. One has reached the stars"],
    ["Galaxies charted", "9"],
    ["Wonders found", "5 of 12"],
    ["The Long Directive", "Step 4 of 7"],
    ["What you know", "9 of 12 lines"],
  ]);
});

test("right now is said only when something presses", () => {
  const base = { peoples: { count: 0, ascended: 0 }, galaxiesCharted: 0, wondersFound: [] };
  const ctx = { directivesDone: 0, directiveTotal: 9, litCount: 6 };
  assert.deepEqual(universeRows({ ...base, wars: 1, stability: 1 }, ctx)[0], ["Right now", "A war is under way", "halpha"]);
  assert.deepEqual(universeRows({ ...base, wars: 2, stability: 1 }, ctx)[0], ["Right now", "Two wars are under way", "halpha"]);
  assert.deepEqual(universeRows({ ...base, wars: 0, stability: 0.3 }, ctx)[0], ["Right now", "Stability is failing", "halpha"]);
  const calm = universeRows({ ...base, wars: 0, stability: 0.9 }, ctx);
  assert.deepEqual(calm[0], ["Peoples", "None yet"]);
  assert.deepEqual(calm[3], ["The Long Directive", "Not begun"]);
  assert.deepEqual(universeRows({ ...base, wars: 0, stability: 1, peoples: { count: 2, ascended: 0 } }, { ...ctx, directivesDone: 9 })[0], ["Peoples", "Two"]);
  assert.deepEqual(universeRows({ ...base, wars: 0, stability: 1 }, { ...ctx, directivesDone: 9 })[3], ["The Long Directive", "Complete"]);
});

test("the memorial reads from the universe's record", () => {
  const lines = memorialLines({
    createdAt: "2026-12-20T00:00:00Z", wondersFound: ["a", "b", "c"],
    ended: { endedAt: "2026-12-31T00:00:00Z", finalAgeGyr: 13.1, civilizationsMet: 3, ascended: 1 },
  });
  assert.deepEqual(lines, [
    "It lived 13.1 billion years.",
    "Three peoples rose in it. One reached the stars and is still out there, somewhere in the dark.",
    "You found 3 of 12 Wonders.",
    "You kept it for 11 days.",
  ]);
  const quiet = memorialLines({ createdAt: "2026-12-31T00:00:00Z", wondersFound: [], ended: { endedAt: "2026-12-31T05:00:00Z", finalAgeGyr: 1.3, civilizationsMet: 0, ascended: 0 } });
  assert.equal(quiet[1], "No people you met rose in it.");
  assert.equal(quiet[3], "You kept it for less than a day.");
});

test("every end has a title", () => {
  assert.equal(endTitle("heat-death"), "Ended in heat death");
  assert.equal(endTitle("given-up"), "Let go");
  assert.equal(endTitle("big-rip"), "Torn apart");
  assert.equal(endTitle("nonsense"), "Ended");
});

test("leaving says what happens to the universe", () => {
  assert.deepEqual(quitCopy("alive", "Kestrel Reach", true), {
    kicker: "Quit to desktop", title: "Leave for now?", line: "Kestrel Reach is saved. Nothing in it moves until you come back.", confirm: "Quit to desktop",
  });
  assert.equal(quitCopy("dead", "Kestrel Reach", false).line, "Kestrel Reach will be here, just as it is now.");
  assert.equal(quitCopy("none", null, false).title, "Sign out?");
  assert.equal(quitCopy("none", null, true).line, "There is nothing to save yet.");
});
test("the stage world lights the Eye from the chosen people and rings the found Wonders", () => {
  const summary = {
    status: "running", phase: "stellar", wars: 2,
    chosenCivId: "c1", chosenCiv: { id: "c1", techLevel: 0, extinct: false }, legacyIds: [],
    wondersFound: ["blazar", "greenPea", "notAWonder"], ended: null,
  };
  const w = stageWorld("alive", summary);
  assert.equal(w.state, "alive");
  assert.deepEqual([...w.found].sort((a, b) => a - b), [3, 11]);
  assert.equal(w.iris.length, 4);
  assert.ok(w.iris[0] > 0, "a living chosen people lights the first quarter");
  assert.ok(w.life > 0 && w.life < 1);
  assert.deepEqual(w.facts, { wars: 2, wonders: 2, finalAgeGyr: 0 });
});

test("the stage world of an ended universe and of none", () => {
  const dead = stageWorld("dead", { status: "ended", wondersFound: [], ended: { finalAgeGyr: 13.4 } });
  assert.equal(dead.state, "dead");
  assert.equal(dead.facts.finalAgeGyr, 13.4);
  const none = stageWorld("none", null);
  assert.equal(none.state, "none");
  assert.equal(none.found.size, 0);
  assert.deepEqual(none.iris, [0, 0, 0, 0]);
  assert.equal(stageWorld("loading", null).state, "none");
});