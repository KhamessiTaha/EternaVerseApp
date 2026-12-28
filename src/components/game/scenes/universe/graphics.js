// src/components/game/scenes/universe/graphics.js
//
// UniverseScene, split by concern: Graphics settings applied to a live scene: post-processing and quality.
//
// Methods, not functions: UniverseScene mixes these onto its prototype, so
// `this` is the scene exactly as it was when they lived in the class body.
import { getSettings } from "../../settings.js";


export const graphicsMethods = {
  /**
   * (Re)apply camera post-processing from settings. WebGL only - postFX
   * is undefined under Canvas, and everything must fail soft.
   */
  applyPostFX() {
    const cam = this.cameras.main;
    if (!cam.postFX) return;
    try {
      cam.postFX.clear();
      if (getSettings().postFx) {
        // color, offsetX, offsetY, blurStrength, strength, steps
        cam.postFX.addBloom(0xffffff, 1, 1, 0.9, 1.15, 6);
        // x, y, radius, strength
        cam.postFX.addVignette(0.5, 0.5, 0.92, 0.32);
      }
    } catch (err) {
      console.warn("PostFX unavailable:", err.message);
    }
  },

  applyGraphicsQuality() {
    const quality = getSettings().graphicsQuality || 'high';
    this.graphicsQuality = quality;
    this.graphicsQualityLow = quality === 'low';
    this.graphicsQualityMedium = quality === 'medium';
    this.graphicsQualityHigh = quality === 'high';

    if (this.graphicsQualityLow) {
      if (this.lights.active) {
        this.lights.disable();
      }
    } else {
      if (!this.lights.active) {
        this.lights.enable().setAmbientColor(0x0a0a0a);
      }
    }

    if (this.playerLight) {
      const intensity = this.graphicsQualityHigh ? 2.5 : 1.6;
      this.playerLight.setIntensity(intensity);
    }
    if (this.boostLight) {
      const baseBoost = this.graphicsQualityHigh ? 1 : 0.7;
      this.boostLight.setIntensity(baseBoost);
    }

    this.backgroundSystem?.configureQuality(quality);
    // Low: static textures only. Medium/high: baked looks at 128/256 px.
    this.objectBaker?.setQuality(quality);
  },
};
