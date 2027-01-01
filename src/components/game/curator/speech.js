// src/components/game/curator/speech.js
//
// How a Curator line plays out, ported from the prototype (lines 817-875).
// It reacts before it speaks: the line's leading feeling, acts and beams land
// first, then a short anticipation, then it speaks. It never touches the Eye
// itself; it returns effects for the caller:
//   { mood } | { act } | { point } | { blip: { freq, type, vowel } }
//
// Two ways to speak:
// - character mode types at the mood's own pace, scaled by the player's text
//   speed (curator/pace.js), with beats after sentences and commas, {p}/{pp}
//   pauses and mid-line changes of face;
// - timeline mode follows George's voice: each chunk of the plan
//   (curator/voicePlan.js) reveals against the audio clock the caller passes
//   as `now`, and its effects fire when it begins. No blips over a voice.
//
// `done` means the speaking finished; holding and releasing the line belong to
// narrator.js's timer. `beat` marks the frame a beat passed (a pause, a change
// of face, a sentence or chunk end): where a cut line may give way. The
// caller only steps while unpaused, so a pause simply freezes the line.
import { MOODS } from "./moods.js";
import { parseLine } from "./script.js";
import { PACE } from "./pace.js";
import { revealCount } from "./voicePlan.js";

const BLIP_GAP = 0.045;

export function createSpeech() {
  return {
    stage: "idle", steps: [], i: 0, wait: 0, shown: "", full: "", id: null, mood: null, clock: 0, lastBlip: -1,
    pace: PACE.normal, blips: true, timeline: null, fired: [], ended: [],
  };
}

export function resetSpeech(sp) {
  Object.assign(sp, createSpeech());
}

const leadEffect = (s) => (s.mood ? { mood: s.mood } : s.act ? { act: s.act } : s.point ? { point: s.point } : null);

/**
 * Begin a line. Returns what the Eye does before the first letter.
 * opts: pace (PACE.*), timeline (a voicePlan, or null to type), blips (emit
 * the per-letter chirp in character mode).
 */
export function startSpeech(sp, line, eye, { pace = PACE.normal, timeline = null, blips = true } = {}) {
  resetSpeech(sp);
  const { steps, plain } = parseLine(line.script ?? line.text ?? "");
  sp.steps = steps;
  sp.full = plain;
  sp.id = line.id ?? null;
  sp.mood = eye?.m ?? null;
  sp.pace = pace || PACE.normal;
  sp.blips = blips;
  sp.timeline = timeline?.length ? timeline : null;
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
  if (sp.timeline) {
    // ...and those are the first chunk's opening effects: they don't fire twice.
    sp.fired = sp.timeline.map((_, k) => k === 0);
    sp.ended = sp.timeline.map(() => false);
  }
  sp.stage = "anticipate";
  sp.wait = line.quick ? 0.25 : 0.55;
  return effects;
}

/** Show the whole line now and stop (a skip). Returns the full text. */
export function finishSpeech(sp) {
  sp.shown = sp.full;
  sp.i = sp.steps.length;
  sp.wait = 0;
  sp.stage = "done";
  if (sp.timeline) {
    sp.fired = sp.timeline.map(() => true);
    sp.ended = sp.timeline.map(() => true);
  }
  return sp.shown;
}

const talkOf = (ch) => (/[aeiouy]/i.test(ch) ? 1 : /[a-z]/i.test(ch) ? 0.5 : 0);

function stepTimeline(sp, now) {
  const effects = [];
  let beat = false;
  const tl = sp.timeline;
  let shown = "";
  tl.forEach((c, k) => {
    if (!sp.fired[k] && now >= c.startS) {
      sp.fired[k] = true;
      for (const fx of c.effects ?? []) {
        effects.push(fx);
        if (fx.mood) sp.mood = fx.mood;
      }
    }
    const end = c.startS + c.durS;
    if (!sp.ended[k] && now >= end) { sp.ended[k] = true; beat = true; }
    if (now >= end) shown += c.raw;
    else if (now >= c.startS) shown += c.raw.slice(0, revealCount(c.raw.length, now - c.startS, c.durS));
  });
  const last = tl[tl.length - 1];
  const before = sp.shown;
  sp.shown = sp.pace.instant ? sp.full : shown;
  const typed = sp.shown.length > before.length;
  if (now >= last.startS + last.durS) sp.stage = "done";
  else if (now >= tl[0].startS) sp.stage = "type";
  else sp.stage = "anticipate";
  const talk = typed ? talkOf(sp.shown[sp.shown.length - 1]) : 0;
  return { effects, shown: sp.shown, stage: sp.stage, talk, typed, beat };
}

/** Advance by dt seconds. In timeline mode, `now` is the line's audio clock. */
export function stepSpeech(sp, dt, eye, { now } = {}) {
  sp.clock += dt;
  if (sp.timeline && sp.stage !== "done" && sp.stage !== "idle") return stepTimeline(sp, now ?? sp.clock);
  const effects = [];
  let typed = false, talk = 0, beat = false;
  if (sp.stage === "anticipate") {
    sp.wait -= dt;
    if (sp.wait > 0) return { effects, shown: sp.shown, stage: sp.stage, talk, typed, beat };
    if (sp.pace.instant) {
      // Instant: everything at once, every remaining direction with it.
      for (; sp.i < sp.steps.length; sp.i++) {
        const fx = leadEffect(sp.steps[sp.i]);
        if (fx) effects.push(fx);
        if (sp.steps[sp.i].mood) sp.mood = sp.steps[sp.i].mood;
      }
      sp.shown = sp.full;
      sp.stage = "done";
      return { effects, shown: sp.shown, stage: sp.stage, talk: 0, typed: true, beat: true };
    }
    sp.stage = "type";
    sp.wait = 0;
    return { effects, shown: sp.shown, stage: sp.stage, talk, typed, beat };
  }
  if (sp.stage === "type") {
    const { char, beat: beatK } = sp.pace;
    sp.wait -= dt;
    while (sp.wait <= 0 && sp.i < sp.steps.length) {
      const s = sp.steps[sp.i++];
      if (s.pause) { sp.wait += (s.pause / 1000) * beatK; beat = true; continue; }
      if (s.mood) { effects.push({ mood: s.mood }); sp.mood = s.mood; sp.wait += 0.1 * beatK; beat = true; continue; }
      if (s.act) { effects.push({ act: s.act }); continue; }
      if (s.point) { effects.push({ point: s.point }); continue; }
      const ch = s.ch;
      sp.shown += ch;
      typed = true;
      talk = talkOf(ch);
      const mood = MOODS[sp.mood] || MOODS[eye?.m] || MOODS.dry;
      if (sp.blips && ch.trim() && sp.clock - sp.lastBlip >= BLIP_GAP - 1e-9) {
        sp.lastBlip = sp.clock;
        effects.push({ blip: { freq: mood.voice[0], type: mood.voice[1], vowel: /[aeiou]/i.test(ch) } });
      }
      const next = sp.steps[sp.i];
      const end = /[.!?]/.test(ch) && (!next || next.ch === " " || next.pause || next.mood);
      if (end) beat = true;
      sp.wait += (mood.speed / 1000) * char + (end ? 0.2 : /[,;:]/.test(ch) ? 0.1 : ch === "—" ? 0.14 : 0) * beatK;
    }
    if (sp.i >= sp.steps.length && sp.wait <= 0) sp.stage = "done";
  }
  return { effects, shown: sp.shown, stage: sp.stage, talk, typed, beat };
}
