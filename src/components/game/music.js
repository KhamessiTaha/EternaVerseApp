// src/components/game/music.js
//
// The adaptive soundtrack: a generated score that follows the game. The
// cosmic era picks the key, mode and tempo; a warming Deep Sweep thickens a
// bell arpeggio and then a heartbeat; combat and tearing space bring in a
// dissonant drone and a driving ostinato; a Wonder or echo reveal plays the
// Wonder theme. The rules (what to play, how loud) are in music/score.js;
// this file only voices them.
//
// Scheduling: a short timer schedules every eighth-note step a little ahead
// of the audio clock (the standard Web Audio "lookahead" pattern), so timing
// stays tight even when frames stutter. Layers are gain nodes whose level
// glides toward musicLevels() - a change of situation is a crossfade, never a
// cut. Like audio.js, every entry point is safe to call unconditionally and
// never throws into gameplay.
import { audioGraph, tuneAmbient } from "./audio.js";
import {
  noteFreq, moodFor, stepSeconds, degreeToMidi, chordAt, musicLevels, arpPlays, arpDegree,
  pulsePlays, phraseForBar, WONDER_THEME, RELIEF_PHRASE, STEPS_PER_BAR, BARS_PER_CHORD,
} from "./music/score.js";

const LOOKAHEAD_S = 1.2;   // schedule this far ahead (covers throttled background timers)
const TICK_MS = 150;
const FOUND_S = 24;        // how long a reveal brightens the score
const LOST_S = 5;          // how long the score drops out after losing the ship
const LAYERS = ["pad", "arp", "pulse", "tension", "melody"];

// Per-layer peak gain, before the music volume setting. The score sits well
// under the effects: it is the room, not the event.
const LAYER_GAIN = { pad: 0.5, arp: 0.42, pulse: 0.6, tension: 0.4, melody: 0.45 };

let m = null; // the running score (see startMusic)

const safe = (fn) => (...args) => {
  try {
    return fn(...args);
  } catch {
    // Never let music break gameplay
    return undefined;
  }
};

// ---------------------------------------------------------------- voices

function envGain(ctx, dest, t0, peak, attack, hold, release) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.setValueAtTime(peak, t0 + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
  g.connect(dest);
  return { g, end: t0 + attack + hold + release };
}

function osc(ctx, type, freq, dest, t0, end, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (detune) o.detune.setValueAtTime(detune, t0);
  o.connect(dest);
  o.start(t0);
  o.stop(end + 0.05);
  return o;
}

/** A pad chord: two detuned saws per note through the shared pad filter, plus a sine bass. */
function padChord(t0, dur, chord) {
  const { ctx, mood, layers, padFilter } = m;
  // Each chord's release overlaps the next chord's attack, so the pad never
  // gaps, at any tempo.
  const attack = Math.min(1.6, dur * 0.3);
  const release = Math.min(2.2, dur * 0.4);
  const hold = Math.max(0, dur - attack - release * 0.4);
  for (const d of chord) {
    const f = noteFreq(degreeToMidi(mood, d, 1));
    const { g, end } = envGain(ctx, padFilter, t0, 0.05, attack, hold, release);
    osc(ctx, "sawtooth", f, g, t0, end, -7);
    osc(ctx, "sawtooth", f, g, t0, end, 7);
  }
  const bass = noteFreq(degreeToMidi(mood, chord[0], 0));
  const { g, end } = envGain(ctx, layers.pad, t0, 0.12, 0.8, Math.max(0, dur - 1.4), 1.6);
  osc(ctx, "sine", bass, g, t0, end);
}

/** A bell: triangle plus a quieter octave sine that dies first. */
function bell(dest, t0, midi, len, vol) {
  const { ctx } = m;
  const f = noteFreq(midi);
  const body = envGain(ctx, dest, t0, vol, 0.012, 0, Math.max(0.35, len));
  osc(ctx, "triangle", f, body.g, t0, body.end);
  const shimmer = envGain(ctx, dest, t0, vol * 0.35, 0.008, 0, Math.max(0.2, len * 0.45));
  osc(ctx, "sine", f * 2, shimmer.g, t0, shimmer.end);
}

/** The heartbeat: a low sine that drops in pitch, like a soft kick. */
function pulseHit(t0) {
  const { ctx, layers, mood } = m;
  const f = Math.max(45, noteFreq(mood.root) * 0.75);
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(f * 1.6, t0);
  o.frequency.exponentialRampToValueAtTime(f, t0 + 0.12);
  const { g, end } = envGain(ctx, layers.pulse, t0, 0.5, 0.006, 0.02, 0.32);
  o.connect(g);
  o.start(t0);
  o.stop(end + 0.05);
}

