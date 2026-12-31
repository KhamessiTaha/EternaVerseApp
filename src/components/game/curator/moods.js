// src/components/game/curator/moods.js
//
// The Curator's twenty feelings: the shape of its Eye for each (lids, brows,
// pupil, how its spectral iris turns), how restless its gaze is, the effects
// that spill over (tears, sparkles, a blush, z's), its voice and how fast it
// talks. Values are the approved prototype's, verbatim
// (docs/superpowers/specs/2026-12-31-curator-eye-prototype.html, MOODS).
//
// top: upper lid openness (1 open, >1 wide). bot: lower lid rise (a smile).
// curve: upper lid edge, + a glare's V, - a soft arch. tilt: a lopsided lid.
// browH: brow height (- higher). browA: + inner ends down (anger), - up (sorrow).
// browAsym: + lifts the right brow. pupil: size. slit: a narrowed, cat-like
// pupil. spin: how fast the iris turns. glow: its aura. tremble, bounce: body
// motion. gbx/gby: where the eye drifts on its own. dart: how restless the gaze
// is (seconds between saccades, scaled). fx: tear, joy, sparkle, blush, motes,
// alarm, z. voice: [blip Hz, oscillator]. speed: ms per typed character.

const BASE = {
  top: 0.9, bot: 0.12, curve: 0, tilt: 0, browH: 0, browA: 0, browAsym: 0, pupil: 1, slit: 0, spin: 0.06,
  glow: 0.1, tremble: 0, bounce: 0, gbx: 0, gby: 0,
};
const M = (tint, o, extra) => ({ ...BASE, ...o, tint, ...extra });

