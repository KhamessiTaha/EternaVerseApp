// The Curator's Eye: what narrator.js adds for it (moods, scripts, the ask
// menu, reactions, remembering, the question cadence).
import test from "node:test";
import assert from "node:assert/strict";
import {
  deriveMood, narrate, narrateNow, onNarration, onPrompt, askCurator, answerCurator, hasAskedPrompt,
  openAskMenu, setCuratorLogOpener, curatorReact, onCuratorReaction, getCuratorAnswer, exportRapport,
  importRapport, setCuratorFlag, hasCuratorFlag, startPromptCadence, stopPromptCadence, setCuratorChatter,
  muse, setNarratorPaused, narrateTeaching, setDarkLineHint, curatorChannelHeld, declineCurator,
} from "./narrator.js";
import { CURATOR_PROMPTS } from "./content/curatorPrompts.js";
import { getSettings } from "./settings.js";

test("deriveMood reaches the new moods", () => {
  assert.equal(deriveMood("Well done."), "proud");
  assert.equal(deriveMood("They are gone."), "grief");
  assert.equal(deriveMood("Your people will never forget."), "fond");
  assert.equal(deriveMood("Ha. Charming."), "amused");
  assert.equal(deriveMood("Careful, it's unstable."), "warning");
  assert.equal(deriveMood("Hm, what is that?"), "curious");
  assert.equal(deriveMood("The stars are going out."), "wistful");
  assert.equal(deriveMood("Remarkable. Must you?"), "annoyed");
  assert.equal(deriveMood("Behold the heavens."), "awe");
  assert.equal(deriveMood("Noted."), "proud");
});

const watch = () => {
  const seen = { line: undefined, prompt: undefined, lines: [], reactions: [] };
  const offs = [
    onNarration((l) => { seen.line = l; if (l) seen.lines.push(l); }),
    onPrompt((p) => { seen.prompt = p; }),
    onCuratorReaction((r) => { seen.reactions.push(r.kind); }),
  ];
  return { seen, stop: () => offs.forEach((off) => off()) };
};

// Leave the singleton idle for the next test.
const drain = (t) => {
  stopPromptCadence();
  setCuratorChatter("talkative");
  setNarratorPaused(false);
  for (let i = 0; i < 10; i++) t.mock.timers.tick(30000);
};

const NONE = { people: { state: "none" }, marks: {}, answers: {} };

test("a scripted line shows plain text and holds for its pauses", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate("{fond}Hi{pp} there.");
  assert.equal(seen.line?.text, "Hi there.");
  assert.equal(seen.line?.mood, "fond");
  assert.equal(seen.line?.script, "{fond}Hi{pp} there.");
  // Said in 550 + 9 x 33 (fond) + 950 ({pp}) + 200 (the full stop) = 1997 ms,
  // then read for 2000. (The mock clock runs callbacks at the end of a tick,
  // so tick to the phase change first.)
  t.mock.timers.tick(1997);
  assert.equal(seen.line?.spoken, true);
  t.mock.timers.tick(1999);
  assert.equal(seen.line?.text, "Hi there.");
  t.mock.timers.tick(1);
  assert.equal(seen.line, null);
  stop(); drain(t);
});

test("narrateNow replaces what's on screen", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate("a"); narrate("b");
  narrateNow("c");
  assert.equal(seen.line?.text, "c");
  t.mock.timers.tick(20000);
  assert.deepEqual(seen.lines.map((l) => l.text), ["a", "c"]);
  stop(); drain(t);
});

test("the ask menu opens, answers and closes", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  assert.equal(openAskMenu(() => NONE), true);
  assert.equal(seen.prompt?.isAsk, true);
  assert.equal(seen.prompt?.options.length, 5);
  answerCurator(1);
  assert.equal(seen.prompt, null);
  assert.match(seen.line?.text ?? "", /^Your people\?/);
  assert.equal(hasAskedPrompt("ask"), false);
  stop(); drain(t);
});

test("the ask menu won't push a real question aside", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  const q = { id: "eye-test-q", text: "Well?", mood: "curious", options: [{ label: "A" }, { label: "B" }] };
  assert.equal(askCurator(q), true);
  assert.equal(openAskMenu(() => NONE), false);
  assert.equal(seen.prompt?.id, "eye-test-q");
  stop(); drain(t);
});

test("the ask menu closes silently after 25 s", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  openAskMenu(() => NONE);
  t.mock.timers.tick(24999);
  assert.equal(seen.prompt?.isAsk, true);
  t.mock.timers.tick(1);
  assert.equal(seen.prompt, null);
  assert.equal(seen.lines.length, 0, "no 'No answer' line for the menu");
  stop(); drain(t);
});

test("pressing it again closes the menu", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  openAskMenu(() => NONE);
  assert.equal(openAskMenu(() => NONE), true);
  assert.equal(seen.prompt, null);
  stop(); drain(t);
});

test("the log option calls the opener", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let opened = 0;
  setCuratorLogOpener(() => { opened++; });
  openAskMenu(() => NONE);
  answerCurator(4);
  assert.equal(opened, 1);
  setCuratorLogOpener(null);
  drain(t);
});

test("reactions are rate limited per kind", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  t.mock.method(Math, "random", () => 0.99); // no reaction lines
  curatorReact("hit");
  t.mock.timers.tick(500);
  curatorReact("boost");
  t.mock.timers.tick(500);
  curatorReact("hit");
  assert.deepEqual(seen.reactions, ["hit", "boost"]);
  t.mock.timers.tick(3000);
  curatorReact("hit");
  assert.deepEqual(seen.reactions, ["hit", "boost", "hit"]);
  stop(); drain(t);
});

