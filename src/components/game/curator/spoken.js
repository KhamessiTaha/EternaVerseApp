// src/components/game/curator/spoken.js
//
// What George is actually asked to say. The text on screen is written for
// eyes ("Locator [B]", "Type III", "Hm."); the voice model's pronunciation
// step (eSpeak) would read those as "Locator bee", "Type Roman three" and
// "aitch em". spokenForm turns one chunk's text into pieces the model says
// well: plain text, or phonemes for the sounds eSpeak can't spell (the owner
// picked the "hmm" reading in the audition). voiceKey names the file a piece
// is rendered into, so the bake (scripts/voice/bake.mjs) and the game
// (curator/voice.js) always agree on it.

export const VOICE_ID = "bm_george";
export const VOICE_DEPTH = 0.9; // rendered faster by this, played at this rate: lower, same pace

// Kokoro speaking rate per mood (the audition's values, extended to all twenty).
export const MOOD_RATE = {
  dry: 1, curious: 1, amused: 1.02, warning: 1.1, thinking: 0.93, worried: 1.02, awe: 0.9, fond: 0.95,
  wistful: 0.9, laughing: 1.06, delighted: 1.04, proud: 0.97, surprised: 1.06, sleepy: 0.85, sly: 0.98,
  skeptical: 0.97, annoyed: 1.04, afraid: 1.08, grief: 0.86, flustered: 1.08,
};
export const rateFor = (mood) => MOOD_RATE[mood] ?? 1;

/** Stands in for a generated value (a civ's designation, a star's name). */
export const DYN = "\u0001";

const HUM = { ipa: "hˈəːmm", rate: 0.8 };
const MM = { ipa: "ˈmːmm", rate: 0.8 };
const INTERJECTION = /(\b(?:h+m+|m{2,})\b[.,!?…]*)/i;

const COMPASS = { N: "north", NE: "north-east", E: "east", SE: "south-east", S: "south", SW: "south-west", W: "west", NW: "north-west" };
const TIER = { 0: "zero", I: "one", II: "two", III: "three", IV: "four" };
const KEY_NAMES = { SPACE: "space", ENTER: "enter", BACKSPACE: "backspace", SHIFT: "shift", ESC: "escape", ESCAPE: "escape" };

function keyName(k) {
  const up = k.trim().toUpperCase();
  if (KEY_NAMES[up]) return KEY_NAMES[up];
  return /^[A-Z0-9]$/.test(up) ? up : k.trim().toLowerCase();
}

function normalise(text) {
  let s = text;
  // Compass words first, never inside a key hint ("[E]" is a key, not east).
  s = s.replace(/(?<![[\w-])(NE|NW|SE|SW|N|E|S|W)(?![\]\w-])/g, (m) => COMPASS[m]);
  // A key hint is said after press/hold/tap ("press F"), dropped otherwise.
  s = s.replace(/\s*\[([^\]]+)\]/g, (m, key, offset, all) =>
    (/\b(press|hold|tap)$/i.test(all.slice(0, offset).trimEnd()) ? ` ${keyName(key)}` : ""));
  s = s.replace(/\bType (0|IV|III|II|I)\b/g, (m, n) => `Type ${TIER[n]}`);
  s = s.replace(/\bRP\b/g, "research points");
  s = s.replace(/\s*—\s*/g, ", ").replace(/ - /g, ", ");
  s = s.replace(/\s{2,}/g, " ").replace(/\s+([.,!?;:])/g, "$1").replace(/,\s*,/g, ",");
  return s.trim();
}

/**
 * @returns {Array<{text: string}|{ipa: string, rate: number}>|null} pieces in
 * order ([] if there's nothing to say), or null if the text holds a generated
 * value and can't be rendered ahead of time.
 */
export function spokenForm(text) {
  if (String(text).includes(DYN)) return null;
  const pieces = [];
  for (const part of String(text).split(INTERJECTION)) {
    if (!part) continue;
    if (INTERJECTION.test(part) && new RegExp(`^${INTERJECTION.source}$`, "i").test(part.trim())) {
      pieces.push(/^h/i.test(part) ? { ...HUM } : { ...MM });
      continue;
    }
    const said = normalise(part).replace(/^[,.;:!?\s]+/, "");
    if (said && /[\p{L}\p{N}]/u.test(said)) pieces.push({ text: said });
  }
  return pieces;
}

/** Words eSpeak would spell out letter by letter: all consonants ("RP", "Hm"), not a contraction's end ("I'll"). */
export const spellsOut = (text) => /(?<!['’])\b[b-df-hj-np-tv-xz]{2,}\b/i.test(text);

// cyrb53: a small, fast, well-spread 53-bit string hash (public domain).
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** The file a piece is rendered into: same words, same rate, same file. */
export function voiceKey(piece, mood) {
  const rate = piece.rate ?? rateFor(mood);
  const said = piece.text ?? `ipa:${piece.ipa}`;
  return cyrb53(`${VOICE_ID}|${VOICE_DEPTH}|${rate}|${said}`).toString(16).padStart(14, "0");
}
