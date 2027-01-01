// src/components/game/curator/director.js
//
// How things that happen move the Eye: a line starting (it reacts before it
// speaks), a line ending (it settles back), a reaction (a face, maybe an act,
// a look, a beam), and the baseline feeling it returns to when nothing is
// going on. The "brain" is plain mutable state the overlay owns; nothing here
// touches React or the DOM, and sounds go through the `play` callback.
import { createEyeState, setEyeMood, applyAct } from "./eyeMotion.js";
import { createSpeech, startSpeech, resetSpeech } from "./speech.js";
import { baseMood } from "./mind.js";
import { IDLE_PRESENCE } from "./moods.js";

const MOOD_BACK_S = 1.6;

export function createBrain() {
  return {
    eye: createEyeState("dry"),
    speech: createSpeech(),
    beam: null,        // { key, t0, dur } in eye seconds; the mark is looked up live
    focus: null,       // { key, until }
    holdUntil: 0,      // a reaction's face holds until then
    moodBackAt: 0,     // after a line, the baseline returns then
    active: null,      // the line or prompt being spoken
    lineId: null,      // its narrator id, for lineBeat / lineSpoken
    voiceNow: null,    // () => seconds on the voice's clock, when George says it
    lineT0: 0,
    lineHoldS: 0,
    blipN: 0,
    onMood: null,      // (mood) => void, for the label's colour
  };
}

/** Change how it feels (and tell whoever shows its colour). */
export function feel(brain, mood, opts) {
  const before = brain.eye.m;
  setEyeMood(brain.eye, mood, opts);
  if (brain.eye.m !== before) brain.onMood?.(brain.eye.m);
}

// A mark the beam can reach: on screen, or off it with a bearing. Never a
// beam to nothing (your people one scale away have no mark at all).
const usable = (m) => !!m && (m.on || Number.isFinite(m.ang));

export function openBeam(brain, key, durS, marks) {
  if (!usable(marks?.[key])) return false;
  brain.beam = { key, t0: brain.eye.t, dur: Math.max(1, durS) };
  return true;
}

/** The live beam's current mark, or null (and the beam ends) once it's over. */
export function liveBeamMark(brain, marks) {
  const b = brain.beam;
  if (!b) return null;
  const m = marks?.[b.key];
  if (brain.eye.t - b.t0 > b.dur || !usable(m)) { brain.beam = null; return null; }
  return m;
}

function act(brain, name, { play, reduced }) {
  const sfx = applyAct(brain.eye, name, { reduced });
  if (sfx) play?.(sfx, sfx === "curatorChirp" ? { up: true } : undefined);
}

/** Speech effects (lead or mid-line): feelings, acts, beams, voice. */
export function applyEffects(brain, effects, { marks, play, reduced = false } = {}) {
  for (const fx of effects) {
    if (fx.mood) feel(brain, fx.mood);
    else if (fx.act) act(brain, fx.act, { play, reduced });
    else if (fx.point) {
      const left = brain.lineHoldS - (brain.eye.t - brain.lineT0);
      openBeam(brain, fx.point, Math.max(0, left) + 1.5, marks);
    } else if (fx.blip) play?.("curatorBlip", { freq: fx.blip.freq, type: fx.blip.type, i: brain.blipN++ });
  }
}

/** Something happened: its face, an act, where it looks, maybe a beam. */
export function applyReaction(brain, r, { marks, play, reduced = false } = {}) {
  if (!r) return;
  const holdS = (r.holdMs ?? 2000) / 1000;
  feel(brain, r.mood);
  if (r.act) act(brain, r.act, { play, reduced });
  if (r.focus) brain.focus = { key: r.focus, until: brain.eye.t + holdS };
  if (r.point) openBeam(brain, r.point, holdS, marks);
  brain.holdUntil = brain.eye.t + holdS + MOOD_BACK_S;
}

/**
 * A line (or question) begins: it reacts first, then speaks. `pace` is the
 * player's text speed; `timeline` and `voiceNow` come from the voice when
 * George says the line (curator/voice.js startLine), else the Eye types it,
 * with `blips` or silently.
 */
export function lineStarted(brain, line, { marks, play, reduced = false, quick = false, pace, timeline = null, voiceNow = null, blips = true } = {}) {
  brain.active = line;
  // The narrator's id for the line (null for a question), when it differs
  // from the overlay's own key.
  brain.lineId = ("lineId" in line ? line.lineId : line.id) ?? null;
  brain.voiceNow = timeline ? voiceNow : null;
  brain.lineT0 = brain.eye.t;
  brain.lineHoldS = (line.holdMs ?? 10000) / 1000;
  brain.eye.presenceT = 1;
  brain.eye.formT = 1;
  if (line.mood) feel(brain, line.mood);
  const lead = startSpeech(brain.speech, { id: line.id, script: line.script ?? line.text, quick }, brain.eye, { pace, timeline, blips });
  applyEffects(brain, lead, { marks, play, reduced });
}

/** The line is gone: it settles back to watching. */
export function lineEnded(brain) {
  brain.active = null;
  brain.lineId = null;
  brain.voiceNow = null;
  resetSpeech(brain.speech);
  brain.eye.presenceT = IDLE_PRESENCE;
  brain.eye.formT = 0.5;
  brain.eye.talkT = 0;
  brain.moodBackAt = brain.eye.t + MOOD_BACK_S;
}

/** When nothing is speaking and no reaction is holding, it feels its baseline. */
export function settleMood(brain, world) {
  if (brain.active || !world) return;
  const t = brain.eye.t;
  if (t < brain.moodBackAt || t < brain.holdUntil) return;
  const b = baseMood(world);
  if (b !== brain.eye.m) feel(brain, b, { quiet: true });
}
