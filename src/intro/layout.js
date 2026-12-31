// src/intro/layout.js - where things sit in the launch intro's frame.
//
// The four emission lines are composed around the name: blue and green as a
// close pair on its left, gold and red mirrored on its right. The spectrum
// keeps its true wavelength order, but its axis is warped piecewise so the
// lines land there and each dark line stays under its ignition.
import { INTRO_LENGTH, L0, L1, clamp01, ease } from "./timeline.js";

/** The title's size in px for a window `W` wide, grown by the camera push. */
export const titleSize = (W, push) => Math.max(56, Math.min(104, W * 0.054)) * (1 + push * 0.6);

/** The camera's slow push-in at time `t` (0 to 0.085), none with reduced motion. */
export const pushAt = (t, reduceMotion) => (reduceMotion ? 0 : 0.085 * ease(clamp01(t / INTRO_LENGTH)));

/** Distances from the centre to the inner pair (green, gold) and outer pair (blue, red). */
export function emissionGaps(titleW, size) {
  const inner = titleW / 2 + size * 0.55;
  return { inner, outer: inner + size * 0.34 };
}

/**
 * The spectrum's width: 60% of the window up to 1240 px, scaled by the
 * camera, and never so narrow that its ends fall inside the outer lines.
 */
export const spectrumWidth = (W, zoom, { outer }, size) =>
  Math.max(Math.min(W * 0.6, 1240) * zoom, 2 * (outer + size * 0.6));

/** Wavelength (nm) -> x on screen, for a spectrum `bw` wide centred on `cx`. */
export function makeWarp({ cx, bw, inner, outer }) {
  const knots = [[L0, -bw / 2], [486.1, -outer], [500.7, -inner], [589.0, inner], [656.3, outer], [L1, bw / 2]];
  return (w) => {
    for (let i = 1; i < knots.length; i++) {
      const [w0, x0] = knots[i - 1], [w1, x1] = knots[i];
      if (w <= w1) return cx + x0 + ((w - w0) / (w1 - w0)) * (x1 - x0);
    }
    return cx + bw / 2;
  };
}
