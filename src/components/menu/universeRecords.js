// src/components/menu/universeRecords.js
//
// The device-local records that belong to one universe, and their cleanup.
// When a universe is erased its records go with it; on every menu load,
// records of universes that no longer exist are swept (left by an erase on
// another device, or by the pre-one-world multiverse). Account records - the
// Self, what the Curator taught you (ev:known), its memory of you, settings,
// minigame bests - are never touched. Never throws.
export const PER_UNIVERSE_PREFIXES = [
  "ev:charted:", "ev:rumours:", "ev:travel:", "ev:directives:", "ev:opened:", "ev:lit:",
  // Older keys, same shape: the first-session checklist and the first-light marker.
  "eterna:genesis:", "eterna:firstlight:",
];

// Before one world, the opened markers were one account-wide key.
const LEGACY_KEYS = ["ev:opened"];

function keysOf(storage) {
  try {
    const out = [];
    for (let i = 0; i < storage.length; i++) out.push(storage.key(i));
    return out.filter((k) => typeof k === "string");
  } catch {
    return [];
  }
}

const universeOf = (key) => {
  const prefix = PER_UNIVERSE_PREFIXES.find((p) => key.startsWith(p));
  return prefix ? key.slice(prefix.length) : null;
};

function removeAll(storage, keys) {
  let n = 0;
  for (const k of keys) {
    try { storage.removeItem(k); n++; } catch { /* leave it */ }
  }
  return n;
}

/** Remove every record of universe `id`. Returns how many keys went. */
export function eraseUniverseRecords(id, storage = globalThis.localStorage) {
  if (!storage || !id) return 0;
  return removeAll(storage, keysOf(storage).filter((k) => universeOf(k) === String(id)));
}

// The device's one full sweep (the pre-one-world records), and per account
// the universe ids it has had on this device.
const SWEPT = "ev:records:one-world";
const OWNED = "ev:owned:";

function ownedBy(storage, owner) {
  if (!owner) return new Set();
  try {
    const list = JSON.parse(storage.getItem(OWNED + owner) ?? "[]");
    return new Set(Array.isArray(list) ? list.map(String) : []);
  } catch {
    return new Set();
  }
}

/**
 * Remove the per-universe records that are no longer `currentId` (null: none
 * is). The first sweep on a device takes every one (the pre-one-world
 * multiverse); after that, only universes this `owner` (the account) has had
 * here - another account on the same device keeps its universe's records.
 */
export function sweepForeignRecords(currentId, storage = globalThis.localStorage, { owner = null } = {}) {
  if (!storage) return 0;
  const keep = currentId ? String(currentId) : null;
  let first = false;
  try { first = !storage.getItem(SWEPT); } catch { /* unreadable: sweep only what is known */ }
  const mine = ownedBy(storage, owner);
  const n = removeAll(storage, keysOf(storage).filter((k) => {
    if (LEGACY_KEYS.includes(k)) return true;
    const id = universeOf(k);
    if (id === null || id === keep) return false;
    return first || mine.has(id);
  }));
  try {
    storage.setItem(SWEPT, "1");
    if (owner) storage.setItem(OWNED + owner, JSON.stringify(keep ? [keep] : []));
  } catch { /* leave it */ }
  return n;
}