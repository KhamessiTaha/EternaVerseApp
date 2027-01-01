// The Curator holds its tongue while the game is paused: a line on screen
// keeps its remaining time, new lines wait, and a question can't time out
// behind a menu.
import test from "node:test";
import assert from "node:assert/strict";
import {
  narrate, onNarration, askCurator, onPrompt, setNarratorPaused, onNarratorPause,
  openAskMenu, startPromptCadence, stopPromptCadence,
} from "./narrator.js";

// Tracks the last value each channel emitted.
const watch = () => {
  const seen = { line: undefined, prompt: undefined, paused: undefined };
  const offs = [
    onNarration((l) => { seen.line = l; }),
    onPrompt((p) => { seen.prompt = p; }),
    onNarratorPause((p) => { seen.paused = p; }),
  ];
  return { seen, stop: () => offs.forEach((off) => off()) };
};

// Each test drains the singleton so the next starts with an idle channel.
// Several ticks: a timer scheduled inside a mocked callback only runs on the
// NEXT tick, and a line's end schedules the breath before the next line.
const drain = (t) => {
  setNarratorPaused(false);
  for (let i = 0; i < 8; i++) t.mock.timers.tick(30000);
};

test("a line on screen keeps its remaining time across a pause", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();

  narrate("hello", "dry"); // said in 700 ms, then read for 2000
  assert.equal(seen.line?.text, "hello");
  t.mock.timers.tick(700); // the read hold starts here
  t.mock.timers.tick(1300);
  setNarratorPaused(true);
  assert.equal(seen.paused, true);

  t.mock.timers.tick(60000);
  assert.equal(seen.line?.text, "hello", "paused: the line doesn't expire");

  setNarratorPaused(false);
  t.mock.timers.tick(699);
  assert.equal(seen.line?.text, "hello", "700 ms of hold were left");
  t.mock.timers.tick(1);
  assert.equal(seen.line, null);

  stop();
  drain(t);
});

test("a line said while paused waits for the resume", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();

  setNarratorPaused(true);
  narrate("later", "dry");
  t.mock.timers.tick(30000);
  assert.notEqual(seen.line?.text, "later");

  setNarratorPaused(false);
  assert.equal(seen.line?.text, "later");

  stop();
  drain(t);
});

test("a question can't time out, or be asked, while paused", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  const q = { id: "pause-test-q", text: "Well?", mood: "curious", options: [{ label: "A" }, { label: "B" }] };

  setNarratorPaused(true);
  assert.equal(askCurator(q), false, "no new questions behind a menu");
  setNarratorPaused(false);

  assert.equal(askCurator(q), true);
  t.mock.timers.tick(5000);
  setNarratorPaused(true);
  t.mock.timers.tick(60000);
  assert.equal(seen.prompt?.id, "pause-test-q", "paused: still waiting for an answer");

  setNarratorPaused(false);
  t.mock.timers.tick(11999);
  assert.equal(seen.prompt?.id, "pause-test-q");
  t.mock.timers.tick(1);
  assert.equal(seen.prompt, null, "declined after its full 17 s of unpaused time");

  stop();
  drain(t);
});

test("the ask menu can't time out behind a menu", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  openAskMenu(() => ({ people: { state: "none" }, marks: {} }));
  t.mock.timers.tick(5000);
  setNarratorPaused(true);
  t.mock.timers.tick(60000);
  setNarratorPaused(false);
  assert.equal(seen.prompt?.isAsk, true, "still open after the pause");
  t.mock.timers.tick(19999);
  assert.equal(seen.prompt?.isAsk, true);
  t.mock.timers.tick(1);
  assert.equal(seen.prompt, null, "closed after 25 s of unpaused time");
  stop();
  drain(t);
});

test("the prompt cadence holds while paused", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  t.mock.method(Math, "random", () => 0);
  startPromptCadence(() => false);
  t.mock.timers.tick(200000);
  setNarratorPaused(true);
  t.mock.timers.tick(600000);
  assert.ok(!seen.prompt, "nothing asked behind a menu");
  setNarratorPaused(false);
  t.mock.timers.tick(40000);
  assert.ok(seen.prompt, "asked once 240 s of play have passed");
  stopPromptCadence();
  stop();
  drain(t);
});