/** One ostinato note: a short, filtered square on the tonic, for combat drive. */
function ostinato(t0, step) {
  const { ctx, mood, ostFilter } = m;
  const midi = degreeToMidi(mood, step % 4 === 3 ? 1 : 0, 1);
  const { g, end } = envGain(ctx, ostFilter, t0, 0.13, 0.005, 0.04, 0.16);
  osc(ctx, "square", noteFreq(midi), g, t0, end);
}

/** Schedule a phrase on the melody layer, from a degree offset, starting at t0. */
function playPhrase(phrase, t0, baseDegree, vol = 0.14) {
  const sp = stepSeconds(m.mood);
  let t = t0;
  for (const n of phrase) {
    bell(m.layers.melody, t, degreeToMidi(m.mood, baseDegree + n.degree, 2), n.len * sp * 1.4, vol);
    t += n.len * sp;
  }
  return t;
}

// ---------------------------------------------------------------- the score

function buildGraph(ctx, bus) {
  const layers = {};
  for (const name of LAYERS) {
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(bus);
    layers[name] = g;
  }

  const padFilter = ctx.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.Q.value = 0.7;
  padFilter.frequency.value = 600;
  padFilter.connect(layers.pad);

  const ostFilter = ctx.createBiquadFilter();
  ostFilter.type = "lowpass";
  ostFilter.frequency.value = 900;
  ostFilter.connect(layers.tension);

  // A dotted-eighth echo on the bell layers (after their layer gain, so a
  // faded layer's echo fades with it): space without a reverb impulse.
  const echoIn = ctx.createGain();
  echoIn.gain.value = 0.35;
  const delay = ctx.createDelay(2);
  const feedback = ctx.createGain();
  feedback.gain.value = 0.38;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 2400;
  echoIn.connect(delay);
  delay.connect(damp);
  damp.connect(feedback);
  feedback.connect(delay);
  damp.connect(bus);
  layers.arp.connect(echoIn);
  layers.melody.connect(echoIn);

  // The tension drone: a flat second and a tritone over the root, beating
  // slowly. Always running; its layer gain decides whether it's heard.
  const droneGain = ctx.createGain();
  droneGain.gain.value = 0.07;
  const droneFilter = ctx.createBiquadFilter();
  droneFilter.type = "lowpass";
  droneFilter.frequency.value = 520;
  droneGain.connect(droneFilter);
  droneFilter.connect(layers.tension);
  const drones = [ctx.createOscillator(), ctx.createOscillator()];
  drones.forEach((o) => { o.type = "sawtooth"; o.connect(droneGain); o.start(); });
  const trem = ctx.createOscillator();
  trem.frequency.value = 3.2;
  const tremDepth = ctx.createGain();
  tremDepth.gain.value = 0.025;
  trem.connect(tremDepth);
  tremDepth.connect(droneGain.gain);
  trem.start();

  return { layers, padFilter, ostFilter, delay, drones, trem };
}

function applyMood(mood, at) {
  m.mood = mood;
  const t = at ?? m.ctx.currentTime;
  m.delay.delayTime.setTargetAtTime(stepSeconds(mood) * 1.5, t, 0.2); // dotted eighth
  const root = noteFreq(degreeToMidi(mood, 0, 1));
  m.drones[0].frequency.setTargetAtTime(root * 2 ** (1 / 12), t, 1.2);
  m.drones[1].frequency.setTargetAtTime(root * 2 ** (6 / 12), t, 1.2);
  tuneAmbient(noteFreq(mood.root));
}

/** Glide every layer toward the level the moment calls for. */
function updateLevels() {
  const { ctx, state } = m;
  const now = ctx.currentTime;
  const found = m.foundAt != null ? Math.max(0, 1 - (now - m.foundAt) / FOUND_S) : 0;
  const lost = m.lostAt != null && now - m.lostAt < LOST_S ? 1 - (now - m.lostAt) / LOST_S : 0;
  const lv = musicLevels({ ...state, found, lost: lost > 0 ? Math.min(1, lost * 1.6) : 0 }, m.mood);
  m.levels = lv;
  for (const name of LAYERS) {
    const target = Math.max(0.0001, lv[name] * LAYER_GAIN[name]);
    // Danger arrives fast; everything else eases in and out.
    const rising = target > m.layers[name].gain.value;
    const tc = rising && (name === "tension" || name === "pulse") ? 0.35 : 1.4;
    m.layers[name].gain.setTargetAtTime(target, now, tc);
  }
  m.padFilter.frequency.setTargetAtTime(280 + lv.brightness * 2200, now, 1.2);
}

