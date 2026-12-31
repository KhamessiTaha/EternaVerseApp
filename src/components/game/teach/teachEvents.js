// A tiny bus for the moments the HUD feed can't see: a harvest landed, a choice
// moved the Self. Emitted by the page hooks, heard by useTeaching.
const listeners = new Set();

/** @param {"harvest" | "self"} kind  @param {object} data e.g. { source } or { why } */
export function emitTeach(kind, data = {}) {
  const event = { kind, ...data };
  for (const fn of [...listeners]) {
    try { fn(event); } catch { /* a broken listener never breaks the game */ }
  }
}

export function onTeach(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
