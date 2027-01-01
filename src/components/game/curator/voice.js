// src/components/game/curator/voice.js
//
// George, speaking. Browser only: the baked chunks (public/voice, see
// scripts/voice/bake.mjs) are fetched when a line is queued, decoded into a
// small cache, and scheduled on the audio clock when the line is shown, as
// voicePlan.js lays it out. speech.js reveals the text against now().
//
// Never wait: a chunk not decoded a quarter second after its start types
// silently instead, and three failures in a session hand the Curator back to
// his blips. Nothing here throws into the game.

import { audioGraph } from "../audio.js";
import { getSettings, onSettingsChange } from "../settings.js";
import { onNarratorPause } from "../narrator.js";
import { buildVoiceChain } from "./voiceChain.js";
import { planLine } from "./voicePlan.js";
import { spokenForm, voiceKey, VOICE_DEPTH } from "./spoken.js";

const BASE = import.meta.env?.BASE_URL ?? "/";
const CACHE_SIZE = 60;
const LATE_S = 0.25;      // past its start, a chunk that isn't ready types silently
const LEAD_S = 0.1;       // schedule a chunk this far ahead of its start
const MAX_FAILURES = 3;
const DEV = !!import.meta.env?.DEV;

let manifest = null;
let manifestPromise = null;
let failures = 0;
let tripped = false;
let chain = null;
let level = 0;
let timeData = null;
const cache = new Map();   // key -> { promise, buffer, failed }
const missing = new Set(); // chunk texts shown with no file (the DevPanel lists them)
const live = new Set();    // sources playing now

// The line being spoken.
let active = null; // { plan, base, pausedAt, state: [] per chunk: "waiting" | "playing" | "silent" | "done" }

function hasWebAudio() {
  return typeof window !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);
}

function graph() {
  const g = audioGraph();
  if (!g?.voiceBus) return null;
  if (!chain) {
    try {
      chain = buildVoiceChain(g.ctx, g.voiceBus);
    } catch {
      return null;
    }
  }
  return g;
}

function fail(why) {
  failures++;
  if (failures >= MAX_FAILURES && !tripped) {
    tripped = true;
    console.warn(`[curator] the voice failed ${failures} times (${why}); back to blips for this session`);
  }
}

/** Load the manifest (once). Safe to call any time. */
export function warmVoice() {
  if (manifestPromise || !hasWebAudio()) return manifestPromise;
  manifestPromise = fetch(`${BASE}voice/manifest.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`manifest ${r.status}`))))
    .then((m) => { manifest = m && typeof m === "object" ? m : {}; return manifest; })
    .catch((e) => {
      // Without the manifest there is nothing to say: blips, at once.
      manifest = {};
      if (!tripped) console.warn(`[curator] the voice manifest did not load (${e?.message || "error"}); back to blips for this session`);
      tripped = true;
      return manifest;
    });
  return manifestPromise;
}

/**
 * Should the Curator speak aloud right now? The setting is spoken, the session
 * hasn't fallen back, Web Audio exists and is running, and the manifest is in.
 */
export function voiceEnabled() {
  if (getSettings().curatorVoice !== "spoken" || tripped || !hasWebAudio()) return false;
  if (!manifest) { warmVoice(); return false; }
  const g = audioGraph();
  return !!g && g.ctx.state === "running";
}

function touch(key) {
  const e = cache.get(key);
  if (e) { cache.delete(key); cache.set(key, e); }
  return e;
}

function load(key) {
  const hit = touch(key);
  if (hit) return hit;
  const g = graph();
  const entry = { promise: null, buffer: null, failed: false };
  entry.promise = !g ? Promise.resolve(null) : fetch(`${BASE}voice/${key}.ogg`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${key} ${r.status}`))))
    .then((bytes) => g.ctx.decodeAudioData(bytes))
    .then((buf) => { entry.buffer = buf; return buf; })
    .catch((e) => { entry.failed = true; fail(e?.message || key); return null; });
  cache.set(key, entry);
  // Evict the oldest, but never what the line on screen still needs.
  const keep = new Set(active?.plan.flatMap((c) => c.keys) ?? []);
  for (const k of cache.keys()) {
    if (cache.size <= CACHE_SIZE) break;
    if (!keep.has(k) && k !== key) cache.delete(k);
  }
  return entry;
}

function keysOf(line) {
  const keys = [];
  for (const c of line?.chunks ?? []) {
    const mood = c.mood ?? line.voiceMood;
    const pieces = spokenForm(c.text);
    if (!pieces) continue;
    for (const p of pieces) {
      const k = voiceKey(p, mood);
      if (manifest?.[k] > 0) keys.push(k);
    }
  }
  return keys;
}

/** Fetch and decode a queued line's audio, so it is ready when it's shown. */
export function prefetchLine(line) {
  if (getSettings().curatorVoice !== "spoken" || tripped || !hasWebAudio()) return;
  const go = () => { for (const k of keysOf(line)) load(k); };
  if (manifest) go();
  else warmVoice()?.then(go);
}

