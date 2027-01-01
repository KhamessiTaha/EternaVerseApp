// src/components/game/world/surgeModel.js
//
// The pure part of surges on the client. The server owns every tear (see the
// backend's utils/surges.js); this decides which stored anomalies to show.
// Spec: docs/superpowers/specs/2027-01-01-anomalies-design.md

const due = (iso, nowMs) => iso != null && nowMs >= new Date(iso).getTime();

// Stored anomalies to show: unresolved, unexpired ones (the server drops
// expired tears on its next settle; the client doesn't wait for that), minus
// reserve tears until they are due AND their surge still has an unresolved
// live tear to escalate.
export function visibleStored(list, nowMs) {
  const open = (list || []).filter((a) => a && !a.resolved && !due(a.expiresAt, nowMs));
  const liveSurges = new Set(open.filter((a) => a.surgeId && !a.reserve).map((a) => a.surgeId));
  return open.filter((a) => {
    if (!a.reserve) return true;
    return due(a.revealAt, nowMs) && liveSurges.has(a.surgeId);
  });
}

// The server refused (a surge is still open, or the last one was under a
// minute ago): try again in 20 s.
export const surgeRefused = (nowMs) => nowMs + 20000;

// MIRROR of the backend's SURGE.COUNT_MIN / COUNT_MAX (utils/surges.js): the
// server clamps a requested size to this, so the client says the same number.
export const SURGE_COUNT = Object.freeze({ min: 3, max: 8 });
export const clampSurgeCount = (n) =>
  Math.max(SURGE_COUNT.min, Math.min(SURGE_COUNT.max, Math.floor(Number(n) || 0)));

// Where a surge stands: tears sealed, and tears still out there. A tear that
// is neither (expired, or its chunk unloaded) counts as neither.
export function tallySurge(ids, resolvedSet, presentSet) {
  let resolved = 0;
  let present = 0;
  for (const id of ids) {
    if (resolvedSet.has(id)) resolved += 1;
    else if (presentSet.has(id)) present += 1;
  }
  return { resolved, present };
}