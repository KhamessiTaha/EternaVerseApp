// src/components/game/world/travelStore.js
//
// The mileage counter's local record, per universe: { total, position, epoch }.
// It outlives a tab closed mid-flight, before the last report reached the
// server - the next session resumes from whichever of the two remembers more
// (travelOdometer.startTotal / resumePosition). Writes are throttled; storage
// failures (private mode, quota) leave the counter working for the session.
const PREFIX = "ev:travel:";
const SAVE_EVERY_MS = 2000;

const finite = (n) => typeof n === "number" && Number.isFinite(n);

function decode(str) {
  try {
    const r = JSON.parse(str);
    if (!finite(r?.total) || r.total < 0 || !finite(r.position?.x) || !finite(r.position?.y)) return null;
    return { total: r.total, position: { x: r.position.x, y: r.position.y }, epoch: finite(r.epoch) ? r.epoch : 0 };
  } catch {
    return null;
  }
}

export function createTravelStore(universeId, { storage = globalThis.localStorage, now = () => Date.now() } = {}) {
  const key = `${PREFIX}${universeId ?? "u"}`;
  let pending = null;
  let lastWrite = -Infinity;

  const write = (record) => {
    lastWrite = now();
    try { storage?.setItem(key, JSON.stringify(record)); } catch { /* session-only */ }
  };

  return {
    load() {
      try {
        const raw = storage?.getItem(key);
        return raw == null ? null : decode(raw);
      } catch {
        return null;
      }
    },

    save(record) {
      if (now() - lastWrite >= SAVE_EVERY_MS) {
        pending = null;
        write(record);
      } else {
        pending = record;
      }
    },

    flush() {
      if (!pending) return;
      const record = pending;
      pending = null;
      write(record);
    },
  };
}