function nowS() {
  if (!active) return 0;
  if (active.pausedAt != null) return active.pausedAt;
  const g = audioGraph();
  return g ? g.ctx.currentTime - active.base : 0;
}

/**
 * Lay the line on the audio clock. Returns null when the voice is off, else
 * the plan and `now()`: seconds since the line began, frozen while paused.
 */
export function startLine(line, { beat = 1, charMs, quick = false } = {}) {
  stopLine();
  if (!voiceEnabled() || !line?.chunks?.length) return null;
  const g = graph();
  if (!g) return null;
  const plan = planLine(line.chunks, line.voiceMood ?? line.mood, manifest, {
    anticipationS: quick ? 0.25 : 0.55, beat, charMs,
  });
  for (const c of plan) {
    if (!c.voiced && spokenForm(c.text) && !missing.has(c.text)) {
      missing.add(c.text);
      if (DEV) console.debug(`[curator] no voice file for: ${c.text}`);
    }
  }
  const mine = { plan, base: g.ctx.currentTime, pausedAt: null, state: plan.map((c) => (c.voiced ? "waiting" : "silent")) };
  active = mine;
  for (const k of plan.flatMap((c) => c.keys)) load(k);
  // Once this line's voice is stopped (or another begins), its clock runs
  // out: the text shows whole instead of freezing where it was.
  return { plan, now: () => (active === mine ? nowS() : Infinity) };
}

function playChunk(i, fromS) {
  const g = graph();
  const c = active.plan[i];
  let pieceStart = c.startS;
  for (const k of c.keys) {
    const buf = cache.get(k)?.buffer;
    const len = manifest[k] / VOICE_DEPTH;
    const pieceEnd = pieceStart + len;
    if (buf && pieceEnd > fromS) {
      const src = g.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = VOICE_DEPTH;
      src.connect(chain.input);
      live.add(src);
      src.onended = () => live.delete(src);
      if (fromS > pieceStart) src.start(0, (fromS - pieceStart) * VOICE_DEPTH);
      else src.start(active.base + pieceStart);
    }
    pieceStart = pieceEnd;
  }
  chain.setMood(c.mood);
}

/** Once a frame: start each chunk just before its time, or let it go silent. */
export function tickVoice() {
  if (!active || active.pausedAt != null || !chain) return;
  const now = nowS();
  active.plan.forEach((c, i) => {
    const st = active.state[i];
    if (st === "playing" && now >= c.startS + c.durS) active.state[i] = "done";
    if (st !== "waiting" || c.startS - now >= LEAD_S) return;
    const entries = c.keys.map((k) => cache.get(k));
    if (entries.every((e) => e?.buffer)) {
      try {
        playChunk(i, Math.max(now, c.startS));
        active.state[i] = "playing";
      } catch {
        active.state[i] = "silent";
        fail("playback");
      }
    } else if (now > c.startS + LATE_S || entries.some((e) => !e || e.failed)) {
      active.state[i] = "silent";
      c.voiced = false;
    }
  });
}

function silenceSources() {
  for (const s of live) {
    try { s.onended = null; s.stop(); } catch { /* already stopped */ }
  }
  live.clear();
}

/** The line ended, was skipped or cut: stop talking. */
export function stopLine() {
  silenceSources();
  active = null;
}

export function pauseVoice() {
  if (!active || active.pausedAt != null) return;
  active.pausedAt = nowS();
  silenceSources();
}

export function resumeVoice() {
  if (!active || active.pausedAt == null) return;
  const g = graph();
  const at = active.pausedAt;
  active.pausedAt = null;
  if (!g) return;
  active.base = g.ctx.currentTime - at;
  active.plan.forEach((c, i) => {
    if (active.state[i] === "playing" && at < c.startS + c.durS) {
      try { playChunk(i, at); } catch { active.state[i] = "silent"; }
    }
  });
}

onNarratorPause((p) => (p ? pauseVoice() : resumeVoice()));
// Switched to Blips or Silent mid-line: he stops at once.
onSettingsChange((s) => { if (s.curatorVoice !== "spoken" && active) stopLine(); });

/** How loud George is right now, 0..1, before the effects: the Eye's mouth. */
export function voiceLevel() {
  if (!chain || !live.size) { level *= 0.75; return level; }
  const a = chain.analyser;
  if (!timeData || timeData.length !== a.fftSize) timeData = new Float32Array(a.fftSize);
  a.getFloatTimeDomainData(timeData);
  let sum = 0;
  for (let i = 0; i < timeData.length; i++) sum += timeData[i] * timeData[i];
  const target = Math.min(1, Math.sqrt(sum / timeData.length) * 7);
  level += (target - level) * 0.25;
  return level;
}

/** Is George talking right now (and audible)? The score steps back while he is. */
export function isCuratorSpeaking() {
  return live.size > 0 && (getSettings().curatorVoiceVolume ?? 0.9) > 0;
}

/** Chunks that were shown with no voice file (dev): for the DevPanel. */
export function missingVoiceChunks() {
  return [...missing];
}
