// src/components/game/curator/eyeMotion.js
//
// How the Curator's Eye moves, ported from the approved prototype
// (2026-12-31-curator-eye-prototype.html, lines 335-468): every shape value
// springs toward the current feeling (slightly underdamped, so it feels alive),
// the gaze jumps in saccades, it blinks (sometimes twice), dozes when sleepy,
// startles tall and settles, rolls its eye, spins dizzy, and lights its iris
// toward how far your people have climbed. Pure state stepping: the renderer
// (eyeRender.js) draws whatever this leaves in `state`.
import { MOODS, SHAPE_KEYS, IDLE_PRESENCE } from "./moods.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const SPRING_K = 90, SPRING_D = 12;   // feelings
const GAZE_K = 160, GAZE_D = 22;      // saccades
const SQUASH_K = 160, SQUASH_D = 9;   // startle stretch
const FADE_RATE = 6;                  // reduced motion: cross-fade, no springs

export function createEyeState(mood = "dry") {
  const m = MOODS[mood] ? mood : "dry";
  const v = {}, vel = {};
  SHAPE_KEYS.forEach((k) => { v[k] = MOODS[m][k]; vel[k] = 0; });
  return {
    m, v, vel, tint: hexRGB(MOODS[m].tint),
    presence: IDLE_PRESENCE, presenceT: IDLE_PRESENCE,
    // form: how defined its brows and halo are (.5 idle, 1 while it speaks).
    form: 0.5, formT: 0.5,
    tears: [], tearT: 0,
    gaze: { x: 0, y: 0, vx: 0, vy: 0 }, gx: 0, gy: -0.6, calm: false,
    blink: 0, blinkIn: 2.5, blinkPh: -1, doubleBlink: false,
    talk: 0, talkT: 0, jolt: 0, squeeze: 0, nod: 0, doze: 0,
    stretch: 0, stretchV: 0, spinA: 0,
    jitter: { x: 0, y: 0, next: 0 },
    roll: -1, dizzy: -1, sweep: -1,
    seg: [0, 0, 0, 0], segFlash: [0, 0, 0, 0],
    tearsUntil: 0, t: 0,
    wander: { kind: "ship", until: 0, x: 0, y: 0 },
  };
}

function startBlink(s, rand) {
  if (s.blinkPh < 0) { s.blinkPh = 0; s.doubleBlink = rand() < 0.18; }
}

/** Change how it feels. A real change usually comes with a blink and a nod. */
export function setEyeMood(s, mood, { quiet = false, rand = Math.random } = {}) {
  if (!MOODS[mood] || mood === s.m) return;
  s.m = mood;
  if (!quiet && rand() < 0.6) startBlink(s, rand);
  s.nod = 1;
}

/**
 * A physical act. Returns the sound it makes (an audio.js sfx name) or null;
 * the caller plays it. Reduced motion skips the big motions.
 */
export function applyAct(s, act, { reduced = false } = {}) {
  switch (act) {
    case "roll": if (!reduced) s.roll = 0; return "curatorBreath";
    case "startle": if (!reduced) s.stretchV += 4.2; return "curatorChirp";
    case "laugh": return "curatorLaugh";
    case "flinch": s.jolt = reduced ? 0 : 1; s.squeeze = 1; return null;
    case "dizzy": if (!reduced) s.dizzy = 0; return null;
    case "sweep": s.sweep = 0; return null;
    case "tears": s.tearsUntil = s.t + 6; return null;
    case "squeeze": s.squeeze = 1.2; return null;
    default: return null;
  }
}

/**
 * Where it idly looks: your people (only if they're on screen), the ship, the
 * pointer (if it moved lately) or a random point. Coordinates are whatever
 * space the marks are in (viewport px).
 */
export function pickWanderTarget(s, marks, pointer, view, rand = Math.random) {
  const w = s.wander;
  if (s.t >= w.until) {
    const r = rand(), hasPeople = !!marks?.people?.on;
    w.kind = hasPeople && r < 0.3 ? "people" : r < 0.6 ? "ship" : r < 0.82 ? "mouse" : "point";
    if (w.kind === "point") { w.x = (0.1 + rand() * 0.7) * view.w; w.y = (0.1 + rand() * 0.6) * view.h; }
    w.until = s.t + 1.5 + rand() * 3;
  }
  if (w.kind === "people" && marks?.people?.on) return { x: marks.people.x, y: marks.people.y };
  if (w.kind === "mouse" && pointer && pointer.movedAgo < 6) return { x: pointer.x, y: pointer.y };
  if (w.kind === "point") return { x: w.x, y: w.y };
  if (marks?.ship?.on) return { x: marks.ship.x, y: marks.ship.y };
  return { x: view.w / 2, y: view.h / 2 };
}

/**
 * Advance the Eye by dt seconds.
 * inputs: { anchor:{x,y}, view:{w,h}, gazeTarget:{x,y}, calm, iris:[4], reduced, rand? }
 */
