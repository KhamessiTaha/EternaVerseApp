// src/pages/gameplay/resolveErrors.js
//
// What a failed resolve means for the client. A duplicate or a gone anomaly
// is already settled server-side: mark it resolved and say nothing. Anything
// else (a 5xx, a dropped connection) is worth another try.
export function classifyResolveError(status, body) {
  if (status === 409 || body?.duplicate) return "duplicate";
  if (status === 400) return "gone";
  return "retry";
}
