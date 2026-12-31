// src/components/game/ui/curatorSession.js
//
// What the Curator's Eye says only once per session (a page load), and
// waking it up. Shared by NarratorOverlay (moving again after dozing) and
// CuratorEye (a poke while it dozes).
import { applyAct } from '../curator/eyeMotion.js';
import { WAKE } from '../curator/lines.js';
import { narrateNow } from '../narrator.js';
import { playSfx } from '../audio.js';

export const session = { woke: false, stared: false, still: false };

/** Wake it up: the line the first time this session, a startle after that. */
export function wakeUp(brain, { reduced = false } = {}) {
  brain.stillReset = true;
  if (!session.woke && !brain.active) {
    session.woke = true;
    narrateNow(WAKE);
    return;
  }
  const sfx = applyAct(brain.eye, 'startle', { reduced });
  if (sfx) playSfx(sfx, { up: true });
}
