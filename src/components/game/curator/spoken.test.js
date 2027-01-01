// What George is asked to say, and the name of the file he says it in.
import test from "node:test";
import assert from "node:assert/strict";
import { spokenForm, voiceKey, spellsOut, rateFor, DYN, MOOD_RATE, VOICE_ID, VOICE_DEPTH } from "./spoken.js";
import { MOODS } from "./moods.js";

test("George, Deep", () => {
  assert.equal(VOICE_ID, "bm_george");
  assert.equal(VOICE_DEPTH, 0.9);
});

test("every mood has a speaking rate; unknown ones speak at 1", () => {
  for (const m of Object.keys(MOODS)) assert.equal(typeof MOOD_RATE[m], "number", m);
  assert.equal(rateFor("warning"), 1.1);
  assert.equal(rateFor(null), 1);
  assert.equal(rateFor("grim"), 1);
});

test("key hints: spoken after press/hold/tap, dropped otherwise", () => {
  assert.deepEqual(spokenForm("Fly to it and press [F] to mend it."), [{ text: "Fly to it and press F to mend it." }]);
  assert.deepEqual(spokenForm("Hold [SPACE] to brake."), [{ text: "Hold space to brake." }]);
  assert.deepEqual(spokenForm("Open the Locator [B] and fly."), [{ text: "Open the Locator and fly." }]);
  assert.deepEqual(spokenForm("Down through there [Enter]."), [{ text: "Down through there." }]);
  assert.deepEqual(spokenForm("Sweep [E]."), [{ text: "Sweep." }]);
});

test("tiers, compass, dashes, research points", () => {
  assert.deepEqual(spokenForm("Type III now."), [{ text: "Type three now." }]);
  assert.deepEqual(spokenForm("Type 0, then Type I."), [{ text: "Type zero, then Type one." }]);
  assert.deepEqual(spokenForm("NE, 24 sectors out"), [{ text: "north-east, 24 sectors out" }]);
  assert.deepEqual(spokenForm("Warden — stop."), [{ text: "Warden, stop." }]);
  assert.deepEqual(spokenForm("Slowly - and in research points."), [{ text: "Slowly, and in research points." }]);
  assert.deepEqual(spokenForm("It costs RP."), [{ text: "It costs research points." }]);
});

test("a bracketed key is never read as a compass point", () => {
  assert.deepEqual(spokenForm("Press [E]."), [{ text: "Press E." }]);
  assert.deepEqual(spokenForm("I see. West, then."), [{ text: "I see. West, then." }]);
});

test("interjections become phonemes and split off", () => {
  assert.deepEqual(spokenForm("Hm."), [{ ipa: "hˈəːmm", rate: 0.8 }]);
  assert.deepEqual(spokenForm("Hmm, interesting."), [{ ipa: "hˈəːmm", rate: 0.8 }, { text: "interesting." }]);
  assert.deepEqual(spokenForm("Mm."), [{ ipa: "ˈmːmm", rate: 0.8 }]);
  assert.deepEqual(spokenForm("Hm..."), [{ ipa: "hˈəːmm", rate: 0.8 }]);
});

test("nothing to say, and a generated value", () => {
  assert.deepEqual(spokenForm("[M]"), []);
  assert.equal(spokenForm(`${DYN}. A star.`), null);
});

test("keys are stable and depend on what is said and how", () => {
  const a = voiceKey({ text: "Go." }, "dry");
  assert.match(a, /^[0-9a-f]{14}$/);
  assert.equal(voiceKey({ text: "Go." }, "dry"), a);
  assert.notEqual(voiceKey({ text: "Go." }, "warning"), a);
  assert.equal(voiceKey({ text: "Go." }, "curious"), a, "same rate, same file");
  assert.notEqual(voiceKey({ text: "Go!" }, "dry"), a);
  assert.equal(voiceKey({ ipa: "hˈəːmm", rate: 0.8 }, "warning"), voiceKey({ ipa: "hˈəːmm", rate: 0.8 }, "dry"), "a phoneme piece carries its own rate");
});

test("spellsOut catches words eSpeak would read letter by letter", () => {
  assert.equal(spellsOut("the RP cost"), true);
  assert.equal(spellsOut("Hm, then."), true);
  assert.equal(spellsOut("press F to mend"), false);
  assert.equal(spellsOut("LOCKED. It's right in front of you."), false);
  assert.equal(spellsOut("a rhythm"), false);
});

test("a contraction's ending is not a word to spell", () => {
  assert.equal(spellsOut("I'll watch."), false);
  assert.equal(spellsOut("they’ll tell"), false);
  assert.equal(spellsOut("the RP's worth"), true);
});
