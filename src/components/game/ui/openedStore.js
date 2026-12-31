// src/components/game/ui/openedStore.js
//
// Which panels this player has opened in THIS universe, so the pause menu can
// mark the rest "new" - the systems players miss are the ones they never
// opened. Per universe (universeScope.js): one world at a time.
// A JSON array of panel ids under one localStorage key. Every failure
// (no storage, storage that throws, corrupt JSON) reads as "nothing opened"
// and never throws: a missing marker must never cost the player the menu.
import { scopedKey } from '../universeScope.js';

const BASE = 'ev:opened';

const read = (storage) => {
  try {
    const list = JSON.parse(storage?.getItem(scopedKey(BASE)) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export function hasOpened(id, storage = globalThis.localStorage) {
  return read(storage).includes(id);
}

export function markOpened(id, storage = globalThis.localStorage) {
  const list = read(storage);
  if (list.includes(id)) return;
  try {
    storage?.setItem(scopedKey(BASE), JSON.stringify([...list, id]));
  } catch {
    // Private mode or a full disk: the marker just stays.
  }
}

export function resetOpened(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(scopedKey(BASE));
  } catch {
    // As above.
  }
}