export function stepEye(s, dt, inputs) {
  const rand = inputs.rand || Math.random;
  const reduced = !!inputs.reduced;
  const Mo = MOODS[s.m];

  for (const k of SHAPE_KEYS) {
    if (reduced) {
      s.v[k] += (Mo[k] - s.v[k]) * (1 - Math.exp(-dt * FADE_RATE));
      s.vel[k] = 0;
    } else {
      const acc = SPRING_K * (Mo[k] - s.v[k]) - SPRING_D * s.vel[k];
      s.vel[k] += acc * dt;
      s.v[k] += s.vel[k] * dt;
    }
  }
  s.tint = mixC(s.tint, hexRGB(Mo.tint), 1 - Math.exp(-dt * 3.5));
  s.presence = lerp(s.presence, s.presenceT, 1 - Math.exp(-dt * 4));
  s.form = lerp(s.form, s.formT, 1 - Math.exp(-dt * 3));
  for (const d of s.tears) d.t += dt;

  // Squash and stretch: a startle springs it tall, and it settles.
  if (reduced) { s.stretch = 0; s.stretchV = 0; } else {
    s.stretchV += (-SQUASH_K * s.stretch - SQUASH_D * s.stretchV) * dt;
    s.stretch += s.stretchV * dt;
  }

  // Saccades: the target jitters at the mood's restlessness.
  if (reduced) { s.jitter.x = 0; s.jitter.y = 0; } else if (s.t > s.jitter.next) {
    s.jitter.x = -34 + rand() * 68; s.jitter.y = -22 + rand() * 44;
    s.jitter.next = s.t + (0.4 + rand()) * Mo.dart;
  }
  s.calm = !!inputs.calm;
  const tgt = inputs.gazeTarget, calm = s.calm ? 0.15 : 1, g = s.gaze;
  g.vx += (GAZE_K * (tgt.x + s.jitter.x * calm - g.x) - GAZE_D * g.vx) * dt;
  g.vy += (GAZE_K * (tgt.y + s.jitter.y * calm - g.y) - GAZE_D * g.vy) * dt;
  g.x += g.vx * dt; g.y += g.vy * dt;
  s.gx = clamp((g.x - inputs.anchor.x) / (inputs.view.w * 0.33), -1, 1);
  s.gy = clamp((g.y - inputs.anchor.y) / (inputs.view.h * 0.42), -1, 1);

  s.blinkIn -= dt;
  if (s.blinkIn <= 0) {
    startBlink(s, rand);
    s.blinkIn = (2.2 + rand() * 3.3) * (s.m === "awe" ? 1.8 : s.m === "flustered" ? 0.35 : 1);
  }
  if (s.blinkPh >= 0) {
    s.blinkPh += dt / 0.17;
    s.blink = Math.sin(Math.PI * clamp(s.blinkPh, 0, 1));
    if (s.blinkPh >= 1) {
      s.blink = 0;
      if (s.doubleBlink) { s.doubleBlink = false; s.blinkPh = -0.6; } else s.blinkPh = -1;
    }
  } else if (s.blinkPh > -1 && s.blinkPh < 0) {
    s.blinkPh += dt / 0.17;
    if (s.blinkPh >= 0) s.blinkPh = 0;
  }

  // Dozing: the lids sink, then it catches itself.
  if (s.m === "sleepy") {
    s.doze += dt * 0.32;
    if (s.doze > 1) { s.doze = 0; if (!reduced) s.stretchV += 4.2 * 0.35; }
  } else s.doze = Math.max(0, s.doze - dt * 3);

  s.talkT *= Math.exp(-dt * 16);
  s.talk = lerp(s.talk, s.talkT, 1 - Math.exp(-dt * 30));
  s.jolt *= Math.exp(-dt * 3.2); s.squeeze *= Math.exp(-dt * 4.5); s.nod *= Math.exp(-dt * 5);
  s.spinA += dt * (s.v.spin + s.talk * 0.25);
  if (s.roll >= 0) { s.roll += dt / 1.1; if (s.roll >= 1) s.roll = -1; }
  if (s.dizzy >= 0) { s.dizzy += dt / 2.2; if (s.dizzy >= 1) s.dizzy = -1; }
  if (s.sweep >= 0) { s.sweep += dt / 1.6; if (s.sweep >= 1.4) s.sweep = -1; }

  const iris = inputs.iris || [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const want = iris[k] || 0;
    if (want > s.seg[k] + 0.5) s.segFlash[k] = 1;
    s.seg[k] = lerp(s.seg[k], want, 1 - Math.exp(-dt * (want > s.seg[k] ? 2.4 : 0.6)));
    s.segFlash[k] *= Math.exp(-dt * 1.4);
  }
  s.t += dt;
}

/** Where the pupil sits inside the iris, -1..1 on each axis. */
export function pupilLook(s) {
  const v = s.v, free = s.calm ? 0 : 1;
  let x = clamp(s.gx * (1 - 0.45 * free * Math.abs(v.gbx)) + v.gbx * free, -1, 1);
  let y = clamp(s.gy * (1 - 0.45 * free * Math.abs(v.gby)) + v.gby * free, -1, 1);
  if (s.roll >= 0) { // the eye-roll: up and over
    const a = Math.PI + Math.PI * ease(s.roll), w = Math.sin(Math.PI * s.roll);
    x = lerp(x, Math.cos(a) * 0.95, w); y = lerp(y, Math.sin(a) * 0.95, w);
  }
  if (s.dizzy >= 0) { // dizzy: the pupil spirals
    const r = 0.7 * (1 - s.dizzy), a = s.t * 13;
    x += Math.cos(a) * r; y += Math.sin(a) * r;
  }
  return { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
}
