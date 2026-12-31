// src/components/game/content/ascension.js
//
// The Ascension's ladder: where a people stands on it and how far into the
// current rung. PurposePanel draws it as a bar; the Curator lights its iris
// with it (a quarter per tier, filling line by line within one).

export const TIERS = ["Type0", "Type1", "Type2", "Type3"];
export const TIER_NAME = { Type0: "Type 0", Type1: "Type I", Type2: "Type II", Type3: "Type III" };
// Technology bands per tier (Type III is the top: nothing left to fill).
const BANDS = { Type0: [0, 20], Type1: [20, 50], Type2: [50, 80] };

/** { tier: 0..3, within: 0..1 of the current tier, overall: 0..1 of the ladder } */
export function ascensionOf(civ) {
  const tier = TIERS.indexOf(civ?.type);
  if (tier < 0) return { tier: 0, within: 0, overall: 0 };
  if (tier === 3) return { tier, within: 1, overall: 1 };
  const [lo, hi] = BANDS[civ.type];
  const within = Math.max(0, Math.min(1, ((civ.technology || 0) - lo) / (hi - lo)));
  return { tier, within, overall: Math.min(1, (tier + within) / 3) };
}
