// src/components/game/world/wonders.js
//
// THE HUNT: rare, named marvels placed across the universe, and the math of
// finding them with a Deep Sweep. See docs/superpowers/specs/2026-12-23-the-hunt-design.md.
//
// Why this exists: every other object in the world is rolled from the same
// odds tables in every chunk, so no direction was ever better than another.
// Exploration had two modes - wander and stumble, or follow an arrow - and
// neither is HUNTING. Wonders are the thing worth a detour; the sweep is the
// verb that turns "somewhere out there" into "warmer... warmer... there".
//
// Pure and Phaser-free (like objectGenerator / classifyModel) so it unit-tests
// under node --test. PLACEMENT IS MIRRORED by the backend's utils/wonders.js,
// which regenerates it to verify every Wonder claim - Wonders pay too much to
// trust the client about. Change anything in the placement section and the
// golden-vector tests on BOTH sides must change with it.
import seedrandom from "seedrandom";
import { CHUNK_SIZE } from "../constants.js";
import { getChunkWeb } from "./densityField.js";

// ---------------------------------------------------------------- tuning

/** A Wonder cell is this many chunks on a side; each holds at most one Wonder. */
export const WONDER_CELL_CHUNKS = 8;
/** Odds a cell holds a Wonder. Cell (0,0) always does - the first hunt. */
export const WONDER_CHANCE = 0.6;

/** Deep Sweep reach in world units, before Scanner Array upgrades. */
export const SWEEP_RANGE = 16000;
export const SWEEP_COOLDOWN_MS = 3500;

/**
 * Distance bands, nearest first. LOCKED is close enough to see it on screen;
 * the others are what the readout says while you close in.
 */
export const BANDS = [
  { id: "locked", label: "Locked on", max: 1500 },
  { id: "strong", label: "Strong", max: 4000 },
  { id: "clear", label: "Clear", max: 9000 },
  { id: "faint", label: "Faint", max: Infinity },
];

// The bearing's half-angle uncertainty, in degrees, from point-blank to the
// edge of range. Wide enough far out that the sweep is a hint and not an
// arrow (the whole anti-goal), tight enough close in that it never feels
// like it's lying to you.
const CONE_MIN_DEG = 4;
const CONE_MAX_DEG = 36;
// The noisy bearing lands inside this fraction of the cone, so the true
// direction is always comfortably within the wedge the player is shown.
const NOISE_FRACTION = 0.6;

// ---------------------------------------------------------------- catalog
//
// ORDER MATTERS: habitat picking walks this array in order, and the backend
// mirror walks its own copy in the same order. Append new kinds at the end.
//
// `habitat` is the astronomy the player can learn - where each one actually
// lives in the cosmic web. Every kind has at least one habitat.

