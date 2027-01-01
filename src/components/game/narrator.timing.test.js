// The Curator in time: a line lasts as long as it takes to say and to read;
// urgent lines cut in; lines that waited too long, or stopped being true, are
// dropped instead of said late. Spec: 2027-01-01-curator-voice-design.md §1.
import test from "node:test";
import assert from "node:assert/strict";
import {
  narrate, narrateNow, narrateOnce, onNarration, onPrompt, askCurator, hasAskedPrompt,
  setNarratorPaused, setCuratorChatter, setNarratorSpeechDriven, lineSpoken, lineBeat,
  skipLine, onSkip, onNarrationQueued,
} from "./narrator.js";

const watch = () => {
  const seen = { line: undefined, prompt: undefined, shown: [] };
  const offs = [
    onNarration((l) => { seen.line = l; if (l) seen.shown.push(l.text); }),
    onPrompt((p) => { seen.prompt = p; }),
  ];
  return { seen, stop: () => offs.forEach((off) => off()) };
};

// Leave the singleton idle and in its defaults for the next test.
const drain = (t) => {
  setNarratorPaused(false);
  setNarratorSpeechDriven(false);
  setCuratorChatter("talkative");
  for (let i = 0; i < 10; i++) t.mock.timers.tick(30000);
};

const LONG = "An ordinary line that goes on for a fair while, as the Curator's lines tend to do.";

test("a line lives for its speech estimate, then its read hold", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate("hello"); // speech 550 + 5 x 30 = 700, hold 2000
  assert.equal(seen.line?.text, "hello");
  // The mock clock jumps to the end of a tick before running callbacks, so a
  // timer armed inside one starts from there: tick to the phase change first.
  t.mock.timers.tick(700);
  assert.equal(seen.line?.spoken, true);
  t.mock.timers.tick(1999);
  assert.equal(seen.line?.text, "hello");
  t.mock.timers.tick(1);
  assert.equal(seen.line, null);
  stop(); drain(t);
});

test("an alert cuts a musing at once", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate("Idle words about nothing much.", undefined, { muse: true });
  narrate("Incoming.", "warning");
  assert.equal(seen.line?.text, "Incoming.");
  stop(); drain(t);
});

test("an alert cuts an event line within 1.5 s when nothing drives speech", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate(LONG);
  t.mock.timers.tick(100);
  narrate("Go now.", "warning");
  assert.equal(seen.line?.text, LONG, "the event line finishes its beat");
  t.mock.timers.tick(1500);
  assert.equal(seen.line?.text, "Go now.");
  stop(); drain(t);
});

test("with the overlay driving speech, a cut waits for the next beat", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  setNarratorSpeechDriven(true);
  narrate(LONG);
  const id = seen.line.id;
  narrate("Go now.", "warning");
  t.mock.timers.tick(5000);
  assert.equal(seen.line?.text, LONG);
  lineBeat(id);
  assert.equal(seen.line?.text, "Go now.");
  stop(); drain(t);
});

test("lines wait in urgency order, and stale chatter never plays", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate(LONG);
  narrate("Some chatter.", undefined, { muse: true });
  narrate("Event B.");
  narrate("Alert X.", "warning");
  for (let i = 0; i < 60; i++) t.mock.timers.tick(500);
  assert.deepEqual(seen.shown, [LONG, "Alert X.", "Event B."]);
  stop(); drain(t);
});

test("a waiting line past its TTL is dropped, not said late", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate(LONG); // lives longer than chatter's 6 s
  narrate("Late chatter.", undefined, { urgency: "chatter" });
  for (let i = 0; i < 60; i++) t.mock.timers.tick(500);
  assert.deepEqual(seen.shown, [LONG]);
  stop(); drain(t);
});

test("a waiting line's life doesn't run while paused", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate(LONG);
  narrate("Still worth saying.");
  setNarratorPaused(true);
  t.mock.timers.tick(60000);
  setNarratorPaused(false);
  for (let i = 0; i < 40; i++) t.mock.timers.tick(500);
  assert.deepEqual(seen.shown, [LONG, "Still worth saying."]);
  stop(); drain(t);
});

