// src/components/game/world/wonderSets.js
//
// Wonder SETS: the twelve Wonders grouped into four collections of three,
// each living mostly in one part of the cosmic web. Finishing a set means
// going somewhere you haven't been, on purpose - the collection doubles as a
// map of where to hunt next.
//
// DISPLAY MIRROR of the backend's utils/wonderSets.js, which is authoritative
// for completion and pays the bonus. ids, members and bonuses are pinned by
// tests on both sides; the lore lines are client-only.
import { WONDER_IDS } from "./wonders.js";

export const WONDER_SETS = [
  {
    id: "heavySky", label: "The Heavy Sky", bonus: 450, habitat: "cluster",
    members: ["einsteinRing", "bulletCluster", "bhBinary"],
    blurb: "Gravity's fingerprints. They gather where the most mass does: in the clusters.",
  },
  {
    id: "deadStars", label: "Dead Stars Singing", bonus: 350, habitat: "filament",
    members: ["magnetar", "pulsar", "frb"],
    blurb: "Collapsed stars that still have something to say. Listen along the filaments.",
  },
  {
    id: "riversOfLight", label: "Rivers of Light", bonus: 350, habitat: "filament",
    members: ["blazar", "stellarStream", "lymanBlob"],
    blurb: "Matter in motion — jets, streams and infalling gas. The web's own currents.",
  },
  {
    id: "quietPlaces", label: "The Quiet Places", bonus: 300, habitat: "void",
    members: ["voidGalaxy", "ringGalaxy", "greenPea"],
    blurb: "Galaxies that grew up alone. You'll only meet them out in the voids.",
  },
];

export const GRAND_SET = {
  id: "cosmicAtlas", label: "The Cosmic Atlas", bonus: 1200, members: WONDER_IDS,
  blurb: "Every kind of Wonder, in one universe.",
};

const SET_OF = Object.fromEntries(WONDER_SETS.flatMap((s) => s.members.map((m) => [m, s])));
/** The set a Wonder kind belongs to. */
export const setOfKind = (kind) => SET_OF[kind] ?? null;
export const setById = (id) => (id === GRAND_SET.id ? GRAND_SET : WONDER_SETS.find((s) => s.id === id) ?? null);

/** Per-set progress for a collection of found classes (Set or array). */
export function setProgress(found) {
  const has = found instanceof Set ? found : new Set(found || []);
  return WONDER_SETS.map((s) => {
    const got = s.members.filter((m) => has.has(m));
    return { ...s, got, complete: got.length === s.members.length };
  });
}

/**
 * How much the collection wants each unfound kind, for picking rumours.
 * Kinds in the set closest to completion want most; kinds you already have
 * want least (another one still pays, but completes nothing).
 */
export function kindWant(found) {
  const has = found instanceof Set ? found : new Set(found || []);
  const want = {};
  for (const s of WONDER_SETS) {
    const got = s.members.filter((m) => has.has(m)).length;
    for (const m of s.members) want[m] = has.has(m) ? 0.5 : 2 + got * 2;
  }
  return want;
}