export const MOODS = {
  dry:       M("#C9B7FF", { top: .84, bot: .16, curve: .12, browAsym: .3 }, { dart: 2.6, fx: [], voice: [430, "triangle"], speed: 30 }),
  amused:    M("#E4C6EC", { top: .72, bot: .48, browH: -2, browA: -.3, browAsym: .35, pupil: 1.05 }, { dart: 2.2, fx: [], voice: [520, "triangle"], speed: 28 }),
  laughing:  M("#F0D2EE", { top: .5, bot: .78, curve: -.2, browH: -5, browA: -.5, pupil: 1.1, bounce: 1, glow: .16 }, { dart: 3, fx: ["joy"], voice: [560, "triangle"], speed: 24 }),
  delighted: M("#E9D8FF", { top: 1.05, bot: .5, curve: -.3, browH: -6, browA: -.7, pupil: 1.35, bounce: .3, glow: .17 }, { dart: 2, fx: ["sparkle"], voice: [600, "triangle"], speed: 26 }),
  fond:      M("#E2CBF6", { top: .78, bot: .5, curve: -.28, browH: -2, browA: -.6, pupil: 1.28, glow: .16 }, { dart: 3.4, fx: ["blush"], voice: [520, "sine"], speed: 33 }),
  proud:     M("#C6D0FF", { top: .82, bot: .36, curve: .1, browH: -3, browA: -.3, browAsym: .15, pupil: 1.15, glow: .15 }, { dart: 3.5, fx: ["sparkle"], voice: [480, "triangle"], speed: 30 }),
  curious:   M("#B3C3FF", { top: 1.08, bot: 0, curve: -.2, browH: -4, browA: -.5, browAsym: .85, pupil: 1.3, tilt: .15 }, { dart: 1.1, fx: [], voice: [500, "triangle"], speed: 28 }),
  thinking:  M("#A9B9F5", { top: .7, bot: .22, curve: .1, tilt: .25, browA: .3, browAsym: -.6, pupil: .85, spin: 1.5, gbx: .45, gby: -.55 }, { dart: 4, fx: ["motes"], voice: [460, "sine"], speed: 34 }),
  surprised: M("#F2EEFF", { top: 1.32, bot: 0, curve: -.4, browH: -10, browA: -.4, pupil: .58, glow: .16 }, { dart: .9, fx: [], voice: [680, "triangle"], speed: 24 }),
  awe:       M("#EEEAFF", { top: 1.22, bot: 0, curve: -.3, browH: -8, browA: -.8, pupil: 1.6, glow: .24, spin: .2 }, { dart: 6, fx: ["sparkle"], voice: [620, "triangle"], speed: 38 }),
  wistful:   M("#B7AEDB", { top: .7, bot: .16, curve: -.45, browH: -1, browA: -.7, pupil: 1.1, gbx: -.55, gby: -.6 }, { dart: 5, fx: [], voice: [360, "sine"], speed: 40 }),
  sleepy:    M("#A79FC9", { top: .36, bot: .22, curve: -.2, browH: 3, browA: -.2, pupil: .9, gby: .45, spin: .02, glow: .07 }, { dart: 7, fx: ["z"], voice: [300, "sine"], speed: 46 }),
  sly:       M("#D8B7F0", { top: .55, bot: .36, curve: .35, tilt: -.4, browA: .2, browAsym: .95, pupil: .8, slit: .6, gbx: .4 }, { dart: 2.4, fx: [], voice: [470, "triangle"], speed: 30 }),
  skeptical: M("#BDB3E6", { top: .64, bot: .22, curve: .12, tilt: .35, browA: .2, browAsym: -1.1, pupil: .9 }, { dart: 2.8, fx: [], voice: [400, "triangle"], speed: 30 }),
  annoyed:   M("#DD9CBC", { top: .5, bot: .32, curve: .6, browH: 2, browA: 1, pupil: .75, gby: .1 }, { dart: 1.6, fx: [], voice: [300, "square"], speed: 26 }),
  worried:   M("#A9B4E8", { top: .94, bot: .1, curve: -.55, browH: -3, browA: -.95, pupil: .95, tremble: .25 }, { dart: 1.2, fx: [], voice: [420, "sine"], speed: 30 }),
  afraid:    M("#9FB2FF", { top: 1.26, bot: 0, curve: -.5, browH: -7, browA: -1, pupil: .48, tremble: 1 }, { dart: .5, fx: [], voice: [560, "sine"], speed: 26 }),
  warning:   M("#F2645E", { top: 1.12, bot: 0, curve: .55, browA: .95, pupil: 1.1, glow: .15 }, { dart: .55, fx: ["alarm"], voice: [610, "square"], speed: 22 }),
  grief:     M("#9C92BC", { top: .48, bot: .12, curve: -.6, browH: 1, browA: -.85, pupil: .85, gby: .5, glow: .07 }, { dart: 6, fx: ["tear"], voice: [240, "sine"], speed: 46 }),
  flustered: M("#EFB9D9", { top: .9, bot: .3, curve: -.2, browH: -2, browA: -.6, pupil: 1.2, tremble: .2, gbx: -.7, gby: .35 }, { dart: .7, fx: ["blush"], voice: [580, "triangle"], speed: 22 }),
};

export const MOOD_IDS = Object.keys(MOODS);
/** The animatable shape values (everything the springs move). */
export const SHAPE_KEYS = Object.keys(BASE);
/** How present the Eye is between lines (1 while it speaks). */
export const IDLE_PRESENCE = 0.5;

// Names from before the Eye had twenty feelings; old call sites and saved
// lines still use them.
const ALIASES = { warm: "fond", grim: "grief" };

/** Any mood name, old or new, to one of the twenty. Unknown → dry. */
export function resolveMood(id) {
  if (id && MOODS[id]) return id;
  return ALIASES[id] || "dry";
}

/** A mood with the fields the older UI reads (colour, label, voice blip). */
export function emotionOf(id) {
  const key = resolveMood(id);
  const m = MOODS[key];
  return {
    ...m, id: key, color: m.tint, label: "The Curator",
    blip: { freq: m.voice[0], type: m.voice[1] }, typeSpeed: m.speed,
  };
}