function scheduleStep(t, step) {
  const bar = Math.floor(step / STEPS_PER_BAR);
  const inBar = step % STEPS_PER_BAR;
  const lv = m.levels;

  // Era changes land on a chord change, so the key moves with the harmony.
  if (inBar === 0 && bar % BARS_PER_CHORD === 0 && m.pendingMood) {
    applyMood(m.pendingMood, t);
    m.pendingMood = null;
  }

  const chord = chordAt(m.mood, bar);
  const sp = stepSeconds(m.mood);

  if (inBar === 0 && bar % BARS_PER_CHORD === 0) {
    padChord(t, sp * STEPS_PER_BAR * BARS_PER_CHORD, chord);
  }

  // Density follows the hunt's warmth; a reveal with no hunt on gets a light sparkle.
  if (lv.arp > 0.02 && arpPlays(step, Math.max(m.state.warmth || 0, 0.3))) {
    bell(m.layers.arp, t, degreeToMidi(m.mood, arpDegree(chord, step), 2), sp * 2.2, 0.14);
  }

  if (pulsePlays(step, lv.pulse)) pulseHit(t);

  if (lv.tension > 0.3) ostinato(t, step);

  // The melody: a queued theme or relief takes the next bar line; otherwise
  // an occasional phrase in calm stretches.
  if (inBar === 0 && t >= m.melodyFreeAt) {
    if (m.cue === "found") {
      m.melodyFreeAt = playPhrase(WONDER_THEME, t, 0, 0.17);
      m.cue = null;
    } else if (m.cue === "relief") {
      m.melodyFreeAt = playPhrase(RELIEF_PHRASE, t, 0, 0.15);
      m.cue = null;
    } else if (lv.melody > 0.3) {
      const phrase = phraseForBar(bar);
      if (phrase) m.melodyFreeAt = playPhrase(phrase, t, chord[0], 0.12);
    }
  }
}

function tick() {
  if (!m) return;
  const { ctx } = m;
  updateLevels();
  // A long stall (a throttled background tab, a suspended context resuming)
  // must not try to catch up on every missed note at once.
  if (m.nextTime < ctx.currentTime) m.nextTime = ctx.currentTime + 0.05;
  while (m.nextTime < ctx.currentTime + LOOKAHEAD_S) {
    scheduleStep(m.nextTime, m.step);
    m.nextTime += stepSeconds(m.mood);
    m.step += 1;
  }
}

// ---------------------------------------------------------------- public

/**
 * Start the score for a universe in `phase`. If the audio context is still
 * locked, notes queue against a frozen clock and play from the first gesture.
 */
export const startMusic = safe((phase) => {
  if (m) {
    setMusicState({ phase });
    return;
  }
  const graph = audioGraph();
  if (!graph) return;
  const { ctx, musicBus } = graph;
  m = {
    ctx,
    ...buildGraph(ctx, musicBus),
    mood: moodFor(phase),
    pendingMood: null,
    state: { warmth: 0, danger: 0, tear: 0 },
    levels: musicLevels({}, moodFor(phase)),
    step: 0,
    nextTime: ctx.currentTime + 0.1,
    melodyFreeAt: 0,
    cue: null,
    foundAt: null,
    lostAt: null,
    timer: null,
  };
  applyMood(m.mood);
  m.timer = setInterval(safe(tick), TICK_MS);
  tick();
});

/**
 * What the player is doing right now: { phase, warmth, danger, tear } (any
 * subset; levels 0..1). Cheap - the scene calls it a few times a second.
 */
export const setMusicState = safe((patch = {}) => {
  if (!m) return;
  const { phase, ...levels } = patch;
  Object.assign(m.state, levels);
  if (phase !== undefined) {
    const next = moodFor(phase);
    if (next.era !== m.mood.era && next.era !== m.pendingMood?.era) m.pendingMood = next;
  }
});

/**
 * A musical moment:
 *   "found"   a Wonder or echo revealed - the score brightens and the Wonder theme plays
 *   "relief"  a surge contained or a siege broken - a resolving rise
 *   "loss"    the ship is gone - the score drops out and breathes back in
 */
export const musicCue = safe((name) => {
  if (!m) return;
  const now = m.ctx.currentTime;
  if (name === "found") {
    m.foundAt = now;
    m.cue = "found";
    m.melodyFreeAt = 0; // the theme outranks a calm phrase already playing
  } else if (name === "relief") {
    if (m.cue !== "found") m.cue = "relief";
  } else if (name === "loss") {
    m.lostAt = now;
    m.cue = null;
  }
});

/** Fade the score out and release everything. */
export const stopMusic = safe(() => {
  if (!m) return;
  const s = m;
  m = null;
  clearInterval(s.timer);
  const now = s.ctx.currentTime;
  for (const g of Object.values(s.layers)) {
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0.0001, now, 0.4);
  }
  setTimeout(() => {
    try {
      s.drones.forEach((o) => o.stop());
      s.trem.stop();
      Object.values(s.layers).forEach((g) => g.disconnect());
    } catch {
      // already stopped
    }
  }, 2500);
});
