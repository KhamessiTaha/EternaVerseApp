// src/components/game/scenes/universe/devActions.js
//
// UniverseScene, split by concern: The admin dev console's actions (PhaserGame's DevPanel).
//
// Methods, not functions: UniverseScene mixes these onto its prototype, so
// `this` is the scene exactly as it was when they lived in the class body.
import Phaser from "phaser";
import { getLoadoutLocal, setLoadoutLocal } from "../../loadoutStore.js";
import { HULL_CATALOG } from "../../content/hullCatalog.js";


export const devActionsMethods = {
  /**
   * Session-local dev-console actions (DevPanel). Lives ON the scene so
   * the React side needs exactly one call with no per-action logic -
   * returns true/false so failures surface in the panel instead of
   * vanishing into an optional-chain.
   */
  devAction(action) {
    if (!this.player) return false;

    // Dev-only: launch any anomaly minigame directly at a chosen severity,
    // for feel/difficulty testing without hunting a matching anomaly. The
    // fake anomaly has no id, so handleMinigameComplete no-ops (no server
    // resolve, no reward) - purely a mechanic playground.
    if (action.startsWith('launch-minigame:')) {
      const [, sceneKey, sevStr] = action.split(':');
      const severity = Phaser.Math.Clamp(Number(sevStr) || 3, 1, 5);
      this.events.emit('minigame:start', { anomaly: { severity } });
      this.scene.launch(sceneKey, { anomaly: { severity, category: 'dev' } });
      return true;
    }

    // Force a scheduled SITUATION now. The real cadence is 7 minutes to the
    // first and 15-20 between, which is not a testing loop.
    if (action.startsWith('force-situation:')) {
      const kind = action.slice('force-situation:'.length);
      return this.situationDirector?.forceSituation?.(kind) ?? false;
    }

    // Force a cosmic event now. The kilonova especially is otherwise close
    // to untestable: it needs metallicity >= 0.3 AND wins a 12% roll on a
    // 70-130s timer, so a fresh universe can never show you one.
    if (action.startsWith('force-event:')) {
      const kind = action.slice('force-event:'.length);
      this.cosmicEventSystem?.clear();
      return !!this.cosmicEventSystem?.forceEvent?.(kind);
    }

    // Go straight inside a derelict: spawn one alongside, already docked.
    if (action === 'board-derelict') {
      const events = this.cosmicEventSystem;
      if (!events) return false;
      events.clear();
      if (!events.forceEvent('derelict')) return false;
      const e = events.active;
      e.x = this.player.x + 80;
      e.y = this.player.y;
      e.docked = true;
      e.progress = e.needed;
      return events.board();
    }

    switch (action) {
      case 'damage-hull': {
        const remaining = this.player.takeDamage(50);
        if (remaining <= 0) this.handleShipDestroyed();
        return true;
      }
      case 'destroy-ship':
        this.player.takeDamage(1000);
        this.handleShipDestroyed();
        return true;
      case 'repair-hull':
        this.player.heal(100);
        return true;
      case 'cycle-hull': {
        // Session-only: writes the local store this scene polls each
        // frame - never the server, so real unlocks stay authoritative
        const { hull, shipColor } = getLoadoutLocal();
        const idx = HULL_CATALOG.findIndex((h) => h.id === hull);
        setLoadoutLocal(HULL_CATALOG[(idx + 1) % HULL_CATALOG.length].id, shipColor);
        return true;
      }
      default:
        return false;
    }
  },
};
