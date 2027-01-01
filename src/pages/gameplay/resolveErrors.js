// src/pages/gameplay/resolveErrors.js
//
// What a failed resolve means for the client. A duplicate or a gone anomaly
// is already settled server-side: mark it resolved and say nothing. Any other
// 4xx is a refusal (signed out, no such universe) that asking again won't
// change. Anything else (a 5xx, a timeout, a dropped connection, the idle
// database waking up) is worth another try: the player already won the game.
export function classifyResolveError(status, body) {
  if (status === 409 || body?.duplicate) return "duplicate";
  if (status === 400) return "gone";
  if (status === 408 || status === 429) return "retry";
  if (status >= 400 && status < 500) return "rejected";
  return "retry";
}

// Waits before each retry of a seal, about two minutes in all. Re-sends are
// harmless: the server answers a repeat with a duplicate.
export const SEAL_RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000];

/** Milliseconds to wait after the `failures`-th failed try, or null to give up. */
export function sealRetryDelay(failures) {
  return SEAL_RETRY_DELAYS[failures - 1] ?? null;
}
