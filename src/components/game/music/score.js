// src/components/game/music/score.js
//
// The adaptive soundtrack's rules, kept pure so they can be tested without a
// browser: what each cosmic era sounds like, which notes a bar plays, and how
// loud each layer of the score should be for what the player is doing right
// now. music.js turns these into Web Audio voices.
//
// The score is five layers over one harmony:
//   pad      the era's chords, always there - the universe itself
//   arp      a bell arpeggio that thickens as a Deep Sweep reading warms up
//   pulse    a low heartbeat: a lock is close, or something is shooting at you
//   tension  a dissonant drone and an ostinato for combat and tearing space
//   melody   the Wonder theme, and short phrases in calm stretches
// Nothing here knows about Phaser; the scene hands in plain numbers.

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

/** Equal-tempered frequency of a MIDI note (69 = A4 = 440 Hz). */
export const noteFreq = (midi) => 440 * 2 ** ((midi - 69) / 12);

export const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
};

// One mood per cosmic era (the same phase keys as world/cosmicProfile.js).
// The arc runs dark and slow -> bright and open at the stellar peak -> dimming
// and slowing toward the degenerate end. `progression` is scale degrees
// (0 = tonic), one chord per two bars. `brightness` opens the pad's filter.
export const ERA_MOODS = {
  dark_ages:        { root: 38, mode: "phrygian",   bpm: 54, progression: [0, 1, 0, 6], brightness: 0.18 },
  reionization:     { root: 40, mode: "dorian",     bpm: 60, progression: [0, 3, 6, 0], brightness: 0.32 },
  galaxy_formation: { root: 41, mode: "lydian",     bpm: 66, progression: [0, 1, 4, 0], brightness: 0.5 },
  stellar_peak:     { root: 43, mode: "ionian",     bpm: 72, progression: [0, 5, 3, 4], brightness: 0.7 },
  gradual_decline:  { root: 41, mode: "mixolydian", bpm: 66, progression: [0, 6, 3, 0], brightness: 0.55 },
  twilight_era:     { root: 40, mode: "aeolian",    bpm: 58, progression: [0, 5, 2, 6], brightness: 0.36 },
  degenerate_era:   { root: 36, mode: "phrygian",   bpm: 50, progression: [0, 1, 0, 6], brightness: 0.16 },
};

const DEFAULT_ERA = "stellar_peak";

// The main menu: slow, open and low - the universe kept at a distance. Not an
// era, so it isn't in ERA_MOODS (which is walked as the cosmic arc).
const MENU_MOOD = { root: 38, mode: "lydian", bpm: 48, progression: [0, 4, 1, 0], brightness: 0.28 };

/** The era's mood, with its key. Unknown or missing phases get the stellar peak. */
export function moodFor(phase) {
  if (phase === "menu") return { era: "menu", ...MENU_MOOD };
  const key = ERA_MOODS[phase] ? phase : DEFAULT_ERA;
  return { era: key, ...ERA_MOODS[key] };
}

export const STEPS_PER_BAR = 8; // eighth notes, 4/4
export const BARS_PER_CHORD = 2;

/** Seconds per eighth-note step at the mood's tempo. */
export const stepSeconds = (mood) => 60 / mood.bpm / 2;

/** MIDI note of a scale degree (any integer; 7 = the tonic an octave up). */
export function degreeToMidi(mood, degree, octave = 0) {
  const scale = MODES[mood.mode] ?? MODES.ionian;
  const oct = Math.floor(degree / 7);
  const idx = ((degree % 7) + 7) % 7;
  return mood.root + 12 * (oct + octave) + scale[idx];
}

/** The chord under a bar: a triad of scale degrees stacked on the progression. */
export function chordAt(mood, bar) {
  const prog = mood.progression;
  const d = prog[Math.floor(Math.max(0, bar) / BARS_PER_CHORD) % prog.length];
  return [d, d + 2, d + 4];
}

// ------------------------------------------------------------ game -> levels

const BAND_WARMTH = { faint: 0.3, clear: 0.5, strong: 0.75, locked: 1 };

/**
 * How hot the hunt is, 0..1, from SignalSystem.getSignal(): nothing in range
 * is silence, a passive SIGNAL DETECTED is a hint of the arp, and a reading
 * warms with its distance band (and a little with its trend).
 */
export function huntWarmth(signal) {
  if (!signal) return 0;
  const r = signal.reading;
  if (r) {
    const base = BAND_WARMTH[r.band] ?? 0.3;
    const lean = r.trend === "warmer" ? 0.08 : r.trend === "colder" ? -0.08 : 0;
    return clamp01(base + lean);
  }
  return signal.detected ? 0.18 : 0;
}

/** Combat intensity from how many hostiles are on the player right now. */
export function dangerLevel(threats) {
  const n = Math.max(0, Math.floor(threats || 0));
  if (n === 0) return 0;
  if (n === 1) return 0.65;
  if (n === 2) return 0.85;
  return 1;
}

/**
 * How badly space is tearing: an anomaly surge, a timed situation running
 * down its clock, or the universe's stability in the critical band.
 */
export function tearLevel({ surge = null, situation = null, crisis = false } = {}) {
  let t = 0;
  if (surge?.active) t = Math.max(t, surge.escalated ? 1 : 0.75);
  if (situation && !situation.expired && (situation.kind === "cascade" || situation.kind === "distress")) {
    // The last stretch of a deadline is the tensest.
    t = Math.max(t, 0.45 + 0.45 * (1 - clamp01(situation.fraction)));
  }
  if (crisis) t = Math.max(t, 0.5);
  return clamp01(t);
}

