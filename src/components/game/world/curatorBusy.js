// src/components/game/world/curatorBusy.js
//
// When the Curator holds its questions and teaching moments: during a
// situation, a surge, or the first HIT_QUIET_MS after the player is hit.
export const HIT_QUIET_MS = 10000;

// surge is SurgeSystem.getSurge(), which is always an object ({ active: false }
// between surges), so read its `active` flag, never the object itself.
export function curatorBusy({ situationActive, surge, now, lastHitAt }) {
  return Boolean(situationActive) || Boolean(surge?.active)
    || now - (lastHitAt ?? -1e9) < HIT_QUIET_MS;
}
