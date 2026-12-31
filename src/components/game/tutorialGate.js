// src/components/game/tutorialGate.js
//
// The guided opening (First Light anomaly + Genesis Directive checklist) is a
// TUTORIAL - it should run once for a new player, not on every new universe.
// This gates it per ACCOUNT (keyed by the signed-in user id, falling back to a
// browser-global key), so a returning warden's fresh universes skip the hand-
// holding. A "Replay Tutorial" menu action resets it.
const base = "eterna:tutorial";

/** `base` keyed to the signed-in user, or `base:local` when there is none. */
export function userScopedKey(key, storage = globalThis.localStorage) {
  try {
    const u = JSON.parse(storage?.getItem("user") || "null");
    const id = u?.userId || u?._id || u?.id;
    return id ? `${key}:${id}` : `${key}:local`;
  } catch {
    return `${key}:local`;
  }
}

const userKey = () => userScopedKey(base);

export function isTutorialDone() {
  try {
    return localStorage.getItem(userKey()) === "done";
  } catch {
    return false;
  }
}

export function markTutorialDone() {
  try {
    localStorage.setItem(userKey(), "done");
  } catch {
    /* private mode - tutorial just won't be remembered as complete */
  }
}

export function resetTutorial() {
  try {
    localStorage.removeItem(userKey());
  } catch {
    /* ignore */
  }
}
