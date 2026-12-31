import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lineFor, wonderLine, createLineBook, pokeStep, typingDelays, holdMs,
  WONDER_LINES, GREET, ITEM_MOOD, PANEL_MOOD, BASE_MOOD, EVENT_LINES,
} from "./menuLines.js";
import { MOODS } from "./moods.js";
import { WONDER_IDS } from "../world/wonders.js";

test("every menu option has a line in every state where it appears", () => {
  const where = {
    alive: ["continue", "universe", "shared", "warden", "settings", "quit"],
    dead: ["memorial", "shared", "warden", "settings", "quit"],
    none: ["begin", "shared", "warden", "settings", "quit"],
  };
  for (const [state, ids] of Object.entries(where)) {
    for (const id of ids) {
      const l = lineFor(state, id, {});
      assert.ok(l?.text, `${state}:${id}`);
      assert.ok(MOODS[l.mood], `${state}:${id} uses a real mood`);
    }
    assert.ok(GREET[state]?.text && MOODS[GREET[state].mood]);
  }
});

test("figures come from the universe, never from the prototype", () => {
  assert.equal(lineFor("alive", "continue", { wars: 0 }).text, "Your ship is where you left it.");
  assert.equal(lineFor("alive", "continue", { wars: 2 }).text, "Your ship is where you left it. So is the war.");
  assert.equal(lineFor("alive", "panel:universe", { wonders: 1 }).text, "One Wonder found. They're circling me, if you hadn't noticed.");
  assert.equal(lineFor("alive", "panel:universe", { wonders: 5 }).text, "Five Wonders found. They're circling me, if you hadn't noticed.");
  assert.equal(lineFor("alive", "panel:universe", { wonders: 0 }).text, "No Wonders yet. When you find one, it'll circle me.");
  assert.equal(lineFor("dead", "memorial", { finalAgeGyr: 13.1 }).text, "Read it slowly. It took thirteen billion years to write.");
  assert.equal(lineFor("dead", "memorial", { finalAgeGyr: 0.6 }).text, "Read it slowly. It took less than a billion years to write.");
  assert.equal(lineFor("alive", "nothing", {}), null);
});

test("a line is said once a session", () => {
  const b = createLineBook();
  assert.equal(b.once("alive:shared"), true);
  assert.equal(b.once("alive:shared"), false);
  assert.equal(b.once("dead:shared"), true);
});

test("three quick pokes end in an eye-roll; a slow one starts over", () => {
  const b = createLineBook();
  assert.equal(pokeStep(b, 0, false).text, "Ow. I'm right here, you know.");
  assert.equal(pokeStep(b, 1000, false).mood, "annoyed");
  const third = pokeStep(b, 2000, false);
  assert.equal(third.mood, "skeptical");
  assert.equal(third.roll, true);
  assert.equal(pokeStep(b, 3000, false).mood, "skeptical", "it stays at three");
  assert.equal(pokeStep(b, 9000, false).mood, "surprised");
  assert.equal(pokeStep(createLineBook(), 0, true).text, "Mm? Oh. Nothing to see yet. Begin something.");
});

test("every Wonder has a line, found or not", () => {
  assert.deepEqual(Object.keys(WONDER_LINES).sort(), [...WONDER_IDS].sort());
  assert.equal(wonderLine("blazar", { found: true, dead: false }).text, "Blazar. A jet pointed straight at us. Rude, but bright.");
  assert.equal(wonderLine("blazar", { found: true, dead: false }).mood, "delighted");
  assert.equal(wonderLine("blazar", { found: true, dead: true }).text, "Blazar. A jet pointed straight at us. Rude, but bright. It's going dark with the rest.");
  assert.equal(wonderLine("blazar", { found: false }).text, "Not found yet. It's out there somewhere. I'm not telling.");
});

test("typing keeps the mood's pace and breathes after a sentence", () => {
  const d = typingDelays("Hi. Yo", "dry");
  assert.equal(d.length, 6);
  assert.equal(d[1], MOODS.dry.speed);
  assert.equal(d[3] - d[1], 220);
  assert.equal(holdMs("abcd"), 2600 + 35 * 4);
});

test("moods and events follow the prototype", () => {
  assert.equal(ITEM_MOOD.shared, "thinking");
  assert.equal(PANEL_MOOD.memorial, "wistful");
  assert.equal(BASE_MOOD.none, "sleepy");
  assert.equal(EVENT_LINES.born.text, "Oh. Oh, look at that. Again.");
  assert.equal(EVENT_LINES.giveup.mood, "worried");
});
