import { fireModeFor } from "../combat/combatModel.js";
import { advisorSignals } from "../scenes/universe/advisorSignals.js";

export class HUD {
  constructor(scene) {
    this.scene = scene;
    
    // Cache values to reduce calculations
    this.lastVelocity = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.lastBoostEnergy = 100;
    this.updateThreshold = 0.1;
    this.boostUpdateThreshold = 0.5;
  }

  update(player) {
    // Calculate velocity
    const vel = Math.sqrt(
      player.body.velocity.x ** 2 + player.body.velocity.y ** 2
    );
    
    if (Math.abs(vel - this.lastVelocity) > this.updateThreshold) {
      this.lastVelocity = vel;
    }

    // Get position
    const x = Math.floor(player.x);
    const y = Math.floor(player.y);
    
    if (x !== this.lastX || y !== this.lastY) {
      this.lastX = x;
      this.lastY = y;
    }

    // Get boost energy
    const boostEnergy = player.boostEnergy || 100;
    if (Math.abs(boostEnergy - this.lastBoostEnergy) > this.boostUpdateThreshold) {
      this.lastBoostEnergy = boostEnergy;
    }
  }

  getData() {
    return {
      velocity: this.lastVelocity,
      position: { x: this.lastX, y: this.lastY },
      boostEnergy: this.lastBoostEnergy,
      isBoosting: this.scene.player?.isBoosting || false,
      boostLocked: this.scene.player?.boostLocked || false,
      hull: Math.round(this.scene.player?.state?.health ?? 100),
      weapon: {
        heat: Math.round(this.scene.player?.weaponHeat ?? 0),
        locked: this.scene.player?.weaponLocked || false,
        // Which gun is live. Shields vs hull is the whole counterplay, so the
        // player must never have to guess which one they're holding.
        mode: fireModeFor(this.scene.combatSystem?.fireMode),
      },
      ability: this.scene.abilitySystem?.getHUD() ?? null,
      gamma: this.scene.gamma ?? 1,
      survey: this.scene.scanSystem?.getSurvey() ?? null,
      traversal: this.scene.gravitySlingSystem?.getTraversal() ?? null,
      surge: this.scene.surgeSystem?.getSurge() ?? null,
      // The Hunt: Deep Sweep state (SignalOverlay). Null off the galactic scale.
      signal: this.scene.signalSystem?.getSignal() ?? null,
      // Nearest rumour (RumourSystem): bearing to its circle, or null.
      lead: this.scene.rumourSystem?.getHud() ?? null,
      // Nearest legacy echo (EchoSystem): bearing to its circle, or null.
      echo: this.scene.echoSystem?.getHud() ?? null,
      // The large beat (SituationDirector): null almost always, and the most
      // important thing on screen when it isn't.
      situation: this.scene.situationDirector?.getSituation() ?? null,
      // The Life Comet (LifeCometSystem): null unless one is free or in tow.
      lifeComet: this.scene.lifeCometSystem?.getHud() ?? null,
      // Travel is the clock: mileage toward the next step, the galactic
      // position and epoch the reporter sends (UniverseScene.getTravel).
      travel: this.scene.getTravel?.() ?? null,
      // Where the Curator's Eye can look and beam, in viewport px
      // (systems/CuratorMarks.js).
      curatorMarks: this.scene.curatorMarks?.getMarks() ?? null,
      // A minigame owns the screen: the Curator steps aside.
      minigame: !!this.scene.inputSystem?.isMinigameActive,
      // A situation, a surge or a fresh hit: nothing new is taught now.
      curatorBusy: !!this.scene.isCuratorBusy?.(),
      // Where things are, for the Curator's advisor (cached for a second).
      advisor: advisorSignals(this.scene)
    };
  }

  destroy() {
    // No Phaser objects to destroy anymore
  }
}