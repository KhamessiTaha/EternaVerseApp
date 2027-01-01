// src/components/game/curator/chunks.js
//
// A Curator line, split at its beats: every {p}/{pp}, every change of face,
// and every sentence end. A chunk is the unit George's voice is rendered in
// (one file per chunk, curator/voiceCatalog.js) and played on the audio clock
// (curator/voice.js), and where an urgent line may cut in ("at the next beat").
// Built on parseLine's steps, so the chunks' raw text always joins back into
// exactly the plain text the player sees.

import { parseLine } from "./script.js";

/**
 * @returns {Array<{ mood: string|null, raw: string, text: string, pauseAfter: number,
 *   effects: Array<{mood: string}|{act: string}|{point: string}> }>}
 */
export function chunkLine(script) {
  const { steps } = parseLine(script);
  const chunks = [];
  let mood = null;
  let cur = { mood: null, raw: "", effects: [] };
  let pending = []; // directions met mid-chunk: they open the next one
  const visible = () => cur.raw.trim().length > 0;

  const close = (pause) => {
    if (!visible()) {
      // A beat with nothing said since the last one: it lengthens that one.
      const last = chunks[chunks.length - 1];
      if (last) { last.pauseAfter += pause; last.raw += cur.raw; cur.raw = ""; }
      return;
    }
    chunks.push({ mood: cur.mood, raw: cur.raw, text: cur.raw.trim(), pauseAfter: pause, effects: cur.effects });
    cur = { mood, raw: "", effects: pending };
    pending = [];
  };

  for (const s of steps) {
    if (s.pause) { close(s.pause); continue; }
    if (s.mood) {
      mood = s.mood;
      if (visible()) { close(0); cur.effects = [{ mood }, ...cur.effects]; }
      else cur.effects.push({ mood });
      cur.mood = mood;
      continue;
    }
    if (s.act || s.point) {
      const fx = s.act ? { act: s.act } : { point: s.point };
      (visible() ? pending : cur.effects).push(fx);
      continue;
    }
    if (s.ch === undefined) continue;
    const before = cur.raw;
    cur.raw += s.ch;
    // A sentence ends at . ! or ? followed by a space - but an ellipsis runs on.
    if (s.ch === " " && /[.!?]$/.test(before) && !/\.\.$/.test(before)) close(0);
  }
  close(0);
  return chunks;
}