/**
 * Target level (0..1) for every layer, plus the pad's brightness, from the
 * moment's four signals. `found` is 1 right after a Wonder or echo reveal and
 * decays to 0; `lost` is 1 just after the ship is destroyed. During a
 * `minigame` the whole score steps back by MINIGAME_DUCK.
 */
// Measured in a real browser (scratchpad balance/mix.mjs): the full score
// peaks at -12.5 dBFS, over the minigame's own feedback (about -15), so it
// would bury the sounds that tell you how you're doing. 0.35 is about -9 dB.
export const MINIGAME_DUCK = 0.35;
// While the Curator speaks the score steps back about 4.4 dB, so the voice
// sits on top without the music vanishing under it.
export const VOICE_DUCK = 0.6;

export function musicLevels({ warmth = 0, danger = 0, tear = 0, found = 0, lost = 0, minigame = false, voice = false } = {}, mood = moodFor()) {
  warmth = clamp01(warmth); danger = clamp01(danger); tear = clamp01(tear);
  found = clamp01(found); lost = clamp01(lost);
  const strife = Math.max(danger, tear);
  // A lost ship drops the score out, then it breathes back in.
  const live = (1 - lost) * (minigame ? MINIGAME_DUCK : 1) * (voice ? VOICE_DUCK : 1);

  return {
    pad: live * clamp01(0.6 + 0.3 * found - 0.2 * danger),
    // Combat crowds out the hunt; a reveal lets it sparkle for a moment.
    arp: live * clamp01(Math.max(warmth * (1 - 0.7 * danger), 0.55 * found)),
    pulse: live * clamp01(Math.max((warmth - 0.55) / 0.45 * 0.7, danger * 0.9, tear * 0.5)),
    tension: live * clamp01(Math.max(danger, tear * 0.85) * (1 - 0.6 * found)),
    melody: live * clamp01(Math.max(0.55 * (1 - strife), found)),
    brightness: clamp01(mood.brightness + 0.3 * found + 0.15 * warmth - 0.1 * tear),
  };
}

// ---------------------------------------------------------------- patterns

// The order in which a bar's eighth steps join the arpeggio as the hunt
// warms: downbeats first, then the off-beats.
const ARP_PRIORITY = [0, 4, 2, 6, 1, 5, 3, 7];

/** Does the arp play on this step at this warmth? Sparse when cold, every step when locked. */
export function arpPlays(step, warmth) {
  const count = Math.round((0.25 + 0.75 * clamp01(warmth)) * STEPS_PER_BAR);
  return ARP_PRIORITY.indexOf(((step % STEPS_PER_BAR) + STEPS_PER_BAR) % STEPS_PER_BAR) < count;
}

/** The arp's note on a step: chord tones climbing over an octave and back. */
export function arpDegree(chord, step) {
  const shape = [chord[0], chord[1], chord[2], chord[0] + 7, chord[2], chord[1]];
  return shape[((step % shape.length) + shape.length) % shape.length];
}

/** Pulse hits: half notes when barely there, quarter notes under real threat. */
export function pulsePlays(step, level) {
  if (level <= 0.05) return false;
  const s = ((step % STEPS_PER_BAR) + STEPS_PER_BAR) % STEPS_PER_BAR;
  return level > 0.6 ? s % 2 === 0 : s % 4 === 0;
}

// The Wonder theme: six notes over two bars, in scale degrees from the tonic,
// so it sounds in whatever key the era is in. `len` is in eighth steps.
export const WONDER_THEME = [
  { degree: 4, len: 2 },
  { degree: 7, len: 2 },
  { degree: 6, len: 1 },
  { degree: 4, len: 1 },
  { degree: 2, len: 2 },
  { degree: 4, len: 8 },
];

// A short calm-stretch phrase over the current chord (relative to its root),
// chosen by bar so a given bar always sings the same thing.
const PHRASES = [
  [{ degree: 4, len: 2 }, { degree: 2, len: 2 }, { degree: 0, len: 4 }],
  [{ degree: 2, len: 3 }, { degree: 4, len: 1 }, { degree: 7, len: 4 }],
  [{ degree: 7, len: 2 }, { degree: 6, len: 2 }, { degree: 4, len: 4 }],
  [{ degree: 0, len: 2 }, { degree: 2, len: 1 }, { degree: 4, len: 1 }, { degree: 2, len: 4 }],
];

/**
 * The phrase (if any) that starts on this bar during calm play. Only on chord
 * changes, and only every other one, so the melody stays an occasional voice
 * rather than a tune that never stops.
 */
export function phraseForBar(bar) {
  if (bar < 0 || bar % (BARS_PER_CHORD * 2) !== 0) return null;
  // Deterministic scramble so consecutive phrases don't just cycle in order.
  const i = Math.abs((bar * 2654435761) >>> 0) % PHRASES.length;
  return PHRASES[i];
}

/** A resolving three-note rise on the tonic triad: relief after a fight or a surge. */
export const RELIEF_PHRASE = [
  { degree: 0, len: 1 },
  { degree: 2, len: 1 },
  { degree: 4, len: 1 },
  { degree: 7, len: 5 },
];
