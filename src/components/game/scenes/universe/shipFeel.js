// src/components/game/scenes/universe/shipFeel.js
//
// UniverseScene, split by concern: Per-frame ship juice: banking, thrusters, boost trails and camera shake.
//
// Methods, not functions: UniverseScene mixes these onto its prototype, so
// `this` is the scene exactly as it was when they lived in the class body.
import Phaser from "phaser";
import { lerpFactorByDelta } from "../../utils";
import { getSettings } from "../../settings.js";


export const shipFeelMethods = {
  applyBanking(delta) {
    // Bank based on how much the ship is drifting sideways relative to its
    // OWN facing, not raw world-space X velocity - using world-space vx
    // meant flying diagonally (which naturally has a nonzero world vx even
    // with zero rotation input) produced a phantom tilt unrelated to
    // actual turning or strafing.
    const { x: vx, y: vy } = this.player.body.velocity;
    const forwardAngle = this.player.rotation - Math.PI / 2;
    const rightAngle = forwardAngle + Math.PI / 2;
    const lateralVelocity = vx * Math.cos(rightAngle) + vy * Math.sin(rightAngle);

    const velocityBank = Phaser.Math.Clamp(lateralVelocity / 500, -0.25, 0.25);
    const rotationBank = this.inputSystem.rotationVelocity * 2;
    const totalBank = velocityBank + rotationBank;

    this.player.rotation += totalBank * lerpFactorByDelta(0.015, delta);
  },

  updatePlayerThrusters(delta) {
    const speed = this.player.body.velocity.length();
    const isBoosting = this.player.isBoosting;

    // Kept in sync with PlayerObject's constructor scale (0.105) - see
    // its comment for why 256px hull canvases land here.
    const baseScale = 0.105;
    const speedScale = speed > 50 ? 0.115 : baseScale;
    const boostScale = isBoosting ? 0.13 : speedScale;

    const s = Phaser.Math.Linear(this.player.scaleX, boostScale, lerpFactorByDelta(0.15, delta));

    // Length contraction for EVERY hull: scaleY = s / gamma, the real
    // Lorentz factor (computed once per frame in update()). Subtle at
    // cruise (~2% at 600 u/s), dramatic on a boosted Tachyon (~40%).
    this.player.setScale(s, s / (this.gamma || 1));

    if (isBoosting) {
      this.cameraShakeIntensity = Phaser.Math.Linear(
        this.cameraShakeIntensity,
        0.0008,
        lerpFactorByDelta(0.2, delta)
      );
    } else {
      this.cameraShakeIntensity = Phaser.Math.Linear(
        this.cameraShakeIntensity,
        0,
        lerpFactorByDelta(0.1, delta)
      );
    }
  },

  updateBoostEffects(delta) {
    const isBoosting = this.player.isBoosting;
    const targetGlow = isBoosting ? 1.5 : 0;

    this.playerState.boostGlow = Phaser.Math.Linear(
      this.playerState.boostGlow,
      targetGlow,
      lerpFactorByDelta(0.2, delta)
    );

    this.boostLight.setIntensity(this.playerState.boostGlow);

    const mainLightIntensity = isBoosting ? 3.0 : 2.5;
    this.playerLight.setIntensity(
      Phaser.Math.Linear(
        this.playerLight.intensity,
        mainLightIntensity,
        lerpFactorByDelta(0.1, delta)
      )
    );
  },

  updateCameraShake() {
    if (this.cameraShakeIntensity > 0.0001 && getSettings().cameraShake) {
      this.cameras.main.shake(16, this.cameraShakeIntensity);
    }
  },
};
