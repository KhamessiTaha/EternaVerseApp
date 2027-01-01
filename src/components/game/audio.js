// src/components/game/audio.js
//
// Procedural Web Audio engine - no audio assets; every sound is synthesized.
// Module singleton in the same style as settings.js: Phaser systems and
// React components import the same instance.
//
// Signal graph: voices -> sfxBus / ambientBus / musicBus / voiceBus -> master ->
// destination. Bus gains track the settings store live. The adaptive score
// (music.js) is its own module; it borrows the context and musicBus here. Browsers keep an AudioContext
// suspended until a user gesture, so everything is created lazily and a
// one-time pointer/key listener resumes it; sounds requested before that
// are simply dropped (never queued).
import { getSettings, onSettingsChange } from "./settings.js";

let ctx = null;
let master = null;
let sfxBus = null;
let ambientBus = null;
let musicBus = null;
let voiceBus = null; // the Curator: his voice (curator/voice.js), blips and noises
let noiseBuffer = null;
let engine = null;   // looping ship-thrust hum, driven by updateEngine()
let ambient = null;  // deep-space drone
let unlockBound = false;

function applyVolumes() {
  if (!ctx) return;
  const s = getSettings();
  master.gain.value = s.masterVolume ?? 0.8;
  sfxBus.gain.value = s.sfxVolume ?? 1;
  ambientBus.gain.value = s.ambientVolume ?? 0.5;
  musicBus.gain.value = s.musicVolume ?? 0.6;
  voiceBus.gain.value = s.curatorVoiceVolume ?? 0.9;
}

function build() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;

  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  sfxBus = ctx.createGain();
  sfxBus.connect(master);
  ambientBus = ctx.createGain();
  ambientBus.connect(master);
  musicBus = ctx.createGain();
  musicBus.connect(master);
  voiceBus = ctx.createGain();
  voiceBus.connect(master);

  // 1s of shared white noise - looped for the engine hum, one-shot for impacts
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  applyVolumes();
  onSettingsChange(applyVolumes);
  return true;
}