export const WONDER_KINDS = [
  {
    id: "einsteinRing", label: "Einstein Ring", research: 150, scale: 1.05, color: 0x9fc4ff,
    habitat: { void: 0, filament: 1, cluster: 6 },
    signature: "Light arriving from two directions at once — one source, seen twice.",
    codex: "A massive foreground galaxy or cluster bends spacetime enough to act as a lens. When a background galaxy sits almost exactly behind it, its light is smeared into a complete ring around the lens. General relativity predicted it; Einstein himself doubted anyone would ever see one. The ring's radius weighs the lens — dark matter included. Look for them where the most mass gathers: in clusters.",
    curator: "Einstein said we would never see one of these. He was wrong about very little, warden. He was wrong about this.",
  },
  {
    id: "bulletCluster", label: "Colliding Cluster", research: 190, scale: 1.25, color: 0xe58bd6,
    habitat: { void: 0, filament: 0, cluster: 5 },
    signature: "X-ray heat in one place, gravity in another. They should not be apart.",
    codex: "Two galaxy clusters passed through each other. Their hot gas — most of the ordinary matter — collided, slowed, and glows in X-rays between them. But gravitational lensing shows the mass sailed straight on. Something heavy, invisible and nearly collisionless was riding with the galaxies. It is among the most direct evidence that dark matter is real. Only clusters are massive enough to collide like this.",
    curator: "The gas stopped. The mass didn't. Whatever outweighs everything you can see just walked through a collision without noticing it.",
  },
  {
    id: "bhBinary", label: "Black Hole Binary", research: 220, scale: 1.0, color: 0xffb46b,
    habitat: { void: 0, filament: 1, cluster: 3 },
    signature: "A slow, rhythmic stretching of space. Something enormous is circling something enormous.",
    codex: "When two galaxies merge, their central supermassive black holes sink together and form a binary, orbiting in years rather than eons. They shed energy as gravitational waves far too long for any planet-bound detector; pulsar timing arrays caught the combined hum of thousands of them in 2023. When they finally merge, for an instant they outshine every star in the universe — in gravity, not light. Mergers happen most where galaxies crowd: clusters.",
    curator: "Two engines of a billion suns each, circling closer every orbit. Space here is ringing like a struck bell.",
  },
  {
    id: "blazar", label: "Blazar", research: 170, scale: 0.95, color: 0xa7f0ff,
    habitat: { void: 0, filament: 2, cluster: 3 },
    signature: "A beam pointed straight at you. It flickers within hours.",
    codex: "A quasar whose relativistic jet happens to point almost exactly at the observer. Doppler beaming boosts it by orders of magnitude and compresses its variability: a blazar can double in brightness in hours. They are among the brightest gamma-ray sources in the sky, and one was the first identified source of a high-energy cosmic neutrino.",
    curator: "We're staring down the barrel of a jet moving at nearly the speed of light. Try not to take it personally.",
  },
  {
    id: "frb", label: "Fast Radio Burst Source", research: 150, scale: 0.85, color: 0xff7a9a,
    habitat: { void: 1, filament: 2, cluster: 2 },
    signature: "One millisecond of radio. Then nothing. Then, maybe, again.",
    codex: "A flash of radio waves lasting a few milliseconds and releasing as much energy as the Sun does in days. Most come once and never again; a few repeat. In 2020 one was caught coming from a magnetar inside our own galaxy, which settled part of the mystery and opened the rest. The way each burst is smeared across frequencies weighs the invisible gas it crossed on the way.",
    curator: "It spoke for one thousandth of a second. We still came all this way to listen.",
  },
  {
    id: "magnetar", label: "Magnetar", research: 120, scale: 0.85, color: 0xb99cff,
    habitat: { void: 0, filament: 4, cluster: 1 },
    signature: "Gamma flares, irregular — something is cracking under strain.",
    codex: "A neutron star with a magnetic field a thousand trillion times Earth's — strong enough to stretch atoms into needles. Its crust is under such stress that it fractures in starquakes, releasing gamma-ray flares. A giant flare in 2004, from tens of thousands of light-years away, measurably disturbed Earth's upper atmosphere. Massive stars die young, so magnetars stay near where stars form: along filaments.",
    curator: "A star-corpse twenty kilometres wide, with a field that would wipe every memory in your ship from a thousand kilometres. Keep your distance. It's working on something.",
  },
  {
    id: "pulsar", label: "Millisecond Pulsar", research: 110, scale: 0.85, color: 0x7fe3ff,
    habitat: { void: 1, filament: 4, cluster: 2 },
    signature: "Radio clicks, hundreds a second, steadier than any clock you own.",
    codex: "An old neutron star spun up by stealing matter from a companion until it turns hundreds of times a second. Its beams sweep past like a lighthouse with a regularity rivalling atomic clocks. Arrays of them serve as a galaxy-sized gravitational-wave detector — and the first planets ever found beyond the Solar System orbited one.",
    curator: "Listen. Seven hundred ticks a second, and it hasn't missed one in a billion years.",
  },
  {
    id: "stellarStream", label: "Stellar Stream", research: 120, scale: 1.3, color: 0xffe2b0,
    habitat: { void: 0, filament: 4, cluster: 2 },
    signature: "A thread of old stars, all moving the same way. Something was here.",
    codex: "What is left of a dwarf galaxy or star cluster that strayed too close to a larger galaxy: tides pulled it into a long, thin arc of stars still sharing one orbit. Streams are fragile, so their gaps and kinks betray unseen clumps of dark matter that passed through them.",
    curator: "This was a galaxy once. Its stars are still holding hands, strung out across a hundred thousand light-years.",
  },
  {
    id: "lymanBlob", label: "Lyman-α Blob", research: 130, scale: 1.35, color: 0x6ff0c8,
    habitat: { void: 0, filament: 4, cluster: 1 },
    signature: "Ultraviolet glow, vast and cold. Hydrogen, lit from inside.",
    codex: "An enormous cloud of hydrogen, up to hundreds of thousands of light-years across, glowing in the Lyman-alpha line. Blobs mark where gas pours along the cosmic filaments into young galaxies, at the nodes where future clusters will form. Most are seen in the young universe.",
    curator: "Raw material, glowing as it falls. This is what a galaxy looks like before it has decided to be one.",
  },
  {
    id: "voidGalaxy", label: "Void Galaxy", research: 100, scale: 0.8, color: 0x8fb4ff,
    habitat: { void: 6, filament: 0, cluster: 0 },
    signature: "Starlight — and nothing else, for a very long way.",
    codex: "A galaxy living deep inside a cosmic void, one of the near-empty bubbles between the filaments. With almost no neighbours to collide with or strip its gas, it evolves slowly and alone. Void galaxies test how much a galaxy's fate is set by its surroundings, and what dark energy does to empty space. By definition, you only find them in voids.",
    curator: "Alone, in all this dark, and it made stars anyway.",
  },
  {
    id: "ringGalaxy", label: "Ring Galaxy", research: 130, scale: 1.05, color: 0x9ad0ff,
    habitat: { void: 4, filament: 2, cluster: 0 },
    signature: "A circle of blue fire around a yellow heart, nothing touching it.",
    codex: "A near-perfect ring of young blue stars around an old yellow core, with apparently nothing in the gap. Most ring galaxies form when a smaller galaxy punches straight through a disk, sending a star-forming ripple outward like a stone dropped in a pond. Hoag's Object, the archetype, sits in quiet isolation with no obvious culprit — its origin is still argued over.",
    curator: "A ripple frozen mid-spread. Something passed through here once, and the stars are still running from it.",
  },
  {
    id: "greenPea", label: "Green Pea Galaxy", research: 130, scale: 0.7, color: 0x7dff8a,
    habitat: { void: 4, filament: 2, cluster: 0 },
    signature: "A tiny galaxy, impossibly bright — and green.",
    codex: "A small, compact galaxy forming stars so furiously that the glow of doubly-ionised oxygen makes it look green. Green Peas were spotted in 2007 by volunteers sorting images for the Galaxy Zoo project. They are rare nearby stand-ins for the galaxies that reionised the early universe, letting ionising light leak into intergalactic space. They favour quiet, low-density surroundings.",
    curator: "Found first by people who weren't astronomers — volunteers sorting pictures. Curiosity is a credential, warden.",
  },
];

