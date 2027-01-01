// src/components/game/curator/pace.js
//
// How fast the Curator talks (the player's Text speed setting) and how long a
// line stays once it has been said. Pure: the narrator uses the estimate to
// time a line nobody is driving, and the hold to let it be read.
// Spec: docs/superpowers/specs/2027-01-01-curator-voice-design.md, §1-2.
import { MOODS } from "./moods.js";
import { parseLine } from "./script.js";

export const PACE = {
  slow:    { char: 1.6, beat: 1.4, hold: 1.4, instant: false },
  normal:  { char: 1,   beat: 1,   hold: 1,   instant: false },
  fast:    { char: 0.5, beat: 0.6, hold: 0.7, instant: false },
  instant: { char: 0,   beat: 0,   hold: 1,   instant: true },
};

export const paceOf = (name) => PACE[name] || PACE.normal;

const ANTICIPATE_MS = 550;
const ANTICIPATE_QUICK_MS = 250;
const speedOf = (mood) => (MOODS[mood] || MOODS.dry).speed;

/**
 * How long the Eye takes to say `script` at this pace: its anticipation, every
 * character at its mood's speed, and the beats speech.js adds (sentence ends,
 * commas, dashes, {p}/{pp}, mid-line changes of face).
 */
export function estimateSpeechMs(script, pace = PACE.normal, { quick = false, mood } = {}) {
  let ms = quick ? ANTICIPATE_QUICK_MS : ANTICIPATE_MS;
  if (pace.instant) return ms;
  const { steps, lead } = parseLine(script);
  let m = lead.mood || mood || "dry";
  let typed = false;
  steps.forEach((s, i) => {
    if (s.pause) { ms += s.pause * pace.beat; return; }
    if (s.mood) {
      if (typed) ms += 100 * pace.beat; // a mid-line change of face
      m = s.mood;
      return;
    }
    if (s.ch === undefined) return;
    typed = true;
    ms += speedOf(m) * pace.char;
    const next = steps[i + 1];
    const end = /[.!?]/.test(s.ch) && (!next || next.ch === " " || next.pause || next.mood);
    ms += (end ? 200 : /[,;:]/.test(s.ch) ? 100 : s.ch === "—" ? 140 : 0) * pace.beat;
  });
  return ms;
}

/** How long a said line stays up to be read. */
export function readHoldMs(chars, pace = PACE.normal, { waiting = false, skipped = false } = {}) {
  if (skipped) return 1500;
  let ms = pace.instant
    ? Math.min(9000, Math.max(2500, 900 + 55 * chars))
    : Math.min(6000, Math.max(2000, 1500 + 30 * chars)) * pace.hold;
  if (waiting) ms = Math.max(1200, ms / 2);
  return ms;
}
