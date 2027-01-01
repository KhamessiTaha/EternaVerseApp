// src/components/game/world/anomalyLook.js
//
// How an anomaly reads on screen, whatever its origin. One look for every
// anomaly; awake ones (they drain stability) add a breathing H-alpha ring and
// show filled and pulsing on the maps, dormant ones stay hollow.
// Spec: docs/superpowers/specs/2027-01-01-anomalies-design.md
import { PALETTE } from "../ui/theme.js";

export const AWAKE_RING = Object.freeze({ color: PALETTE.halpha, periodMs: 2000 });

export function anomalyLabel(label, severity, awake) {
  return `${label}, severity ${severity}${awake ? ", awake" : ""}\nF to resolve`;
}

export function anomalyScale(baseRadius, severity) {
  return baseRadius * (0.8 + 0.15 * severity);
}

export function mapMark({ severity, awake }) {
  return { r: 2 + severity, filled: !!awake, pulse: !!awake };
}
