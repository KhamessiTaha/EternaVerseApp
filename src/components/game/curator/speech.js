// src/components/game/curator/speech.js
//
// How a Curator line plays out, ported from the prototype (lines 817-875).
// It reacts before it speaks: the line's leading feeling, acts and beams land
// first, then a short anticipation, then it types at its mood's own pace with
// beats after sentences and commas, {p}/{pp} pauses, and mid-line changes of
// face. It never touches the Eye itself; it returns effects for the caller:
//   { mood } | { act } | { point } | { blip: { freq, type, vowel } }
// `done` means the typing finished; holding and releasing the line belong to
// narrator.js's timer. The caller only steps while unpaused, so a pause simply
// freezes the line where it is.
import { MOODS } from "./moods.js";
import { parseLine } from "./script.js";

const BLIP_GAP = 0.045;

export function createSpeech() {
  return { stage: "idle", steps: [], i: 0, wait: 0, shown: "", id: null, mood: null, clock: 0, lastBlip: -1 };
}

export function resetSpeech(sp) {
  Object.assign(sp, createSpeech());
}

const leadEffect = (s) => (s.mood ? { mood: s.mood } : s.act ? { act: s.act } : s.point ? { point: s.point } : null);

/** Begin a line. Returns what the Eye does before the first letter. */
export function startSpeech(sp, line, eye) {
  resetSpeech(sp);
  const { steps } = parseLine(line.script ?? line.text ?? "");
  sp.steps = steps;
  sp.id = line.id ?? null;
  sp.mood = eye?.m ?? null;
  const effects = [];
  // It reacts before it speaks: the first feeling and look land first...
  while (sp.i < steps.length) {
    const s = steps[sp.i];
    if (s.ch !== undefined || s.pause) break;
    const fx = leadEffect(s);
    if (fx) effects.push(fx);
    if (s.mood) sp.mood = s.mood;
    sp.i++;
  }
  sp.stage = "anticipate";
  sp.wait = line.quick ? 0.25 : 0.55;
  return effects;
}

const talkOf = (ch) => (/[aeiouy]/i.test(ch) ? 1 : /[a-z]/i.test(ch) ? 0.5 : 0);

/** Advance by dt seconds. */
export function stepSpeech(sp, dt, eye) {
  const effects = [];
  let typed = false, talk = 0;
  sp.clock += dt;
  if (sp.stage === "anticipate") {
    sp.wait -= dt;
    if (sp.wait <= 0) { sp.stage = "type"; sp.wait = 0; }
    return { effects, shown: sp.shown, stage: sp.stage, talk, typed };
  }
  if (sp.stage === "type") {
    sp.wait -= dt;
    while (sp.wait <= 0 && sp.i < sp.steps.length) {
      const s = sp.steps[sp.i++];
      if (s.pause) { sp.wait += s.pause / 1000; continue; }
      if (s.mood) { effects.push({ mood: s.mood }); sp.mood = s.mood; sp.wait += 0.1; continue; }
      if (s.act) { effects.push({ act: s.act }); continue; }
      if (s.point) { effects.push({ point: s.point }); continue; }
      const ch = s.ch;
      sp.shown += ch;
      typed = true;
      talk = talkOf(ch);
      const mood = MOODS[sp.mood] || MOODS[eye?.m] || MOODS.dry;
      if (ch.trim() && sp.clock - sp.lastBlip >= BLIP_GAP - 1e-9) {
        sp.lastBlip = sp.clock;
        effects.push({ blip: { freq: mood.voice[0], type: mood.voice[1], vowel: /[aeiou]/i.test(ch) } });
      }
      const next = sp.steps[sp.i];
      const end = /[.!?]/.test(ch) && (!next || next.ch === " " || next.pause || next.mood);
      sp.wait += mood.speed / 1000 + (end ? 0.2 : /[,;:]/.test(ch) ? 0.1 : ch === "—" ? 0.14 : 0);
    }
    if (sp.i >= sp.steps.length && sp.wait <= 0) sp.stage = "done";
  }
  return { effects, shown: sp.shown, stage: sp.stage, talk, typed };
}
