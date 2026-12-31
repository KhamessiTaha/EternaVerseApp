// src/components/game/curator/script.js
//
// A Curator line carries its own stage directions:
//   {mood}           its face changes mid-line (any of the twenty, or an old name)
//   {p} / {pp}       a beat (0.5 s) or a longer one (0.95 s)
//   {act:name}       roll, startle, laugh, flinch, dizzy, sweep, tears, squeeze
//   {point:mark}     a beam to people, civ, situation, comet, event, ship, hover
// parseLine turns it into steps for the Eye to play, the plain text for the
// log, and the "lead": what it does before the first letter (it reacts, then
// speaks). Unknown tokens are dropped, never shown.
import { MOODS, resolveMood } from "./moods.js";

const PAUSES = { p: 500, pp: 950 };
const ACTS = new Set(["roll", "startle", "laugh", "flinch", "dizzy", "sweep", "tears", "squeeze"]);
const POINTS = new Set(["people", "civ", "situation", "comet", "event", "ship", "hover", "place"]);
const ALIASES = new Set(["warm", "grim"]);
const TOKEN = /\{(\w+)(?::(\w+))?\}/g;

function tokenStep(name, arg) {
  if (arg !== undefined) {
    if (name === "act" && ACTS.has(arg)) return { act: arg };
    if (name === "point" && POINTS.has(arg)) return { point: arg };
    return null;
  }
  if (PAUSES[name]) return { pause: PAUSES[name] };
  if (MOODS[name] || ALIASES.has(name)) return { mood: resolveMood(name) };
  return null;
}

/** @returns {{ steps: object[], plain: string, pauseMs: number, lead: { mood?: string, acts: string[], points: string[] } }} */
export function parseLine(text) {
  const steps = [];
  let lastCh = null; // the last visible character emitted (for space collapsing)
  const pushText = (s) => {
    for (const ch of s) {
      // A removed token can leave doubled or leading spaces; never type them.
      if (ch === " " && (lastCh === null || lastCh === " ")) continue;
      steps.push({ ch });
      lastCh = ch;
    }
  };
  let last = 0;
  let m;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(String(text ?? "")))) {
    pushText(text.slice(last, m.index));
    const step = tokenStep(m[1], m[2]);
    if (step) steps.push(step);
    last = TOKEN.lastIndex;
  }
  pushText(String(text ?? "").slice(last));
  // No trailing spaces.
  for (let i = steps.length - 1; i >= 0 && steps[i].ch !== undefined && steps[i].ch === " "; i--) steps.splice(i, 1);

  const lead = { acts: [], points: [] };
  for (const s of steps) {
    if (s.ch !== undefined || s.pause) break;
    if (s.mood) lead.mood = s.mood;
    if (s.act) lead.acts.push(s.act);
    if (s.point) lead.points.push(s.point);
  }
  const plain = steps.filter((s) => s.ch !== undefined).map((s) => s.ch).join("");
  const pauseMs = steps.reduce((n, s) => n + (s.pause || 0), 0);
  return { steps, plain, pauseMs, lead };
}
