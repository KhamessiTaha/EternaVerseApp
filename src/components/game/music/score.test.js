import { test } from "node:test";
import assert from "node:assert/strict";
import {
  noteFreq, moodFor, ERA_MOODS, degreeToMidi, chordAt, huntWarmth, dangerLevel, tearLevel,
  musicLevels, MINIGAME_DUCK, VOICE_DUCK, arpPlays, arpDegree, pulsePlays, phraseForBar, stepSeconds, WONDER_THEME,
} from "./score.js";
import { PHASE_ORDER } from "../world/cosmicProfile.js";

test("noteFreq is equal temperament around A4", () => {
  assert.equal(noteFreq(69), 440);
  assert.ok(Math.abs(noteFreq(81) - 880) < 1e-9);
  assert.ok(Math.abs(noteFreq(60) - 261.6256) < 1e-3);
});

test("every cosmic era has a mood, and unknown phases fall back to the stellar peak", () => {
  for (const phase of PHASE_ORDER) assert.equal(moodFor(phase).era, phase);
  assert.equal(moodFor("nonsense").era, "stellar_peak");
  assert.equal(moodFor(undefined).era, "stellar_peak");
});

test("the arc is brightest and fastest at the stellar peak, darkest at the ends", () => {
  const peak = ERA_MOODS.stellar_peak;
  for (const [era, m] of Object.entries(ERA_MOODS)) {
    if (era === "stellar_peak") continue;
    assert.ok(m.brightness < peak.brightness, era);
    assert.ok(m.bpm <= peak.bpm, era);
  }
  assert.ok(ERA_MOODS.degenerate_era.bpm < ERA_MOODS.gradual_decline.bpm);
});

test("scale degrees map into the era's mode and wrap octaves", () => {
  const m = moodFor("stellar_peak"); // G ionian
  assert.equal(degreeToMidi(m, 0), 43);
  assert.equal(degreeToMidi(m, 2), 47);   // major third
  assert.equal(degreeToMidi(m, 7), 55);   // octave
  assert.equal(degreeToMidi(m, -1), 42);  // leading tone below
  assert.equal(degreeToMidi(m, 0, 1), 55);
  const dark = moodFor("dark_ages"); // D phrygian: flat second
  assert.equal(degreeToMidi(dark, 1) - degreeToMidi(dark, 0), 1);
});

test("chords follow the progression, two bars each, and loop", () => {
  const m = moodFor("stellar_peak");
  assert.deepEqual(chordAt(m, 0), [0, 2, 4]);
  assert.deepEqual(chordAt(m, 1), [0, 2, 4]);
  assert.deepEqual(chordAt(m, 2), [5, 7, 9]);
  assert.deepEqual(chordAt(m, 8), chordAt(m, 0));
});

test("hunt warmth rises with the sweep's band and leans with its trend", () => {
  assert.equal(huntWarmth(null), 0);
  assert.equal(huntWarmth({ detected: false, reading: null }), 0);
  const detected = huntWarmth({ detected: true, reading: null });
  const faint = huntWarmth({ detected: true, reading: { band: "faint", trend: "new" } });
  const strong = huntWarmth({ detected: true, reading: { band: "strong", trend: "steady" } });
  const locked = huntWarmth({ detected: true, reading: { band: "locked", trend: "warmer" } });
  assert.ok(detected > 0 && detected < faint && faint < strong && strong < locked);
  assert.equal(locked, 1);
  const warmer = huntWarmth({ reading: { band: "clear", trend: "warmer" } });
  const colder = huntWarmth({ reading: { band: "clear", trend: "colder" } });
  assert.ok(warmer > colder);
});

test("danger and tear levels", () => {
  assert.equal(dangerLevel(0), 0);
  assert.ok(dangerLevel(1) > 0.5);
  assert.equal(dangerLevel(5), 1);
  assert.equal(tearLevel(), 0);
  assert.equal(tearLevel({ surge: { active: false } }), 0);
  assert.equal(tearLevel({ surge: { active: true, escalated: true } }), 1);
  assert.ok(tearLevel({ crisis: true }) > 0);
  const early = tearLevel({ situation: { kind: "cascade", fraction: 1 } });
  const late = tearLevel({ situation: { kind: "cascade", fraction: 0.1 } });
  assert.ok(late > early);
  assert.equal(tearLevel({ situation: { kind: "windfall", fraction: 0.1 } }), 0);
});