export const WONDER_IDS = WONDER_KINDS.map((k) => k.id);
export const WONDER_COUNT = WONDER_KINDS.length;
const BY_ID = Object.fromEntries(WONDER_KINDS.map((k) => [k.id, k]));
export const wonderKind = (id) => BY_ID[id] ?? null;
export const isWonderClass = (objectClass) => !!BY_ID[objectClass];

// ---------------------------------------------------------------- placement
// (mirrored by backend utils/wonders.js - keep in lockstep)

const pickHabitat = (rng, webClass) => {
  const total = WONDER_KINDS.reduce((s, k) => s + (k.habitat[webClass] || 0), 0);
  let roll = rng() * total;
  for (const k of WONDER_KINDS) {
    roll -= k.habitat[webClass] || 0;
    if (roll < 0) return k.id;
  }
  // Float round-off on the last step: fall back to the last kind with weight.
  return [...WONDER_KINDS].reverse().find((k) => (k.habitat[webClass] || 0) > 0).id;
};

export const cellOf = (chunk) => Math.floor(chunk / WONDER_CELL_CHUNKS);

/**
 * The Wonder in a cell, or null. Deterministic in (seed, cell): the same
 * universe always hides the same marvels in the same places.
 *
 * Every rng() draw happens in a fixed order regardless of branch (the origin
 * cell consumes its presence roll and ignores it) so the server mirror can
 * reproduce the sequence exactly.
 */
export function wonderForCell(seed, cellX, cellY) {
  const rng = seedrandom(`${seed}#wonder#${cellX}:${cellY}`);
  const isOrigin = cellX === 0 && cellY === 0;
  const present = rng() < WONDER_CHANCE;
  if (!isOrigin && !present) return null;

  // Inset from the cell edges so neighbouring Wonders never sit side by side.
  // The origin's is pulled 3-5 chunks out: far enough to be a real hunt, close
  // enough that a first sweep from spawn always hears it.
  const [lo, hi] = isOrigin ? [3, 5] : [1, 6];
  const span = hi - lo + 1;
  const chunkX = cellX * WONDER_CELL_CHUNKS + lo + Math.floor(rng() * span);
  const chunkY = cellY * WONDER_CELL_CHUNKS + lo + Math.floor(rng() * span);
  const x = chunkX * CHUNK_SIZE + 150 + rng() * 700;
  const y = chunkY * CHUNK_SIZE + 150 + rng() * 700;
  const { webClass } = getChunkWeb(seed, chunkX, chunkY);
  const kind = pickHabitat(rng, webClass);
  const rotation = rng() * Math.PI * 2;
  const designation = 1000 + Math.floor(rng() * 9000);

  return {
    id: `won:${cellX}:${cellY}`,
    cellX, cellY, chunkX, chunkY, x, y, kind, webClass, rotation, designation,
  };
}

