// src/components/game/scenes/universe/firstLight.js
//
// UniverseScene, split by concern: First Light: the scripted tear by spawn that opens a new warden's first
// session (and the Genesis Directive's "Mend the tear" beat).
//
// Methods, not functions: UniverseScene mixes these onto its prototype, so
// `this` is the scene exactly as it was when they lived in the class body.
import { narrate, narrateOnce, pick, CURATOR } from "../../narrator.js";
import { markBeat } from "../../firstSession.js";
import { isTutorialDone, markTutorialDone } from "../../tutorialGate.js";


export const firstLightMethods = {
  // First Light (scripted opening): on a brand-new universe, plant a
  // guaranteed gentle anomaly right by spawn and cue the Curator to walk the
  // player through mending it. Runs once per universe (localStorage-gated).
  _firstLightKey() {
    return `eterna:firstlight:${this.universe?._id ?? this.universe?.id ?? "u"}`;
  },

  _armFirstLight() {
    const u = this.universe;
    if (!u) return;
    // The guided opening is a once-per-ACCOUNT tutorial, not a per-universe
    // one - a returning warden's fresh universes skip it (Replay in the menu).
    if (isTutorialDone()) return;
    const fresh = (u.discoveries?.length ?? 0) === 0 && !u.chosenCivId
      && (u.metrics?.playerInterventions ?? 0) === 0;
    let done = false;
    try { done = localStorage.getItem(this._firstLightKey()) === "done"; } catch { /* ignore */ }
    if (!fresh || done) return;

    this.firstLightId = "first-light"; // the server pays it once (sealedField)
    this.chunkSystem.forcedAnomaly = {
      chunkX: 0, chunkY: 0, x: 380, y: 300, id: this.firstLightId, severity: 1,
    };
    // Speak after the era greeting (2.5s) has had its moment.
    this.time.delayedCall(4200, () => narrateOnce("first-light-intro", CURATOR.firstLight.intro));
  },

  _completeFirstLight() {
    this.firstLightId = null;
    if (this.chunkSystem) this.chunkSystem.forcedAnomaly = null;
    try { localStorage.setItem(this._firstLightKey(), "done"); } catch { /* ignore */ }
    markTutorialDone(); // the account has now seen the guided opening
    markBeat('seal'); // Genesis Directive: the tear by spawn is mended
    this.time.delayedCall(1200, () => narrate(pick(CURATOR.firstLight.resolve)));
  },
};