test("layer levels follow what the player is doing", () => {
  const calm = musicLevels({});
  assert.equal(calm.arp, 0);
  assert.equal(calm.tension, 0);
  assert.equal(calm.pulse, 0);
  assert.ok(calm.pad > 0.5 && calm.melody > 0);

  const hot = musicLevels({ warmth: 1 });
  assert.ok(hot.arp > 0.9 && hot.pulse > 0);

  const fight = musicLevels({ warmth: 1, danger: 1 });
  assert.equal(fight.tension, 1);
  assert.ok(fight.arp < hot.arp, "combat crowds out the hunt");
  assert.equal(fight.melody, 0, "no calm phrases mid-fight");

  const found = musicLevels({ found: 1 });
  assert.equal(found.melody, 1);
  assert.ok(found.brightness > calm.brightness);

  const lost = musicLevels({ warmth: 1, danger: 1, lost: 1 });
  for (const k of ["pad", "arp", "pulse", "tension", "melody"]) assert.equal(lost[k], 0, k);

  for (const v of Object.values(musicLevels({ warmth: 9, danger: -3, tear: NaN, found: 2 }))) {
    assert.ok(v >= 0 && v <= 1);
  }
});

// Measured (scratchpad balance/mix.mjs): the full score peaks at -12.5 dBFS,
// above the minigame's own feedback (hit, win: about -15), so during a
// minigame the score steps back about 9 dB and the game's sounds lead.
test("the score steps back during a minigame", () => {
  const full = musicLevels({ warmth: 1, danger: 1, tear: 1 });
  const ducked = musicLevels({ warmth: 1, danger: 1, tear: 1, minigame: true });
  for (const k of ["pad", "arp", "pulse", "tension", "melody"]) {
    assert.ok(Math.abs(ducked[k] - full[k] * MINIGAME_DUCK) < 1e-12, k);
  }
  assert.equal(ducked.brightness, full.brightness, "the colour stays, only the level drops");
  assert.equal(MINIGAME_DUCK, 0.35);
});

test("the score steps back while the Curator speaks", () => {
  const full = musicLevels({ warmth: 1, danger: 1, tear: 1 });
  const ducked = musicLevels({ warmth: 1, danger: 1, tear: 1, voice: true });
  for (const k of ["pad", "arp", "pulse", "tension", "melody"]) {
    assert.ok(Math.abs(ducked[k] - full[k] * VOICE_DUCK) < 1e-12, k);
  }
  assert.equal(VOICE_DUCK, 0.6);
});

test("a minigame and the voice stack", () => {
  const full = musicLevels({ warmth: 1, danger: 1, tear: 1 });
  const both = musicLevels({ warmth: 1, danger: 1, tear: 1, minigame: true, voice: true });
  for (const k of ["pad", "arp", "pulse", "tension", "melody"]) {
    assert.ok(Math.abs(both[k] - full[k] * 0.35 * 0.6) < 1e-12, k);
  }
});

test("the arp thickens with warmth: a few downbeats when cold, every step when locked", () => {
  const count = (w) => [...Array(8).keys()].filter((s) => arpPlays(s, w)).length;
  assert.equal(count(0), 2);
  assert.equal(count(1), 8);
  assert.ok(count(0.5) > count(0) && count(0.5) < count(1));
  assert.ok(arpPlays(0, 0), "the downbeat always plays");
  assert.ok(arpPlays(8, 0), "steps wrap per bar");
});

test("arp notes are chord tones", () => {
  const chord = [5, 7, 9];
  for (let s = 0; s < 12; s++) {
    const d = arpDegree(chord, s);
    assert.ok(chord.includes(d) || chord.includes(d - 7), `step ${s}`);
  }
});

test("pulse is silent at rest, half notes when faint, quarters under threat", () => {
  assert.equal([...Array(8).keys()].filter((s) => pulsePlays(s, 0)).length, 0);
  assert.equal([...Array(8).keys()].filter((s) => pulsePlays(s, 0.3)).length, 2);
  assert.equal([...Array(8).keys()].filter((s) => pulsePlays(s, 1)).length, 4);
});

test("calm phrases start only on every other chord change, deterministically", () => {
  assert.equal(phraseForBar(1), null);
  assert.equal(phraseForBar(2), null);
  assert.ok(phraseForBar(0));
  assert.ok(phraseForBar(4));
  assert.deepEqual(phraseForBar(12), phraseForBar(12));
  assert.equal(phraseForBar(-4), null);
});

test("the Wonder theme fills exactly two bars and tempo math is sane", () => {
  assert.equal(WONDER_THEME.reduce((n, x) => n + x.len, 0), 16);
  assert.ok(Math.abs(stepSeconds(moodFor("stellar_peak")) - 60 / 72 / 2) < 1e-12);
});

test("the main menu has its own calm mood", () => {
  assert.deepEqual(moodFor("menu"), { era: "menu", root: 38, mode: "lydian", bpm: 48, progression: [0, 4, 1, 0], brightness: 0.28 });
  assert.equal(moodFor("nonsense").era, "stellar_peak");
});