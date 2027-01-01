// src/components/game/content/forge.js
//
// A dying massive star, as the player sees it up close (systems/events/
// supernovaEvent.js): onion shells of ever-heavier ash around an iron core
// that grows until it can no longer hold itself up. The countdown IS the core:
// at 1.44 solar masses (the Chandrasekhar limit) it collapses, and the star
// explodes. Pure, so the physics numbers are tested.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
import { PALETTE } from "../ui/theme.js";

export const CHANDRASEKHAR = 1.44;
export const CORE_START = 1.2;
export const SHOCK_SPEED = 900; // world units per second
export const BLAST_RADIUS = 700;
export const BLAST_DAMAGE = 35;
export const REMNANT_MAX = 3;

// Outermost first. r is the shell's outer radius as a fraction of the star.
export const SHELLS = [
  { id: "h", symbol: "H", name: "Hydrogen", color: PALETTE.halpha, r: 1, note: "the envelope, still burning at its base" },
  { id: "he", symbol: "He", name: "Helium", color: PALETTE.sodium, r: 0.8, note: "the ash of ten million years" },
  { id: "co", symbol: "C O", name: "Carbon and oxygen", color: PALETTE.star, r: 0.62, note: "helium's ash, the stuff of you" },
  { id: "ne", symbol: "Ne Mg", name: "Neon and magnesium", color: PALETTE.curator, r: 0.46, note: "a thousand years of carbon burning" },
  { id: "si", symbol: "Si S", name: "Silicon and sulphur", color: PALETTE.oiii, r: 0.32, note: "burnt in months" },
  { id: "fe", symbol: "Fe", name: "Iron", color: "#b8826a", r: 0.16, note: "burnt in a day, and burns no further" },
];

const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** The iron core's mass (solar masses) at countdown progress t in [0, 1]. */
export function coreMass(t) {
  const k = clamp01(t) ** 1.6;
  return Math.round((CORE_START + (CHANDRASEKHAR - CORE_START) * k) * 1000) / 1000;
}

export function forgeReadout(t) {
  return `Iron core ${coreMass(t).toFixed(2)} of ${CHANDRASEKHAR.toFixed(2)} solar masses`;
}

/** How visible the shells are from `distance` (1 inside 600 units, 0 past 900). */
export function shellsVisible(distance) {
  return clamp01((900 - distance) / 300);
}

// The Elements card: what a captured supernova forged, and where each came from.
export const FORGED = {
  title: "What the star forged",
  elements: [
    { symbol: "C", name: "Carbon", where: "helium burning, over millions of years" },
    { symbol: "O", name: "Oxygen", where: "helium burning, the breath of every world" },
    { symbol: "Si", name: "Silicon", where: "oxygen burning, in the last months" },
    { symbol: "S", name: "Sulphur", where: "oxygen burning, beside the silicon" },
    { symbol: "Fe", name: "Iron", where: "the core, in its last day: fusion's dead end" },
    { symbol: "Ni", name: "Nickel", where: "the blast itself, which decays into more iron" },
  ],
  lede: "Everything heavier than helium in your hull was cooked in a star like this one.",
  gold: "Not gold. Gold takes two neutron stars colliding.",
};

export const REMNANT_LINES = [
  "You're flying through what that star made. Oxygen, silicon, iron. In a billion years, some of it will be a world.",
  "A remnant. The shell is still moving at thousands of kilometres a second. It will seed every cloud it touches.",
  "At the centre, a neutron star: the core that wouldn't hold, crushed to the size of a city. Still spinning.",
];

/** Milliseconds for the shock front to travel `distance` units. */
export function shockArrivalMs(distance, speed = SHOCK_SPEED) {
  return (Math.max(0, distance) / speed) * 1000;
}

/** Hull damage from the blast at `distance`, scaled by the hull's armour. */
export function blastDamage(distance, armor = 1) {
  if (!(distance < BLAST_RADIUS)) return 0;
  return Math.round(BLAST_DAMAGE * (1 - Math.max(0, distance) / BLAST_RADIUS) * armor);
}
