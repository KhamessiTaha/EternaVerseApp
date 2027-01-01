// src/components/game/scenes/universe/minigameFlow.js
//
// UniverseScene, split by concern: Anomaly containment minigames: what happens when one is won, lost or
// abandoned, and the tear closing in the world.
//
// Methods, not functions: UniverseScene mixes these onto its prototype, so
// `this` is the scene exactly as it was when they lived in the class body.
import { dropSalvage } from "../../world/salvageDrop.js";
import { narrate, narrateOnce, pick, CURATOR, curatorReact, hasCuratorFlag, setCuratorFlag } from "../../narrator.js";
import { markBeat } from "../../firstSession.js";
import { dlog } from "../../../../devLog.js";


export const minigameFlowMethods = {
  /**
   * The Curator keeps count of the games: a first of its kind, a run of
   * seals (3 and 6 in a row this session), a perfect grade, a slip. One
   * reaction per game, the rarest first.
   */
  _curatorOnGame(anomaly, result) {
    const won = !!result.impact?.anomalyResolved;
    this._sealStreak = won ? (this._sealStreak || 0) + 1 : 0;
    if (won) curatorReact("seal");
    const firstOfKind = anomaly.type && !hasCuratorFlag(`game:${anomaly.type}`);
    if (firstOfKind) setCuratorFlag(`game:${anomaly.type}`);
    if (anomaly.id === this.firstLightId) return; // First Light has its own lines
    if (firstOfKind) curatorReact("firstGame");
    else if (this._sealStreak === 3 || this._sealStreak === 6) curatorReact("sealStreak", { n: this._sealStreak });
    else if (won && result.grade === "S") curatorReact("perfectGame");
    else if (!won) curatorReact("failedGame");
  },

  handleMinigameComplete(data) {
    const { anomaly, result } = data;

    dlog(`✅ Minigame completed: ${result.status}`);
    dlog(`   Score: ${result.score}`);
    dlog(`   Accuracy: ${result.accuracy}%`);
    dlog(`   Anomaly object:`, anomaly);
    dlog(`   Impact: ${JSON.stringify(result.impact)}`);

    // Validate anomaly object has required fields
    if (!anomaly || typeof anomaly !== 'object') {
      console.error('❌ Invalid anomaly object - not an object:', anomaly);
      return;
    }

    if (!anomaly.id) {
      console.error('❌ Invalid anomaly object - missing id field:', anomaly);
      return;
    }

    // First Light cannot be failed: a botched first attempt is forgiven so
    // the authored opening always resolves and feels good.
    if (!result.impact.anomalyResolved && anomaly.id === this.firstLightId) {
      result.impact.anomalyResolved = true;
      narrate(pick(CURATOR.firstLight.forgive));
    }

    this._curatorOnGame(anomaly, result);

    // Mastery pays in salvage too. Dropped into the world at the anomaly
    // rather than granted as a number, so a clean containment leaves
    // something you have to fly through to collect - the reward is also a
    // reason to stay where the action was.
    const motes = result.impact?.salvageMotes || 0;
    if (motes > 0 && Number.isFinite(anomaly.x) && Number.isFinite(anomaly.y)) {
      dropSalvage(this, anomaly.x, anomaly.y, motes);
    }

    // Only notify if the minigame was won (anomalyResolved = true)
    if (result.impact.anomalyResolved) {
      dlog(`✓ Game result was successful, calling anomaly resolution handler`);
      if (anomaly.id === this.firstLightId) this._completeFirstLight();
      else narrateOnce('first-resolve', pick(CURATOR.firstResolve));
      markBeat('seal'); // any mended tear teaches the verb

      // Trigger destruction animation and visual effects
      this.playAnomalyDestructionEffect(anomaly);
      
      if (this.onAnomalyResolved) {
        const anomalyToResolve = {
          id: anomaly.id,
          type: anomaly.type,
          location: anomaly.location,
          severity: anomaly.severity,
          gameResult: result
        };
        dlog(`✓ Passing anomaly to resolution handler:`, anomalyToResolve);
        this.onAnomalyResolved(anomalyToResolve);
      }
    } else {
      dlog(`⚠️ Game result was not successful (${result.status}) - no backend resolution attempted`);
    }
  },

  playAnomalyDestructionEffect(anomaly) {
    try {
      const visual = this.anomalySystem.visualFor(anomaly.id, this.chunkSystem.loadedChunks);

      if (!visual) {
        console.warn('⚠️ Could not find visual anomaly for destruction effect:', anomaly.id);
        return;
      }

      // Use location coordinates (guaranteed to exist)
      const x = anomaly.location?.x || visual.x;
      const y = anomaly.location?.y || visual.y;

      if (typeof x !== 'number' || typeof y !== 'number') {
        console.warn('⚠️ Invalid anomaly coordinates:', { x, y });
        return;
      }

      dlog(`🎆 Playing anomaly destruction effect at (${x.toFixed(0)}, ${y.toFixed(0)})`);

      // Cinematic containment-collapse burst (the blast booms and shakes by
      // itself, graphics/ExplosionFx.js) - visual.color was captured at creation time, more
      // reliable than re-deriving it from anomaly.type here.
      this.anomalySystem.playResolutionEffect(x, y, visual.color, anomaly.severity ?? visual.severity);

      // Destroy the visual anomaly
      this.anomalySystem.destroyAnomalyVisual(visual);

      // A stored (awake) anomaly leaves the roster; a field one stays in its
      // chunk, marked resolved (the server's sealedField keeps it sealed).
      if (visual.awake) {
        this.anomalySystem.stored.delete(anomaly.id);
      } else {
        visual.resolved = true;
      }
      this.anomalySystem.resolvedAnomalies.add(anomaly.id);

      // Update stats
      this.setStats?.((prev) => ({
        ...prev,
        resolved: (prev.resolved || 0) + 1,
      }));

      dlog(`✓ Anomaly destruction complete: ${anomaly.id}`);

    } catch (err) {
      console.error('❌ Error playing anomaly destruction effect:', err);
    }
  },

  handleMinigameAbort(data) {
    const { anomaly } = data;
    dlog(`⚠️ Minigame aborted for ${anomaly.type}`);
  },
};
