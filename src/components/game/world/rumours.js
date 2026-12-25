// src/components/game/world/rumours.js
//
// RUMOURS: leads on Wonders beyond the reach of a Deep Sweep.
//
// The sweep (systems/SignalSystem.js) is a close-range verb - it hears 16
// sectors out. Past that, the universe gave no reason to fly one way rather
// than another. A rumour is that reason: a fuzzy circle, two to five Wonder
// cells away, around a Wonder you haven't found, plus the Curator's word on
// what it sounds like and where it lives. Fly there, sweep, hunt.
//
// It is a LEAD, not a waypoint. The circle is ~7 sectors across and the Wonder
// sits anywhere in its inner two-thirds, so arriving only starts the hunt -
// the sweep still has to finish it. If this ever pins the exact spot, it's
// become the Locator.
//
// Rumours prefer the Wonders your collection wants (world/wonderSets.js
// kindWant): the kind that would finish your closest set most of all.
//
// Client-only and device-local (localStorage, like charted space): a rumour
// pays nothing by itself - every Wonder claim is still verified server-side.
import { CHUNK_SIZE } from "../constants.js";
import { WONDER_CELL_CHUNKS, cachedWonder } from "./wonders.js";
import { kindWant } from "./wonderSets.js";

/** Leads held at once. A full log means the next grant is skipped. */
export const RUMOUR_MAX = 3;
/** Radius of a lead's circle, world units. */
export const RUMOUR_RADIUS = 3500;
// The Wonder lies within this fraction of the radius from the circle's centre,
// so a sweep from anywhere on the circle's edge can hear it.
const FUZZ = 0.65;
// How far out, in Wonder cells (8 sectors each), Chebyshev distance.
const RING_MIN = 2;
const RING_MAX = 5;

const CELL_SPAN = WONDER_CELL_CHUNKS * CHUNK_SIZE;

/**
 * Pick a lead from `from`, or null if nothing unclaimed is in reach.
 *   found:   classes already collected (Set or array) - steers toward sets
 *   isTaken: (wonderId) => true for Wonders already found or already rumoured
 * `rng` is injectable for tests.
 */
export function pickRumour({ seed, from, found, isTaken = () => false, rng = Math.random }) {
  const pcx = Math.floor(from.x / CELL_SPAN);
  const pcy = Math.floor(from.y / CELL_SPAN);
  const want = kindWant(found);

  // Far ring first; if it's all taken, settle for the neighbouring cells.
  for (const ringMin of [RING_MIN, 1]) {
    const cands = [];
    let total = 0;
    for (let dx = -RING_MAX; dx <= RING_MAX; dx++) {
      for (let dy = -RING_MAX; dy <= RING_MAX; dy++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        if (ring < ringMin) continue;
        const w = cachedWonder(seed, pcx + dx, pcy + dy);
        if (!w || isTaken(w.id)) continue;
        // Nearer leads a little likelier: a lead you'll actually chase.
        const weight = (want[w.kind] ?? 1) * (ring <= 3 ? 1.5 : 1);
        cands.push([w, weight]);
        total += weight;
      }
    }
    if (!cands.length) continue;

    let roll = rng() * total;
    let w = cands[cands.length - 1][0];
    for (const [c, weight] of cands) {
      roll -= weight;
      if (roll < 0) { w = c; break; }
    }
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * FUZZ * RUMOUR_RADIUS;
    return {
      id: w.id,
      kind: w.kind,
      webClass: w.webClass,
      x: w.x + Math.cos(a) * d,
      y: w.y + Math.sin(a) * d,
      r: RUMOUR_RADIUS,
    };
  }
  return null;
}

// ---------------------------------------------------------------- reading

const COMPASS = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
export const compassOf = (angle) =>
  COMPASS[Math.round((((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

export const HABITAT_PHRASE = {
  void: "out in a void",
  filament: "along a filament",
  cluster: "deep in a cluster",
};

/** Where a lead is from here: compass, sectors to its centre, and whether you're inside it. */
export function bearingTo(from, lead) {
  const dx = lead.x - from.x;
  const dy = lead.y - from.y;
  const dist = Math.hypot(dx, dy);
  return {
    compass: compassOf(Math.atan2(dy, dx)),
    sectors: Math.max(0, Math.round(dist / CHUNK_SIZE)),
    dist,
    inside: dist <= lead.r,
  };
}

// ---------------------------------------------------------------- storage

const PREFIX = "ev:rumours:";
const ID_RE = /^won:-?\d+:-?\d+$/;

const validLead = (l) =>
  l && typeof l.id === "string" && ID_RE.test(l.id) && typeof l.kind === "string"
  && Number.isFinite(l.x) && Number.isFinite(l.y) && Number.isFinite(l.r) && l.r > 0;

/**
 * Per-universe lead log. `storage` injectable for tests; storage failures
 * (private mode, quota) leave leads working for the session.
 *
 * `fresh` is true when this universe has never had a log - the scene uses it
 * to hand an existing hunter their first lead once.
 */
export function createRumourStore(universeId, { storage = globalThis.localStorage } = {}) {
  const key = `${PREFIX}${universeId ?? "u"}`;
  let leads = [];
  let fresh = true;
  try {
    const raw = storage?.getItem(key);
    if (raw != null) {
      fresh = false;
      const parsed = JSON.parse(raw);
      leads = (Array.isArray(parsed?.leads) ? parsed.leads : []).filter(validLead).slice(0, RUMOUR_MAX);
    }
  } catch { leads = []; }

  const save = () => {
    fresh = false;
    try { storage?.setItem(key, JSON.stringify({ v: 1, leads })); } catch { /* session-only */ }
  };

  return {
    get fresh() { return fresh; },
    get full() { return leads.length >= RUMOUR_MAX; },
    list: () => leads.slice(),
    has: (id) => leads.some((l) => l.id === id),

    /** Add a lead. Returns false if the log is full, the lead is junk or a duplicate. */
    add(lead) {
      if (leads.length >= RUMOUR_MAX || !validLead(lead) || leads.some((l) => l.id === lead.id)) return false;
      leads = [...leads, { ...lead, arrived: false }];
      save();
      return true;
    },

    /** Drop a lead (its Wonder was found). Returns the lead, or null. */
    remove(id) {
      const lead = leads.find((l) => l.id === id) ?? null;
      if (lead) { leads = leads.filter((l) => l.id !== id); save(); }
      return lead;
    },

    /** Mark that the player has reached a lead's circle (so it's said once). */
    markArrived(id) {
      let changed = false;
      leads = leads.map((l) => (l.id === id && !l.arrived ? ((changed = true), { ...l, arrived: true }) : l));
      if (changed) save();
      return changed;
    },

    /** Persist an empty log, so `fresh` stays false next session. */
    touch: save,
  };
}
