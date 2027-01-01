// src/components/game/minigames/hostMath.js
//
// The pure half of the minigame host (scenes/SimMiniGameScene.js): fitting the
// 1280x720 logical stage into any window, clamping frame time, and mapping the
// games' sound names onto audio.js. Kept Phaser-free so node can test it.
import { W, H } from "./kit.js";

export const READY_S = 1.9;       // the ready card
export const READY_SKIP_S = 0.3;  // any key skips it after this
export const END_HOLD_S = 0.55;   // the last frame lingers before the result card
const MAX_DT = 0.04;

export function fitLogical(w, h) {
  const s = Math.max(1e-3, Math.min(w / W, h / H)) || 1e-3;
  return { s, ox: (w - W * s) / 2, oy: (h - H * s) / 2 };
}

// A long frame (hidden tab, GC pause) is played as one short step rather than
// skipping the game forward past a loss.
export function stepDt(ms) {
  const dt = ms / 1000;
  if (!(dt > 0)) return 0;
  return Math.min(MAX_DT, dt);
}

export function toLogical(px, py, fit) {
  return { x: (px - fit.ox) / fit.s, y: (py - fit.oy) / fit.s };
}

// win and lose are null: MiniGameScene.finishGame plays those itself.
export function sfxKey(name) {
  if (name === "win" || name === "lose") return null;
  if (name === "miss") return "minigameMiss";
  return `mg${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}
