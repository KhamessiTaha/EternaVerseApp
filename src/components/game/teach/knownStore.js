// Which hidden systems a Curator moment has taught this player. Account-wide
// like the tutorial gate (keyed per signed-in user), device-local like the
// opened record. Every failure reads as "nothing taught" and never throws.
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
