// src/intro/timeline.js - the launch intro's clock.
//
// One star's light becomes a spectrum, four of its dark lines catch fire
// around the name, and at the end the lines meet in one last point of light.
// Every time here is in seconds from the first frame. The values are the
// approved prototype's (docs/superpowers/specs/2026-12-31-launch-intro-*).

export const T = {
  open: [0.0, 0.7],        // fade in from black
  flare: [0.5, 1.6],       // one star brightens, a lens streak grows from it
  line: [1.2, 2.3],        // the streak stretches into a line of starlight
  disperse: [2.1, 3.4],    // it splits into a spectrum, outward from the centre
  absorb: [2.9, 3.7],      // dark lines appear in it
  dim: [4.0, 5.1],         // the spectrum goes dark
  title: [4.9, 6.5],       // the name comes into focus
  tag: [6.4, 7.3],         // one line under it
  out: [8.3, 8.9],         // the words leave
  converge: [8.6, 9.45],   // the four lines close in on the centre
  last: [9.45, 10.2],      // they meet in one point of light, which goes out
  end: 10.2,
  fade: 0.35,              // to black, then the main menu
};

// Rounded: 10.2 + 0.35 is 10.549999… in floating point.
export const INTRO_LENGTH = Math.round((T.end + T.fade) * 1000) / 1000;

/** A skip freezes the light, slows it, and fades it out over this long. */
export const SKIP_FADE = 0.5;

/** The four lines that ignite, in wavelength order. `color` is a PALETTE key. */
export const EMISSION = [
  { w: 486.1, color: "hbeta", at: 3.65, note: 329.63 },
  { w: 500.7, color: "oiii", at: 3.85, note: 440.0 },
  { w: 589.0, color: "sodium", at: 4.05, note: 554.37 },
  { w: 656.3, color: "halpha", at: 4.25, note: 659.26 },
];

/** Dark lines in the spectrum (nm, width in px). Each ignition has its own. */
export const ABSORPTION = [
  { w: 410, s: 1.0 }, { w: 431, s: 1.4 }, { w: 434, s: 1.1 }, { w: 486.1, s: 2.2 }, { w: 500.7, s: 1.6 },
  { w: 517, s: 1.5 }, { w: 527, s: 1.0 }, { w: 589, s: 2.4 }, { w: 627, s: 0.8 }, { w: 656.3, s: 2.6 },
  { w: 687, s: 1.3 },
];

/** The spectrum's ends, in nm. */
export const L0 = 400;
export const L1 = 700;

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const ph = (t, [a, b]) => clamp01((t - a) / (b - a));
export const between = (t, a, b) => clamp01((t - a) / (b - a));
export const easeOut = (p) => 1 - Math.pow(1 - p, 3);
export const easeIn = (p) => p * p * p;
export const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

/**
 * Where the run is at real time `t`: the time to draw, the fade to black
 * over everything (1 = none), and whether it is over. `skipAt` is the real
 * time of a skip, or null.
 */
export function frameState(t, skipAt) {
  const closing = t > T.end ? 1 - ease(between(t, T.end, T.end + T.fade)) : 1;
  if (skipAt !== null && skipAt !== undefined) {
    // A skip only ever hurries the fade: one in the closing fade can't undo it.
    const fade = Math.min(closing, 1 - ease(between(t, skipAt, skipAt + SKIP_FADE)));
    return { drawT: skipAt + (t - skipAt) * 0.4, fade, done: fade <= 0 };
  }
  return { drawT: t, fade: closing, done: closing <= 0 };
}
