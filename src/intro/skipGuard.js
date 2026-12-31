// src/intro/skipGuard.js - any key or button skips the intro, once.
//
// While the intro is up it owns every key and pointer event (the overlay
// listens in the capture phase), so the Enter that skips it can't also
// press a button on the main menu beneath, and neither can the keyup, the
// click or a held key's repeats that follow.

const SKIPS = new Set(["keydown", "pointerdown", "mousedown"]);

export function createSkipGuard(onSkip) {
  let skipped = false;
  return {
    handle(event) {
      event.preventDefault?.();
      event.stopPropagation?.();
      event.stopImmediatePropagation?.();
      if (!skipped && SKIPS.has(event.type)) {
        skipped = true;
        onSkip();
      }
    },
    get skipped() {
      return skipped;
    },
  };
}
