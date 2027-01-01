// src/components/game/graphics/ExplosionFx.js
//
// Draws an explosion from its recipe (graphics/explosionRecipes.js): a flash,
// a fireball that cools as it billows out, pressure rings, debris, embers,
// smoke and a light flare, then shakes the camera and booms, both scaled by
// how far the player is from it. Every blast in the world goes through here.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
//
// Particles are fire-and-forget: each layer is one emitter that explodes once
// and is destroyed when its longest particle has died.
import Phaser from "phaser";
import { explosionRecipe, heard } from "./explosionRecipes.js";
import { playSfx } from "../audio.js";
import { getSettings } from "../settings.js";

const DEPTH = 1500;

const qualityOf = (scene) => (scene.graphicsQualityLow ? "low" : scene.graphicsQualityHigh ? "high" : "medium");
const texOr = (scene, key) => (scene.textures.exists(key) ? key : "evtex:spark");

function burstEmitter(scene, x, y, key, config, count, lifeMs) {
  const em = scene.add.particles(x, y, key, { ...config, emitting: false });
  em.setDepth(config.depth ?? DEPTH);
  em.explode(count);
  scene.time.delayedCall(lifeMs + 100, () => em.destroy());
  return em;
}

/**
 * Blow something up at (x, y).
 * @param {Phaser.Scene} scene
 * @param {string} kind one of EXPLOSION_KINDS
 * @param {{ severity?: number, color?: number, silent?: boolean, still?: boolean }} opts
 *   color tints the first ring and the debris (an anomaly's own colour);
 *   silent skips the boom (the caller plays its own); still skips the shake.
 * @returns the recipe, so callers can time things to it (the supernova's
 *   shockwave damage).
 */
export function explode(scene, x, y, kind, opts = {}) {
  const r = explosionRecipe(kind, { quality: qualityOf(scene), severity: opts.severity });
  if (onScreen(scene, x, y, r.fireball.radius + 400)) drawLayers(scene, x, y, r, opts);
  feel(scene, x, y, r, opts);
  return r;
}

// A war two screens away still booms faintly, but draws nothing.
function onScreen(scene, x, y, margin) {
  const v = scene.cameras?.main?.worldView;
  if (!v || !(v.width > 0)) return true;
  return x > v.x - margin && x < v.right + margin && y > v.y - margin && y < v.bottom + margin;
}

function drawLayers(scene, x, y, r, opts) {
  const puff = texOr(scene, "evtex:puff");

  // Flash: a white core that swells and is gone.
  const flash = scene.add.circle(x, y, Math.max(4, r.flash.radius * 0.25), 0xffffff, 1)
    .setDepth(DEPTH + 3).setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({
    targets: flash, scale: 4, alpha: 0, duration: r.flash.ms, ease: "Cubic.easeOut",
    onComplete: () => flash.destroy(),
  });

  // Fireball: puffs flung out, cooling white -> yellow -> orange -> red.
  const fb = r.fireball;
  const fbMs = fb.life * 1000;
  burstEmitter(scene, x, y, puff, {
    speed: { min: (fb.radius * 0.15) / fb.life, max: (fb.radius * 0.75) / fb.life },
    lifespan: { min: fbMs * 0.55, max: fbMs },
    scale: { start: (fb.radius * 0.25) / 128, end: (fb.radius * 0.7) / 128 },
    alpha: { start: 0.95, end: 0 },
    color: fb.colors,
    colorEase: "quad.out",
    rotate: { min: 0, max: 360 },
    blendMode: "ADD",
    depth: DEPTH + 2,
  }, fb.count, fbMs);

  // Pressure rings: the first in the blast's (or the anomaly's) colour.
  r.shock.forEach((ring, i) => {
    const g = scene.add.graphics({ x, y }).setDepth(DEPTH + 1).setBlendMode(Phaser.BlendModes.ADD);
    const r0 = Math.max(6, ring.radius * 0.08);
    g.lineStyle(ring.width, i === 0 && opts.color != null ? opts.color : ring.color, 0.9);
    g.strokeCircle(0, 0, r0);
    g.setAlpha(0);
    scene.tweens.add({
      targets: g, scale: ring.radius / r0, alpha: { from: 0.95, to: 0 },
      duration: ring.ms, delay: ring.delay, ease: "Cubic.easeOut",
      onComplete: () => g.destroy(),
    });
  });

  // Debris: fast sparks.
  const d = r.debris;
  burstEmitter(scene, x, y, "evtex:spark", {
    speed: { min: d.speed * 0.35, max: d.speed },
    lifespan: { min: d.life * 500, max: d.life * 1000 },
    scale: { start: 0.42, end: 0 },
    color: opts.color != null ? [0xffffff, opts.color, d.colors[2]] : d.colors,
    blendMode: "ADD",
    depth: DEPTH + 2,
  }, d.count, d.life * 1000);

  // Embers: slow, glowing, long after the fire is gone.
  if (r.embers.count > 0) {
    burstEmitter(scene, x, y, "evtex:spark", {
      speed: { min: 12, max: 30 + fb.radius * 0.25 },
      lifespan: { min: r.embers.life * 500, max: r.embers.life * 1000 },
      scale: { start: 0.28, end: 0 },
      alpha: { start: 1, end: 0.2 },
      color: r.embers.colors,
      blendMode: "ADD",
      depth: DEPTH + 1,
    }, r.embers.count, r.embers.life * 1000);
  }

  // Smoke: dim puffs that hang where the fire was (not at Low quality).
  if (r.smoke) {
    const s = r.smoke;
    scene.time.delayedCall(fbMs * 0.35, () => {
      if (!scene.sys?.isActive?.()) return;
      burstEmitter(scene, x, y, puff, {
        speed: { min: 6, max: s.radius * 0.18 },
        lifespan: { min: s.life * 600, max: s.life * 1000 },
        scale: { start: (s.radius * 0.4) / 128, end: (s.radius * 0.9) / 128 },
        alpha: { start: 0.32, end: 0 },
        tint: [0x2a2230, 0x3a2e34, 0x1c1a24],
        rotate: { min: 0, max: 360 },
        blendMode: "NORMAL",
        depth: DEPTH,
      }, s.count, s.life * 1000);
    });
  }

  // Light flare.
  if (r.light && scene.lights?.addLight) {
    const light = scene.lights.addLight(x, y, r.light.radius, opts.color ?? fb.colors[1], r.light.intensity);
    const proxy = { i: r.light.intensity };
    scene.tweens.add({
      targets: proxy, i: 0, duration: r.light.ms, ease: "Cubic.easeOut",
      onUpdate: () => light.setIntensity(proxy.i),
      onComplete: () => scene.lights.removeLight(light),
    });
  }
}

// Felt and heard, by distance to the player.
function feel(scene, x, y, r, opts) {
  const p = scene.player;
  const dist = p ? Phaser.Math.Distance.Between(p.x, p.y, x, y) : 0;
  const h = heard(r, dist);
  if (!opts.still && h.shake > 0 && getSettings().cameraShake) {
    scene.cameras.main.shake(r.shake.ms, h.shake);
  }
  if (!opts.silent && h.vol > 0) playSfx("boom", r.boom.size, h.vol / r.boom.vol);
}
