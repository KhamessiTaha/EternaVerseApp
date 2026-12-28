// A galaxy's look: a real photo of its morphology, optionally blended with a
// second one, mirrored, swirled, and colour-graded by the cosmic era (young
// universes bluer, old ones redder). Seeded by id; the phase only moves the
// grade, so a galaxy keeps its shape as the universe ages.
import seedrandom from "seedrandom";
import { GALAXY_POOLS } from "./sourceLibrary.js";
import { OBJECT_CLASSES } from "../../world/researchValues.js";

const PHASE_TEMPERATURE = {
  dark_ages: -0.5, reionization: -0.4, galaxy_formation: -0.25, stellar_peak: 0,
  gradual_decline: 0.2, twilight_era: 0.4, degenerate_era: 0.6,
};

const between = (rng, lo, hi) => lo + rng() * (hi - lo);
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** The photo pool a galaxy draws from, or null when it is not a bakeable galaxy. */
export function galaxyMorph(descriptor) {
  const info = OBJECT_CLASSES[descriptor?.objectClass];
  if (!info || info.category !== "galaxy" || descriptor.edgeOn) return null;
  const morph = info.morph === "lenticular" ? "elliptical" : info.morph;
  return GALAXY_POOLS[morph] ? morph : null;
}

export function galaxyLook(descriptor, phaseKey) {
  const morph = galaxyMorph(descriptor);
  if (!morph) return null;
  const rng = seedrandom(`${descriptor.id}#look`);
  const pool = GALAXY_POOLS[morph];
  const elliptical = morph === "elliptical";

  const photoId = pick(rng, pool);
  const others = pool.filter((id) => id !== photoId);
  const photo2Id = others.length && rng() < 0.5 ? pick(rng, others) : null;
  const base = PHASE_TEMPERATURE[phaseKey] ?? PHASE_TEMPERATURE.stellar_peak;

  return {
    family: "galaxy",
    photoId,
    photo2Id,
    blend: photo2Id ? between(rng, 0.25, 0.6) : 0,
    blendAngle: rng() * Math.PI * 2,
    mirror: rng() < 0.5,
    swirl: elliptical ? (rng(), 0) : between(rng, -0.8, 0.8),
    temperature: clamp(base + between(rng, -0.2, 0.2), -1, 1),
    saturation: between(rng, 0.8, 1.3),
    core: between(rng, 0.8, 1.4),
    knots: elliptical ? (rng(), 0) : between(rng, 0.2, 1),
    seed: rng() * 1000,
  };
}
