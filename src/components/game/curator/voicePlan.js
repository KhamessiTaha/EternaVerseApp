// src/components/game/curator/voicePlan.js
//
// A line laid out on the audio clock, before it plays: each chunk's start and
// length, and whether George says it (every piece has a baked file) or it
// types silently at the mood's pace (a generated name, a missing file). Both
// kinds sit on one timeline, so a silent chunk never knocks the rest of the
// line out of step. curator/voice.js schedules from this; speech.js reveals
// the text against it.

import { spokenForm, voiceKey, VOICE_DEPTH } from "./spoken.js";

const GAP_S = 0.08; // between chunks, on top of the written pause

/**
 * @param {Array} chunks chunkLine(script)
 * @param {string} lineMood the line's voice mood (line.voiceMood)
 * @param {Record<string, number>} manifest key -> seconds at 24 kHz
 * @param {{ anticipationS?: number, beat?: number, charMs: (mood: string) => number }} opts
 * @returns {Array<{ startS: number, durS: number, voiced: boolean, keys: string[], raw: string,
 *   text: string, effects: Array, mood: string, pauseAfter: number }>}
 */
export function planLine(chunks, lineMood, manifest, { anticipationS = 0.55, beat = 1, charMs }) {
  const out = [];
  let startS = anticipationS;
  for (const c of chunks) {
    const mood = c.mood ?? lineMood;
    const pieces = spokenForm(c.text);
    const keys = pieces ? pieces.map((p) => voiceKey(p, mood)) : [];
    const voiced = keys.length > 0 && keys.every((k) => manifest?.[k] > 0);
    const durS = voiced
      ? keys.reduce((s, k) => s + manifest[k], 0) / VOICE_DEPTH
      : (c.text.length * charMs(mood)) / 1000;
    out.push({ startS, durS, voiced, keys: voiced ? keys : [], raw: c.raw, text: c.text, effects: c.effects, mood, pauseAfter: c.pauseAfter });
    startS = startS + durS + (c.pauseAfter * beat) / 1000 + GAP_S;
  }
  return out;
}

/** Characters shown `elapsedS` into a voiced chunk: a little ahead of the ear. */
export function revealCount(len, elapsedS, durS) {
  if (!(durS > 0)) return len;
  return Math.ceil(len * Math.min(1, (1.08 * Math.max(0, elapsedS)) / durS));
}
