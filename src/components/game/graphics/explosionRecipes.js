// src/components/game/graphics/explosionRecipes.js
//
// What an explosion is made of, as data: every blast in the game is drawn by
// graphics/ExplosionFx.js from one of these recipes. Pure, so the sizes, the
// quality budget and the cooling colours are tested in node.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
//
// Layers, in the order they appear:
//   flash     a white core that swells and vanishes
//   fireball  puffs that fly out and cool white -> yellow -> orange -> red
//   shock     expanding rings (the pressure front)
//   debris    fast sparks
//   embers    slow, long-lived glowing bits
//   smoke     dim puffs that linger (not at Low quality)
//   light     a decaying light flare (not at Low quality)
//   shake / boom: felt and heard, fading with distance (heard())

export const EXPLOSION_KINDS = ["hit", "rift", "ship", "seal", "kilonova", "supernova"];

// Blackbody-ish cooling ramps. "fire" is a normal blast; "blue" is a kilonova,
// whose r-process ejecta glow blue-white before reddening.
const RAMPS = {
  fire: [
    [0, 0xffffff], [0.15, 0xfff1c8], [0.35, 0xffc46a],
    [0.6, 0xff7a3a], [0.85, 0x9a2e22], [1, 0x2a1418],
  ],
  blue: [
    [0, 0xffffff], [0.2, 0xdff0ff], [0.45, 0x9fd0ff],
    [0.7, 0x6a78d8], [0.9, 0x4a2a6a], [1, 0x1a1028],
  ],
};

const mix = (a, b, k) => {
  const ch = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** The colour of cooling fire at t in [0, 1] (clamped). */
export function cooling(t, ramp = "fire") {
  const stops = RAMPS[ramp] ?? RAMPS.fire;
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    const [t0, c0] = stops[i - 1];
    if (x <= t1) return mix(c0, c1, (x - t0) / (t1 - t0));
  }
  return stops.at(-1)[1];
}

const rampColors = (ramp) => [0, 0.3, 0.55, 0.8, 1].map((t) => cooling(t, ramp));

// Base sizes per kind (medium quality, severity 1). Radii are world units.
const BASE = {
  hit: {
    flash: 10, fireball: [5, 24, 0.28], debris: [8, 160, 0.35], embers: 0, smoke: 0,
    shock: [[30, 1.5, 220]], light: 0, shake: [80, 0.0015], boom: [1, 0.12], reach: 700,
  },
  rift: {
    flash: 26, fireball: [12, 60, 0.6], debris: [16, 220, 0.55], embers: 8, smoke: 4,
    shock: [[90, 2.5, 420]], light: [320, 2.2, 520], shake: [160, 0.004], boom: [1, 0.24], reach: 1400,
  },
  ship: {
    flash: 36, fireball: [18, 80, 0.75], debris: [22, 260, 0.65], embers: 12, smoke: 6,
    shock: [[120, 3, 480], [170, 1.5, 700]], light: [380, 2.6, 620], shake: [200, 0.005], boom: [2, 0.3], reach: 1600,
  },
  seal: {
    flash: 30, fireball: [14, 64, 0.7], debris: [20, 240, 0.7], embers: 10, smoke: 5,
    shock: [[110, 2.5, 440], [150, 1.5, 640]], light: [300, 2.5, 560], shake: [180, 0.004], boom: [2, 0.26], reach: 1500,
  },
  kilonova: {
    flash: 140, fireball: [40, 260, 1.4], debris: [40, 520, 1.2], embers: 24, smoke: 10,
    shock: [[520, 4, 900], [760, 2, 1400]], light: [900, 4.5, 1300], shake: [420, 0.012], boom: [3, 0.42], reach: 3200,
    ramp: "blue",
  },
  supernova: {
    flash: 220, fireball: [60, 420, 2.2], debris: [60, 700, 1.8], embers: 40, smoke: 16,
    shock: [[900, 6, 1000], [1300, 3, 2200], [1700, 1.5, 3200]], light: [1400, 5, 2400], shake: [700, 0.02], boom: [3, 0.5], reach: 4200,
  },
};

const QUALITY = { low: 0.5, medium: 1, high: 1.25 };

/**
 * The recipe for one explosion. severity (1-5) scales the severity-driven
 * kinds (seal, hit, rift, ship); the cosmic ones have one size.
 */
export function explosionRecipe(kind, { quality = "medium", severity = 1 } = {}) {
  const b = BASE[kind];
  if (!b) throw new Error(`unknown explosion kind: ${kind}`);
  const q = QUALITY[quality] ?? 1;
  const low = quality === "low";
  const sev = Math.max(1, Math.min(5, Math.floor(severity) || 1));
  const cosmic = kind === "kilonova" || kind === "supernova";
  const grow = cosmic ? 1 : 1 + (sev - 1) * 0.22; // size
  const more = cosmic ? 1 : 1 + (sev - 1) * 0.25; // count
  const n = (x) => Math.max(1, Math.round(x * q * more));
  const ramp = b.ramp ?? "fire";
  const [fbCount, fbRadius, fbLife] = b.fireball;
  const [dCount, dSpeed, dLife] = b.debris;

  return {
    kind,
    ramp,
    flash: { radius: b.flash * grow, ms: cosmic ? 260 : 140 },
    fireball: {
      count: n(fbCount),
      radius: fbRadius * grow,
      life: fbLife,
      colors: rampColors(ramp),
    },
    shock: b.shock.map(([radius, width, ms], i) => ({
      radius: radius * grow, width, ms, delay: i * (cosmic ? 140 : 70),
      color: i === 0 ? 0xffffff : cooling(0.25 + i * 0.2, ramp),
    })),
    debris: { count: n(dCount), speed: dSpeed * (cosmic ? 1 : 0.85 + grow * 0.15), life: dLife, colors: [0xffffff, cooling(0.3, ramp), cooling(0.55, ramp)] },
    embers: b.embers ? { count: n(b.embers), life: cosmic ? 4.5 : 2.2, colors: [cooling(0.4, ramp), cooling(0.75, ramp)] } : { count: 0, life: 0, colors: [] },
    smoke: low || !b.smoke ? null : { count: n(b.smoke), radius: fbRadius * grow * 1.3, life: cosmic ? 8 : 3.2 },
    light: low || !b.light ? null : { radius: b.light[0] * grow, intensity: b.light[1], ms: b.light[2] * (cosmic ? 1 : 0.9 + sev * 0.05) },
    shake: { ms: b.shake[0] * (cosmic ? 1 : 0.8 + sev * 0.2), intensity: b.shake[1] * grow },
    boom: { size: b.boom[0], vol: b.boom[1] },
    reach: b.reach * (cosmic ? 1 : 0.9 + sev * 0.1),
  };
}

/** 1 at the blast, easing to 0 at `reach` and beyond. */
export function falloff(distance, reach) {
  if (!(reach > 0)) return 0;
  const k = Math.max(0, 1 - Math.max(0, distance) / reach);
  return k * k;
}

/**
 * How hard a blast shakes the camera and how loud it sounds from `distance`.
 * Shake stops at the reach; the sound carries to twice the reach, faintly.
 */
export function heard(recipe, distance) {
  const f = falloff(distance, recipe.reach);
  const far = falloff(distance, recipe.reach * 2);
  return {
    shake: recipe.shake.intensity * f,
    vol: far > 0 ? recipe.boom.vol * Math.max(f, 0.35 * far) : 0,
  };
}
