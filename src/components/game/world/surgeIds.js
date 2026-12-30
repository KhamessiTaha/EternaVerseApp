// src/components/game/world/surgeIds.js
//
// Ids for surge tears (systems/SurgeSystem.js). They share the minor-anomaly
// id shape "chunkX:chunkY:index" so the server accepts them, but the index
// must be unique across SESSIONS: the server keeps every resolved minor id
// forever (resolvedMinorAnomalies) and the client preloads that list as
// "already resolved". The old index (900 + a counter that restarted on every
// page load) re-issued yesterday's ids, so new tears counted as sealed before
// you touched them and earned nothing when you did. Wall-clock milliseconds
// plus a per-spawn counter can't repeat, and sit far above any seeded index.

/** "cx:cy:<ms><seq>" - digits only, unique per spawn. */
export function surgeAnomalyId(chunkX, chunkY, nowMs = Date.now(), seq = 0) {
  const ms = Math.max(0, Math.floor(nowMs));
  const n = String(Math.abs(Math.floor(seq)) % 1000).padStart(3, "0");
  return `${chunkX}:${chunkY}:${ms}${n}`;
}
