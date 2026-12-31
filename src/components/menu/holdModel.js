// src/components/menu/holdModel.js
//
// Press and hold to confirm - the only way to end or erase a universe. Two
// unbroken seconds; letting go early cancels; a held key's auto-repeat is
// ignored, so neither a stray Enter nor a stuck key can confirm by itself.
export function createHold({ durationMs = 2000 } = {}) {
  let start = null;
  let fired = false;
  return {
    press(now, { repeat = false } = {}) {
      if (repeat || start !== null) return;
      start = now;
      fired = false;
    },
    release() {
      start = null;
    },
    progress(now) {
      return start === null ? 0 : Math.min(1, Math.max(0, (now - start) / durationMs));
    },
    /** True exactly once, when the hold completes. */
    done(now) {
      if (start === null || fired || now - start < durationMs) return false;
      fired = true;
      start = null;
      return true;
    },
  };
}
