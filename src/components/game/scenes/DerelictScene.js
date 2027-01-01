// src/components/game/scenes/DerelictScene.js
//
// Inside a derelict (lore/derelictInterior.js), on the minigame host: the
// same canvas, input, header, Air meter and ready card, but no grade. It
// leaves through the airlock (or the tether) and hands what you found back to
// CosmicEventSystem through data.onExit.
// Launched with { def: makeDerelictGame(lore), anomaly: { severity }, onExit }.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
import { SimMiniGameScene } from "./SimMiniGameScene.js";

const NOTHING = { crates: 0, logsRead: [], blackBox: false, exited: false };

export class DerelictScene extends SimMiniGameScene {
  constructor() {
    super("DerelictScene", null);
  }

  init(data) {
    super.init(data);
    this.def = data.def;
    this.onExit = data.onExit;
    this._left = false;
  }

  // The host calls this a beat after the interior ends (won or lost).
  _finish() {
    this.finished = true;
    this._leave(this.g.result());
  }

  // Esc: the tether hauls you out. You keep what's in your pockets; the black
  // box is too heavy to come with you.
  abortGame() {
    const r = this.g?.result?.() ?? NOTHING;
    this._leave({ ...r, blackBox: false, exited: false });
  }

  _leave(result) {
    if (this._left) return;
    this._left = true;
    try {
      this.onExit?.(result);
    } finally {
      this.scene.stop();
      this.scene.resume("UniverseScene");
    }
  }
}

export default DerelictScene;