// Placement is pure, so cache it: the sweep and passive detection both walk
// a neighbourhood of cells every few hundred ms. Bounded so a very long
// flight can't grow it forever.
const cellCache = new Map();
const CELL_CACHE_MAX = 4096;
export function cachedWonder(seed, cellX, cellY) {
  const key = `${seed}|${cellX}:${cellY}`;
  if (cellCache.has(key)) return cellCache.get(key);
  if (cellCache.size >= CELL_CACHE_MAX) cellCache.clear();
  const w = wonderForCell(seed, cellX, cellY);
  cellCache.set(key, w);
  return w;
}

/** The renderable descriptor for a Wonder - same shape as objectGenerator's. */
export function wonderDescriptor(w) {
  const kind = BY_ID[w.kind];
  return {
    id: w.id,
    name: `EVW ${w.designation}`,
    category: "wonder",
    objectClass: w.kind,
    rarity: "legendary",
    research: kind.research,
    x: w.x,
    y: w.y,
    scale: kind.scale,
    rotation: w.rotation,
    alpha: 1,
    webClass: w.webClass,
  };
}

/** Wonder descriptors whose position falls in this chunk (zero or one). */
export function wondersInChunk(seed, chunkX, chunkY) {
  const w = cachedWonder(seed, cellOf(chunkX), cellOf(chunkY));
  return w && w.chunkX === chunkX && w.chunkY === chunkY ? [wonderDescriptor(w)] : [];
}

/**
 * The nearest Wonder within `range` of (x, y) that `isFound` hasn't excluded,
 * as { wonder, dist }, or null. Walks only the cells the range can reach.
 */
export function nearestWonder(seed, x, y, range, isFound = () => false) {
  const cellSpan = WONDER_CELL_CHUNKS * CHUNK_SIZE;
  const cx0 = Math.floor((x - range) / cellSpan);
  const cx1 = Math.floor((x + range) / cellSpan);
  const cy0 = Math.floor((y - range) / cellSpan);
  const cy1 = Math.floor((y + range) / cellSpan);

  let best = null;
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cy = cy0; cy <= cy1; cy++) {
      const w = cachedWonder(seed, cx, cy);
      if (!w || isFound(w.id)) continue;
      const dist = Math.hypot(w.x - x, w.y - y);
      if (dist <= range && (!best || dist < best.dist)) best = { wonder: w, dist };
    }
  }
  return best;
}

// ---------------------------------------------------------------- the sweep

export const bandFor = (dist) => BANDS.find((b) => dist < b.max) ?? BANDS[BANDS.length - 1];

/** Half-angle of the bearing uncertainty, in radians, at this distance. */
export function coneFor(dist, range = SWEEP_RANGE) {
  const t = Math.max(0, Math.min(1, dist / range));
  return ((CONE_MIN_DEG + (CONE_MAX_DEG - CONE_MIN_DEG) * t) * Math.PI) / 180;
}

/**
 * What one sweep tells you about a target: a band, and a bearing that is
 * deliberately WRONG by up to NOISE_FRACTION of the cone - the true direction
 * is always inside the wedge drawn, but the wedge's centre isn't it. That gap
 * is the hunt; it closes as you do.
 *
 * `rng` is injectable so the noise is testable.
 */
export function sweepReading(from, target, range = SWEEP_RANGE, rng = Math.random) {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const dist = Math.hypot(dx, dy);
  const trueAngle = Math.atan2(dy, dx);
  const cone = coneFor(dist, range);
  const angle = trueAngle + (rng() * 2 - 1) * cone * NOISE_FRACTION;
  return { dist, band: bandFor(dist), trueAngle, angle, cone };
}

/**
 * Warmer / colder against the previous sweep of the SAME target. The dead-band
 * scales with distance so drifting a few hundred units at the edge of range
 * doesn't flip-flop the readout.
 */
export function trendFor(prevDist, dist) {
  if (!Number.isFinite(prevDist)) return "new";
  const deadBand = Math.max(250, prevDist * 0.06);
  if (dist < prevDist - deadBand) return "warmer";
  if (dist > prevDist + deadBand) return "colder";
  return "steady";
}

/** Normalise an angle into [-PI, PI). */
export const wrapAngle = (a) => {
  const t = (a + Math.PI) % (Math.PI * 2);
  return (t < 0 ? t + Math.PI * 2 : t) - Math.PI;
};