test("reactions are dropped while paused", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  t.mock.timers.tick(10000);
  setNarratorPaused(true);
  curatorReact("slingshot");
  setNarratorPaused(false);
  assert.deepEqual(seen.reactions, []);
  stop(); drain(t);
});

test("a reaction line never stacks on a fresh line", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  t.mock.method(Math, "random", () => 0);
  t.mock.timers.tick(10000);
  narrate("x");
  curatorReact("blackhole");
  t.mock.timers.tick(20000);
  assert.deepEqual(seen.lines.map((l) => l.text), ["x"], "the black hole line waited its turn out");
  narrate("y");
  curatorReact("choose");
  // Small steps: the mock clock runs callbacks at the end of a tick, and a
  // coarse tick would age the waiting lines past their time to live.
  for (let i = 0; i < 40; i++) t.mock.timers.tick(1000);
  assert.equal(seen.lines.length, 3, "a forced line still queues");
  stop(); drain(t);
});

test("answers are remembered and exported", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const q = CURATOR_PROMPTS.find((p) => p.id === "people-or-numbers");
  assert.equal(askCurator(q), true);
  answerCurator(0);
  assert.equal(getCuratorAnswer("people-or-numbers"), 0);
  assert.equal(exportRapport().answers["people-or-numbers"], 0);
  drain(t);
});

test("an old blob imports with defaults", () => {
  importRapport({ rapport: 0.2, asked: ["a"] });
  const r = exportRapport();
  assert.equal(r.rapport, 0.2);
  assert.ok(r.asked.includes("a"));
  assert.equal(typeof r.answers, "object");
  assert.ok(Array.isArray(r.flags));
});

test("imports adopt missing answers and union flags", () => {
  setCuratorFlag("poked7");
  importRapport({ flags: ["x"], answers: { "fire-or-cold": 1, "people-or-numbers": 1 } });
  assert.ok(hasCuratorFlag("poked7"));
  assert.ok(hasCuratorFlag("x"));
  assert.equal(getCuratorAnswer("fire-or-cold"), 1);
  assert.equal(getCuratorAnswer("people-or-numbers"), 0, "this device's answer stands");
});

test("the cadence asks after four to six minutes, and waits when busy", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  t.mock.method(Math, "random", () => 0);
  let busy = true;
  startPromptCadence(() => busy);
  t.mock.timers.tick(240000);
  assert.ok(!seen.prompt, "busy: no question");
  busy = false;
  t.mock.timers.tick(30000);
  assert.ok(seen.prompt && !seen.prompt.isAsk, "a question once it isn't busy");
  stop(); drain(t);
});

test("quiet stops musing and the cadence's questions", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  t.mock.method(Math, "random", () => 0.5); // a musing, not one of its questions
  setCuratorChatter("quiet");
  muse();
  assert.equal(seen.lines.length, 0);
  startPromptCadence(() => false);
  t.mock.timers.tick(400000);
  assert.ok(!seen.prompt, "no questions while quiet");
  muse({ now: true });
  assert.equal(seen.lines.length, 1, "asked, it still answers");
  stop(); drain(t);
});

test("the Curator is talkative by default", () => {
  assert.equal(getSettings().curatorChatter, "talkative");
});

test("a teaching line waits for an open question and never wipes it", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  const q = { id: "eye-teach-q", text: "Well?", mood: "curious", options: [{ label: "A" }, { label: "B" }] };
  assert.equal(askCurator(q), true);
  assert.equal(curatorChannelHeld(), true);
  assert.equal(narrateTeaching("{fond}Learn."), false);
  assert.equal(seen.prompt?.id, "eye-teach-q");
  declineCurator();
  stop(); drain(t);
});

test("a teaching line interrupts a musing", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  muse();
  assert.ok(seen.line);
  assert.equal(curatorChannelHeld(), false);
  assert.equal(narrateTeaching("{fond}Learn this."), true);
  assert.equal(seen.line?.text, "Learn this.");
  stop(); drain(t);
});

test("an ordinary line holds the channel until it is done", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { stop } = watch();
  narrate("Your people ascended.");
  assert.equal(curatorChannelHeld(), true);
  for (let i = 0; i < 20; i++) t.mock.timers.tick(1000);
  assert.equal(curatorChannelHeld(), false);
  stop(); drain(t);
});

test("quiet never silences a teaching line", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  setCuratorChatter("quiet");
  assert.equal(narrateTeaching("{fond}Still taught."), true);
  assert.equal(seen.line?.text, "Still taught.");
  stop(); drain(t);
});

test("'Tell me something' gives a dark line's riddle half the time", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  setDarkLineHint(() => "{sly}Hint.");
  t.mock.method(Math, "random", () => 0.1);
  muse({ now: true });
  assert.equal(seen.line?.text, "Hint.");
  t.mock.timers.tick(30000);
  t.mock.method(Math, "random", () => 0.9);
  muse({ now: true });
  assert.notEqual(seen.line?.text, "Hint.");
  setDarkLineHint(() => null);
  t.mock.method(Math, "random", () => 0.1);
  t.mock.timers.tick(30000);
  assert.doesNotThrow(() => muse({ now: true }));
  setDarkLineHint(null);
  t.mock.restoreAll();
  declineCurator();
  stop(); drain(t);
});

test("asked about a dark line, the Curator answers at once, over an ordinary line", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate("Your people ascended.");
  assert.equal(narrateTeaching("{sly}That dark line?", { now: true }), true);
  assert.equal(seen.line?.text, "That dark line?");
  stop(); drain(t);
});
