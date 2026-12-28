// A planet's look: a real surface map chosen by class, turned and zoomed to a
// different patch, colour-graded inside the class's palette, then given its
// own oceans, clouds, atmosphere and (for some gas giants) rings. Seeded by
// the planet's id so the same planet always looks the same.
//
// Texture space has y pointing down; colours are [r,g,b] in 0..1; angles are
// radians.
import seedrandom from "seedrandom";
import { PLANET_POOLS, CLOUD_MAP } from "./sourceLibrary.js";

const DEG = Math.PI / 180;

// Per class: hue band (degrees), saturation, brightness, clouds, atmosphere.
const PALETTES = {
  terran: { hue: [-20, 20], sat: [0.85, 1.2], bright: [0.9, 1.1], clouds: [0.3, 0.8], atmo: [0.6, 1], atmoColor: [0.45, 0.7, 1] },
  ocean: { hue: [-25, 25], sat: [0.85, 1.25], bright: [0.9, 1.1], clouds: [0.4, 0.9], atmo: [0.6, 1], atmoColor: [0.4, 0.75, 1] },
  desert: { hue: [-25, 15], sat: [0.8, 1.25], bright: [0.95, 1.15], clouds: [0, 0.15], atmo: [0.25, 0.55], atmoColor: [1, 0.75, 0.5] },
  rocky: { hue: [-30, 30], sat: [0.6, 1.1], bright: [0.85, 1.1], clouds: null, atmo: null, atmoColor: [0.8, 0.8, 0.85] },
  barren: { hue: [-15, 15], sat: [0.2, 0.6], bright: [0.8, 1.05], clouds: null, atmo: null, atmoColor: [0.8, 0.8, 0.8] },
  ice: { hue: [-30, 30], sat: [0.2, 0.5], bright: [1.15, 1.4], clouds: [0, 0.3], atmo: [0.2, 0.5], atmoColor: [0.7, 0.9, 1] },
  // Realistic only: the tan (Jupiter, Saturn) and blue (Uranus, Neptune)
  // giants drift a little in hue; variety comes from patch, bands and rings.
  gas: { hue: [-15, 15], sat: [0.7, 1.2], bright: [0.9, 1.15], clouds: null, atmo: [0.35, 0.8], atmoColor: null },
  lava: { hue: [-15, 10], sat: [0.9, 1.3], bright: [0.85, 1.1], clouds: null, atmo: null, atmoColor: [1, 0.45, 0.2] },
};

const OCEAN_LEVEL = { terran: [0.3, 0.55], ocean: [0.55, 0.75] };
const RING_CHANCE = 0.35;
const DEFAULT_LIGHT = [-Math.SQRT1_2, -Math.SQRT1_2];

const between = (rng, lo, hi) => lo + rng() * (hi - lo);
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const jitter = (rng, rgb, amount) => rgb.map((c) => Math.min(1, Math.max(0, c + (rng() - 0.5) * amount)));

// Direction to the system's star (at the origin) in the sprite's own texture
// space: the sprite is drawn rotated by `rotation`, so undo that rotation.
function lightFor({ x = 0, y = 0, rotation = 0 }) {
  const len = Math.hypot(x, y);
  if (len < 1e-9) return [...DEFAULT_LIGHT];
  const wx = -x / len;
  const wy = -y / len;
  const c = Math.cos(-rotation);
  const s = Math.sin(-rotation);
  return [wx * c - wy * s, wx * s + wy * c];
}

function ringFor(rng) {
  return {
    inner: between(rng, 1.2, 1.4), // planet radii
    outer: between(rng, 1.65, 2.05),
    tilt: between(rng, 0.18, 0.4), // projected minor/major ratio
    angle: between(rng, -0.5, 0.5),
    tint: jitter(rng, [0.85, 0.78, 0.65], 0.35),
    opacity: between(rng, 0.55, 0.9),
  };
}

export function planetLook(descriptor) {
  const cls = PALETTES[descriptor.objectClass] ? descriptor.objectClass : "rocky";
  const p = PALETTES[cls];
  const rng = seedrandom(`${descriptor.id}#look`);

  const mapId = pick(rng, PLANET_POOLS[cls]);
  const lon = rng();
  const tilt = between(rng, -0.5, 0.5);
  const zoom = between(rng, 0.55, 1);
  const hueShift = between(rng, p.hue[0], p.hue[1]) * DEG;
  const saturation = between(rng, p.sat[0], p.sat[1]);
  const brightness = between(rng, p.bright[0], p.bright[1]);

  const oceanRange = OCEAN_LEVEL[cls];
  const oceanRoll = rng();
  const oceanLevel = oceanRange && mapId !== "earth" ? oceanRange[0] + oceanRoll * (oceanRange[1] - oceanRange[0]) : 0;
  const oceanColor = jitter(rng, cls === "ocean" ? [0.06, 0.28, 0.42] : [0.05, 0.16, 0.36], 0.12);

  const cloudRoll = rng();
  const cloudCover = p.clouds ? p.clouds[0] + cloudRoll * (p.clouds[1] - p.clouds[0]) : 0;

  const atmoRoll = rng();
  const atmoThickness = p.atmo ? p.atmo[0] + atmoRoll * (p.atmo[1] - p.atmo[0]) : 0;
  // Gas giants glow in a tint of their own bands; others in the class colour.
  const giantTint = mapId === "uranus" || mapId === "neptune" ? [0.6, 0.82, 1] : [0.9, 0.8, 0.62];
  const atmoColor = jitter(rng, p.atmoColor ?? giantTint, 0.2);

  const emissiveRoll = rng();
  const emissive = cls === "lava" ? 0.6 + emissiveRoll * 0.4 : 0;

  const ringRoll = rng();
  const ring = cls === "gas" && ringRoll < RING_CHANCE ? ringFor(rng) : null;

  return {
    family: "planet",
    mapId,
    cloudMapId: cloudCover > 0 ? CLOUD_MAP : null,
    lon,
    tilt,
    zoom,
    hueShift,
    saturation,
    brightness,
    oceanLevel,
    oceanColor,
    cloudCover,
    atmoColor,
    atmoThickness,
    emissive,
    ring,
    light: lightFor(descriptor),
  };
}
