// src/components/game/world/chartedStore.js
//
// A map that remembers (The Hunt). Before this, the full map showed only the
// 5x5 chunks currently loaded: fly away and everywhere you had been was blank
// again. An exploration game needs the opposite - the record of where you've
// been is half of what pulls you toward where you haven't.
//
// Galactic-scale chunks only, per universe, in localStorage (device-local,
// like The Self). Writes are throttled; the set is capped so a marathon
// flight can't grow storage without bound.
const PREFIX = "ev:charted:";
export const CHARTED_MAX = 50000;
const FLUSH_EVERY_MS = 4000;

const keyOf = (cx, cy) => `${cx}:${cy}`;

export const encodeCharted = (set) => [...set].join(";");

export function decodeCharted(str) {
  const out = new Set();
  if (typeof str !== "string" || !str) return out;
  for (const k of str.split(";")) {
    if (/^-?\d+:-?\d+$/.test(k)) out.add(k);
    if (out.size >= CHARTED_MAX) break;
  }
  return out;
}

/**
 * `storage` and `now` are injectable for tests; in the game they default to
 * localStorage and Date.now. Any storage failure (private mode, quota) leaves
 * charting working for the session - it just won't persist.
 */
export function createChartedStore(universeId, { storage = globalThis.localStorage, now = () => Date.now() } = {}) {
  const key = `${PREFIX}${universeId ?? "u"}`;
  let set;
  try { set = decodeCharted(storage?.getItem(key)); } catch { set = new Set(); }
  let dirty = false;
  let lastFlush = now();

  const flush = () => {
    if (!dirty) return;
    dirty = false;
    lastFlush = now();
    try { storage?.setItem(key, encodeCharted(set)); } catch { /* session-only */ }
  };

  return {
    has: (cx, cy) => set.has(keyOf(cx, cy)),

    /** Chart a chunk. Returns true if it was newly charted. */
    add(cx, cy) {
      const k = keyOf(cx, cy);
      if (set.has(k) || set.size >= CHARTED_MAX) return false;
      set.add(k);
      dirty = true;
      if (now() - lastFlush >= FLUSH_EVERY_MS) flush();
      return true;
    },

    get size() { return set.size; },

    /** Charted chunks inside the square of radius r around (cx, cy), as [x, y] pairs. */
    inRadius(cx, cy, r) {
      const out = [];
      for (let x = cx - r; x <= cx + r; x++) {
        for (let y = cy - r; y <= cy + r; y++) {
          if (set.has(keyOf(x, y))) out.push([x, y]);
        }
      }
      return out;
    },

    flush,
  };
}