test("a line queued while paused survives the pause", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  setNarratorPaused(true);
  narrate("Said behind a menu.", "warning");
  t.mock.timers.tick(120000);
  setNarratorPaused(false);
  assert.equal(seen.line?.text, "Said behind a menu.");
  stop(); drain(t);
});

test("the same topic replaces a waiting line", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate(LONG);
  narrate("Warmer.", null, { topic: "hunt" });
  narrate("Colder.", null, { topic: "hunt" });
  for (let i = 0; i < 40; i++) t.mock.timers.tick(500);
  assert.deepEqual(seen.shown, [LONG, "Colder."]);
  stop(); drain(t);
});

test("still-true is asked at the last moment", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  let flag = true;
  narrate(LONG);
  narrate("Your hull is failing.", null, { stillTrue: () => flag });
  flag = false;
  for (let i = 0; i < 40; i++) t.mock.timers.tick(500);
  assert.deepEqual(seen.shown, [LONG]);
  stop(); drain(t);
});

test("a dropped first-time line can fire again", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate(LONG);
  assert.equal(narrateOnce("t-once", "First time.", undefined, { stillTrue: () => false }), true);
  for (let i = 0; i < 40; i++) t.mock.timers.tick(500);
  assert.deepEqual(seen.shown, [LONG]);
  assert.equal(narrateOnce("t-once", "First time."), true);
  assert.equal(seen.line?.text, "First time.");
  assert.equal(narrateOnce("t-once", "First time."), false, "said once now");
  stop(); drain(t);
});

test("an alert closes the Curator's own question and keeps it askable", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  assert.equal(askCurator({ id: "t-timing-q", text: "Well?", options: [{ label: "a" }, { label: "b" }] }), true);
  assert.equal(seen.prompt?.id, "t-timing-q");
  narrate("Run.", "warning");
  assert.equal(seen.prompt, null);
  assert.equal(hasAskedPrompt("t-timing-q"), false);
  assert.equal(seen.line?.text, "Run.");
  stop(); drain(t);
});

test("essential says only alerts, guidance and answers", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  setCuratorChatter("essential");
  narrate("Plain words.");
  assert.equal(seen.line, undefined);
  narrateNow("Answer.");
  assert.equal(seen.line?.text, "Answer.");
  for (let i = 0; i < 20; i++) t.mock.timers.tick(500);
  narrate("Go.", "warning");
  assert.equal(seen.line?.text, "Go.");
  stop(); drain(t);
});

test("skip: the first finishes, the second ends", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  const skipped = [];
  const off = onSkip((id) => skipped.push(id));
  setNarratorSpeechDriven(true);
  narrate(LONG);
  const id = seen.line.id;
  assert.equal(skipLine(), "finished");
  assert.deepEqual(skipped, [id]);
  lineSpoken(id);
  t.mock.timers.tick(1499);
  assert.equal(seen.line?.id, id);
  t.mock.timers.tick(1);
  assert.equal(seen.line, null);
  t.mock.timers.tick(1000);
  narrate("Again.");
  lineSpoken(seen.line.id);
  assert.equal(skipLine(), "ended");
  assert.equal(seen.line, null);
  assert.equal(skipLine(), null);
  off(); stop(); drain(t);
});

test("a line queued during the reading phase halves the hold once", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  setNarratorSpeechDriven(true);
  narrate("hello");
  lineSpoken(seen.line.id); // hold 2000
  narrate("next");
  t.mock.timers.tick(1199);
  assert.equal(seen.line?.text, "hello");
  t.mock.timers.tick(1);
  assert.equal(seen.line, null);
  t.mock.timers.tick(700);
  assert.equal(seen.line?.text, "next");
  stop(); drain(t);
});

test("queued lines are announced, so the voice can fetch them early", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const got = [];
  const off = onNarrationQueued((l) => got.push(l.text));
  narrate("Prefetch me.");
  assert.deepEqual(got, ["Prefetch me."]);
  off(); drain(t);
});

test("the voice mood comes from the line, not the call site", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { seen, stop } = watch();
  narrate("{sly}A scripted line.", "awe");
  assert.equal(seen.line?.mood, "awe");
  assert.equal(seen.line?.voiceMood, "sly");
  stop(); drain(t);
});
