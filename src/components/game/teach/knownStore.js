// Which hidden systems a Curator moment has taught this player, and which lines
// are lit in each universe. One world at a time: the TAUGHT record is the
// Warden's (account-wide like the tutorial gate, keyed per signed-in user) - a
// moment plays once, ever. The LIT record is the universe's (ev:lit:<id>): every
// universe starts dark again, and a line already taught lights silently the
// first time it is used there (teach/runner.js). Both device-local. Every
// failure reads as "nothing" and never throws.
import { userScopedKey } from "../tutorialGate.js";

const BASE = "ev:known";

const read = (storage) => {
  try {
    const list = JSON.parse(storage?.getItem(userScopedKey(BASE, storage)) ?? "[]");
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

export function getTaught(storage = globalThis.localStorage) {
  return read(storage);
}

export function markTaught(id, storage = globalThis.localStorage) {
  const list = read(storage);
  if (list.includes(id)) return;
  try {
    storage?.setItem(userScopedKey(BASE, storage), JSON.stringify([...list, id]));
  } catch {
    // Private mode or a full disk: the line simply lights again next session.
  }
}

export function resetTaught(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(userScopedKey(BASE, storage));
  } catch {
    // As above.
  }
}

const LIT = "ev:lit:";

/** The lines lit in universe `universeId` (beyond the always-known six). */
export function getLit(universeId, storage = globalThis.localStorage) {
  if (!universeId) return [];
  try {
    const list = JSON.parse(storage?.getItem(LIT + universeId) ?? "[]");
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markLit(universeId, id, storage = globalThis.localStorage) {
  if (!universeId) return;
  const list = getLit(universeId, storage);
  if (list.includes(id)) return;
  try {
    storage?.setItem(LIT + universeId, JSON.stringify([...list, id]));
  } catch {
    // As above: it lights again from its trigger next time.
  }
}

export function clearLit(universeId, storage = globalThis.localStorage) {
  try {
    storage?.removeItem(LIT + universeId);
  } catch {
    // As above.
  }
}