function ensureUnlockListeners() {
  if (unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    if (!build()) return;
    ctx.resume();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

function ready() {
  ensureUnlockListeners();
  if (!build()) return false;
  if (ctx.state === "suspended") ctx.resume();
  return ctx.state === "running";
}

/**
 * The context, the music bus (for the adaptive score, music.js) and the voice
 * bus (for the Curator, curator/voice.js), or null where Web Audio is missing.
 * The context may still be suspended until the first gesture; anything
 * scheduled on it simply waits.
 */
export function audioGraph() {
  ensureUnlockListeners();
  if (!build()) return null;
  return { ctx, musicBus, voiceBus };
}

// ---------------------------------------------------------------- synthesis

function tone({ freq = 440, end = null, type = "sine", dur = 0.12, vol = 0.2, at = 0, attack = 0.005, bus = sfxBus }) {
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(1, end), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(bus);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function burst({ dur = 0.2, vol = 0.25, filter = 800, at = 0, bus = sfxBus }) {
  const t0 = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = filter;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(bus);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

function notes(freqs, { spacing = 0.09, dur = 0.14, type = "triangle", vol = 0.18 } = {}) {
  freqs.forEach((f, i) => tone({ freq: f, dur, type, vol, at: i * spacing }));
}

// Discovery jingles grow with rarity - a common find is a two-note blip,
// an exceptional one is a proper five-note fanfare.
const DISCOVERY_ARPEGGIOS = {
  common: [523.25, 783.99],
  uncommon: [523.25, 659.25, 880],
  rare: [587.33, 739.99, 987.77, 1174.66],
  exceptional: [523.25, 659.25, 783.99, 1046.5, 1318.51],
  legendary: [392, 523.25, 659.25, 783.99, 1046.5, 1318.51],
};

// Deep Sweep (The Hunt): a sonar ping with a faint echo. Warmer/colder ride
// on top as a rising or falling pair, so the trend is audible without looking.
const ping = () => {
  tone({ freq: 1180, end: 760, dur: 0.45, vol: 0.13 });
  tone({ freq: 1180, end: 760, dur: 0.4, vol: 0.045, at: 0.3 });
};

const SFX = {
  uiOpen: () => tone({ freq: 520, end: 760, dur: 0.09, vol: 0.12 }),
  uiClose: () => tone({ freq: 760, end: 520, dur: 0.09, vol: 0.1 }),
  uiClick: () => tone({ freq: 900, type: "square", dur: 0.03, vol: 0.07 }),
  uiDenied: () => tone({ freq: 220, end: 150, type: "square", dur: 0.16, vol: 0.12 }),
  alert: () => tone({ freq: 620, end: 500, dur: 0.13, vol: 0.13 }),
  scanStart: () => tone({ freq: 600, end: 1250, dur: 0.28, vol: 0.1 }),
  scanCancel: () => tone({ freq: 900, end: 380, dur: 0.14, vol: 0.1 }),
  scanComplete: () => notes([880, 1318.51], { spacing: 0.09, vol: 0.14 }),
  discovery: (rarity) => notes(DISCOVERY_ARPEGGIOS[rarity] ?? DISCOVERY_ARPEGGIOS.common, { spacing: 0.11, vol: 0.16 }),
  minigameHit: () => tone({ freq: 660 + Math.random() * 90, type: "triangle", dur: 0.07, vol: 0.16 }),
  minigameMiss: () => tone({ freq: 170, end: 90, type: "sawtooth", dur: 0.2, vol: 0.16 }),
  minigameWin: () => notes([523.25, 659.25, 783.99, 1046.5], { spacing: 0.1, vol: 0.18 }),
  minigameLose: () => notes([392, 311.13, 233.08], { spacing: 0.13, type: "sawtooth", vol: 0.12 }),
  // The anomaly games' own sounds (minigames/, mapped by hostMath.sfxKey).
  mgTick: () => { tone({ freq: 2100, type: "square", dur: 0.035, vol: 0.07 }); tone({ freq: 700, dur: 0.06, vol: 0.12 }); },
  mgHit: () => { tone({ freq: 880, dur: 0.14, vol: 0.15 }); tone({ freq: 1320, dur: 0.2, vol: 0.07, at: 0.03 }); },
  mgHit2: () => tone({ freq: 740, dur: 0.12, vol: 0.12 }),
  mgThud: () => tone({ freq: 90, end: 45, dur: 0.3, vol: 0.24 }),
  mgGlitch: () => { tone({ freq: 300, end: 1200, type: "square", dur: 0.25, vol: 0.07 }); tone({ freq: 1200, end: 240, type: "triangle", dur: 0.2, vol: 0.06, at: 0.05 }); },
  mgSnap: () => { tone({ freq: 1568, type: "triangle", dur: 0.09, vol: 0.1 }); tone({ freq: 2093, dur: 0.14, vol: 0.07, at: 0.04 }); },
  mgQuench: () => tone({ freq: 520, end: 980, type: "triangle", dur: 0.1, vol: 0.1 }),
  mgSpore: () => tone({ freq: 240, end: 620, dur: 0.5, vol: 0.09 }),
  mgBurn: () => { tone({ freq: 70 + Math.random() * 20, type: "sawtooth", dur: 0.16, vol: 0.04 }); tone({ freq: 140, type: "triangle", dur: 0.08, vol: 0.03 }); },
  mgLock: () => { tone({ freq: 660, dur: 0.18, vol: 0.1 }); tone({ freq: 990, dur: 0.3, vol: 0.07, at: 0.08 }); },
  mgMilestone: () => notes([784, 988, 1175], { spacing: 0.05, dur: 0.22, type: "sine", vol: 0.09 }),
  // A dispersed burst sweeps from high to low; the smear sets its length.
  mgChirp: (dur = 0.2) => tone({ freq: 2400, end: 300, dur, vol: 0.1 }),
  mgBuzz: () => tone({ freq: 120, type: "square", dur: 0.25, vol: 0.045 }),
  mgReady: () => tone({ freq: 440, type: "triangle", dur: 0.12, vol: 0.07 }),
  mgGo: () => { tone({ freq: 880, type: "triangle", dur: 0.16, vol: 0.09 }); tone({ freq: 1320, dur: 0.22, vol: 0.06, at: 0.05 }); },
  explosion: () => {
    burst({ dur: 0.5, vol: 0.28, filter: 420 });
    tone({ freq: 60, end: 34, dur: 0.5, vol: 0.3 });
  },
  // Layered blasts for graphics/ExplosionFx.js. size 1 is a crack, 2 a ship
  // going up, 3 a star. `level` (0-1) is the distance falloff from
  // explosionRecipes.heard(), so far blasts are a low murmur.
  boom: (size = 2, level = 1) => {
    const v = Math.max(0.02, Math.min(1, level));
    if (size <= 1) {
      burst({ dur: 0.35, vol: 0.22 * v, filter: 900 });
      tone({ freq: 90, end: 45, dur: 0.25, vol: 0.18 * v });
      return;
    }
    const big = size >= 3;
    // The thump, felt more than heard.
    tone({ freq: big ? 48 : 70, end: big ? 22 : 30, dur: big ? 2.2 : 0.7, vol: (big ? 0.4 : 0.34) * v, attack: 0.01 });
    // The rumble that rolls on after it.
    burst({ dur: big ? 3 : 1.2, vol: (big ? 0.26 : 0.22) * v, filter: big ? 220 : 300 });
    burst({ dur: big ? 0.8 : 0.4, vol: 0.18 * v, filter: 700 });
    // Crackle: debris and burning fragments.
    const pops = big ? 10 : 5;
    for (let i = 0; i < pops; i++) {
      burst({ dur: 0.03 + Math.random() * 0.04, vol: (0.04 + Math.random() * 0.05) * v, filter: 2600 + Math.random() * 2000, at: 0.05 + Math.random() * (big ? 1.5 : 0.5) });
    }
    // A star's shock front arrives a beat later as a second, deeper roll.
    if (big) burst({ dur: 2.4, vol: 0.16 * v, filter: 160, at: 0.6 });
  },
  install: () => {
    tone({ freq: 440, type: "square", dur: 0.07, vol: 0.14 });
    tone({ freq: 659.25, dur: 0.16, vol: 0.16, at: 0.09 });
  },
  boostDepleted: () => tone({ freq: 240, end: 130, type: "square", dur: 0.22, vol: 0.12 }),
  salvage: () => {
    tone({ freq: 1050 + Math.random() * 150, type: "triangle", dur: 0.05, vol: 0.09 });
    tone({ freq: 1568, type: "triangle", dur: 0.07, vol: 0.07, at: 0.05 });
  },
  ability: () => {
    tone({ freq: 330, end: 660, type: "sawtooth", dur: 0.16, vol: 0.12 });
    tone({ freq: 660, end: 990, dur: 0.14, vol: 0.12, at: 0.1 });
  },
  // Survey streak: a rising chain tick whose pitch climbs with the combo, so a
  // hot streak literally sounds like it's escalating. Milestones get a chord.
  surveyTick: ({ streak = 1 } = {}) => {
    const f = 470 + Math.min(streak, 18) * 52;
    tone({ freq: f, end: f * 1.18, type: "triangle", dur: 0.09, vol: 0.13 });
  },
  surveyMilestone: () => notes([523.25, 659.25, 783.99], { spacing: 0.06, dur: 0.15, type: "triangle", vol: 0.17 }),
  sweep: () => ping(),
  sweepWarmer: () => {
    ping();
    tone({ freq: 659.25, dur: 0.14, type: "triangle", vol: 0.12, at: 0.18 });
    tone({ freq: 987.77, dur: 0.2, type: "triangle", vol: 0.13, at: 0.3 });
  },
  sweepColder: () => {
    ping();
    tone({ freq: 493.88, dur: 0.14, type: "triangle", vol: 0.11, at: 0.18 });
    tone({ freq: 329.63, dur: 0.22, type: "triangle", vol: 0.11, at: 0.3 });
  },
  // The ping goes out and nothing comes back: no echo, a shorter fall.
  sweepQuiet: () => tone({ freq: 900, end: 560, dur: 0.5, vol: 0.07 }),
  signalDetected: () => {
    tone({ freq: 1320, dur: 0.05, vol: 0.06 });
    tone({ freq: 1320, dur: 0.05, vol: 0.06, at: 0.12 });
  },
  signalLock: () => notes([783.99, 1046.5, 1567.98], { spacing: 0.07, dur: 0.18, type: "triangle", vol: 0.14 }),
  // A Wonder found: the longest fanfare in the game, over a low swell.
  wonder: () => {
    tone({ freq: 196, dur: 1.8, vol: 0.12, attack: 0.25 });
    notes([392, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98], { spacing: 0.12, dur: 0.55, type: "triangle", vol: 0.16 });
  },
  surveyBreak: () => tone({ freq: 300, end: 150, type: "sine", dur: 0.28, vol: 0.1 }),
  // Gravity slingshot: a rising whoosh as the assist flings you out.
  slingshot: () => {
    tone({ freq: 240, end: 720, type: "sine", dur: 0.26, vol: 0.16 });
    tone({ freq: 480, end: 1120, type: "triangle", dur: 0.2, vol: 0.09, at: 0.04 });
  },
  // Anomaly surge: a descending klaxon warns of the rift cluster.
  surgeAlarm: () => {
    tone({ freq: 440, end: 220, type: "sawtooth", dur: 0.5, vol: 0.14 });
    tone({ freq: 330, end: 165, type: "square", dur: 0.5, vol: 0.08, at: 0.12 });
  },
  // Surge contained: a resolving rise of relief.
  surgeContained: () => notes([392, 523.25, 659.25, 783.99], { spacing: 0.08, dur: 0.2, type: "triangle", vol: 0.17 }),
  // The Curator's "voice": a tiny blip per revealed character, pitched + timbred
  // by the emotion (freq/type passed in from curator/moods.js). Kept
  // very short and quiet so a rapid stream reads as speech, not buzz. `i` varies
  // pitch slightly char-to-char for an organic cadence.
  curatorBlip: ({ freq = 430, type = "triangle", i = 0 } = {}) => {
    tone({ freq: freq + (i % 3) * 22 - 22, type, dur: 0.035, vol: 0.04, attack: 0.002, bus: voiceBus });
  },
  // The Eye's little noises: a chirp when startled or poked (rising, or
  // falling), a four-note laugh, and the breath of an eye-roll. They are his
  // too, so they follow the Curator's volume.
  curatorChirp: ({ up = true } = {}) => tone({ freq: up ? 420 : 760, end: up ? 820 : 380, type: "triangle", dur: 0.14, vol: 0.05, bus: voiceBus }),
  curatorLaugh: () => [620, 580, 540, 500].forEach((freq, i) => tone({ freq, type: "triangle", dur: 0.08, vol: 0.035, at: i * 0.1, bus: voiceBus })),
  curatorBreath: () => burst({ dur: 0.9, vol: 0.05, filter: 700, bus: voiceBus }),
  // The death of a universe (ui/UniverseEndCinematic). One voice per way of
  // dying, each roughly as long as the cinematic it scores - so the sound is
  // the scene rather than a sting laid over it. These are the longest cues in
  // the game and deliberately quiet: they sit under the Curator, not over him.
  universeEnd: (kind) => {
    switch (kind) {
      case "unravel": // coherence failing: two detuned voices sliding apart
        tone({ freq: 138, end: 47, type: "sawtooth", dur: 7.2, vol: 0.1, attack: 0.8 });
        tone({ freq: 141, end: 61, type: "sawtooth", dur: 7.2, vol: 0.08, attack: 1.2 });
        burst({ dur: 3.0, vol: 0.05, filter: 300, at: 3.6 });
        break;
      case "cool": // everything settling to one flat, endless note
        tone({ freq: 84, end: 41, type: "sine", dur: 8.4, vol: 0.13, attack: 2.0 });
        tone({ freq: 126, end: 62, type: "sine", dur: 6.0, vol: 0.05, attack: 2.4 });
        break;
      case "snuff": // lights going out, one at a time, slowing down
        [0, 1.1, 2.0, 2.9, 3.9, 4.6, 5.4, 6.3].forEach((at, i) =>
          tone({ freq: 700 - i * 66, type: "triangle", dur: 0.4, vol: 0.09, at })
        );
        tone({ freq: 70, end: 44, type: "sine", dur: 8.0, vol: 0.09, attack: 1.5 });
        break;
      case "rip": // accelerating tear, pitch and noise climbing together
        tone({ freq: 90, end: 1400, type: "sawtooth", dur: 5.6, vol: 0.12, attack: 2.6 });
        burst({ dur: 2.4, vol: 0.18, filter: 5200, at: 3.4 });
        break;
      case "crunch": // falling inward, then the impact
        tone({ freq: 320, end: 46, type: "sine", dur: 5.8, vol: 0.13, attack: 0.6 });
        burst({ dur: 1.1, vol: 0.3, filter: 900, at: 5.7 });
        tone({ freq: 58, end: 30, dur: 1.4, vol: 0.26, at: 5.7 });
        break;
      case "diffuse": // structure smearing into an even, featureless wash
      default:
        burst({ dur: 7.6, vol: 0.11, filter: 1100 });
        tone({ freq: 61, type: "sine", dur: 7.6, vol: 0.07, attack: 3.0 });
        break;
    }
  },
};

/** Fire a named one-shot effect. Safe to call unconditionally. */
export function playSfx(name, ...args) {
  if (!ready()) return;
  try {
    SFX[name]?.(...args);
  } catch {
    // Never let audio break gameplay
  }
}

// ------------------------------------------------------------------- engine

/**
 * Velocity-reactive ship hum: looped noise through a lowpass filter whose
 * cutoff and level track throttle (0-1). Call every frame; smoothing is
 * handled here via setTargetAtTime.
 */
export function updateEngine(throttle, boosting) {
  if (!ready()) return;

  if (!engine) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 140;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(filter);
    filter.connect(g);
    g.connect(sfxBus);
    src.start();
    engine = { src, filter, g };
  }

  const t = ctx.currentTime;
  const level = Math.min(1, Math.max(0, throttle));
  engine.g.gain.setTargetAtTime(level * (boosting ? 0.09 : 0.05), t, 0.12);
  engine.filter.frequency.setTargetAtTime(140 + level * (boosting ? 900 : 420), t, 0.15);
}

export function stopEngine() {
  if (!engine) return;
  try {
    engine.src.stop();
  } catch {
    // already stopped
  }
  engine = null;
}

// ------------------------------------------------------------------ ambient

/**
 * Deep-space drone: two low sines a detuned fifth apart with a very slow
 * swell. Started when gameplay begins; if the context is still locked it
 * fades in on the first user gesture.
 */
export function startAmbient() {
  ensureUnlockListeners();
  if (!build() || ambient) return;

  const g = ctx.createGain();
  g.gain.value = 0.05;
  g.connect(ambientBus);

  const o1 = ctx.createOscillator();
  o1.type = "sine";
  o1.frequency.value = 52;
  const o2 = ctx.createOscillator();
  o2.type = "sine";
  o2.frequency.value = 78.3;
  o2.detune.value = 6;
  const g2 = ctx.createGain();
  g2.gain.value = 0.5;

  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.05;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.02;
  lfo.connect(lfoGain);
  lfoGain.connect(g.gain);

  o1.connect(g);
  o2.connect(g2);
  g2.connect(g);
  o1.start();
  o2.start();
  lfo.start();

  ambient = { o1, o2, lfo, g };
}

/**
 * Retune the drone to the score's key (a root and its fifth), gliding over a
 * few seconds so an era change is heard as a shift, not a jump. Without this
 * the drone's fixed pitch sat a dissonant step away from most eras' keys.
 */
export function tuneAmbient(rootFreq) {
  if (!ambient || !ctx || !(rootFreq > 0)) return;
  const t = ctx.currentTime;
  ambient.o1.frequency.setTargetAtTime(rootFreq, t, 1.5);
  ambient.o2.frequency.setTargetAtTime(rootFreq * 1.5, t, 1.5);
}

export function stopAmbient() {
  if (!ambient) return;
  const a = ambient;
  ambient = null;
  a.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
  setTimeout(() => {
    try {
      a.o1.stop();
      a.o2.stop();
      a.lfo.stop();
    } catch {
      // already stopped
    }
  }, 1200);
}
