// src/components/game/universeScope.js
//
// Which universe the per-universe stores belong to right now. One world at a
// time: the Long Directive, the opened-panel markers and the lit spectrum
// lines start over with every universe, so their keys carry its id. The game
// page sets it on mount (PhaserGame) and clears it on the way out; stores read
// it through scopedKey() so their callers don't need the id threaded in.
let current = null;

export function setCurrentUniverse(id) {
  current = id ? String(id) : null;
}

export function currentUniverseId() {
  return current;
}

/** `${base}:${id}` while a universe is open, else `base`. */
export function scopedKey(base) {
  return current ? `${base}:${current}` : base;
}