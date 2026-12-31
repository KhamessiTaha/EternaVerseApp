// src/components/game/systems/CosmicEventSystem.js
//
// Live cosmic events: timed, spatial happenings that interrupt cruising and
// demand a decision. One active at a time (they stay special). Three kinds:
//  - supernova: a star 2-3.5 chunks away detonates in 90s; get close to
//    capture spectral data (big RP) then get CLEAR of the blast
//  - comet: streaks across the region shedding hull-repair motes; skim the
//    head to sample it
//  - derelict: a dead hulk drifts nearby; hold position alongside to
//    salvage it (channel, like scanning)
// Rewards are claimed through the server (per-kind cooldowns); everything
// else is client-side spectacle. Curator announces each with a compass
// bearing; active events ping on both maps.
import Phaser from "phaser";
import { playSfx } from "../audio.js";
import { narrate, pick, CURATOR, curatorReact } from "../narrator.js";
import { getLoadoutLocal } from "../loadoutStore.js";
import { HULL_STATS } from "../content/hullCatalog.js";
import { TextureFactory } from "../graphics/TextureFactory.js";
import { harvestableFrom } from "../world/materials.js";

import { FONTS, HEX, PALETTE } from '../ui/theme.js';
const FIRST_EVENT_DELAY = [45000, 80000];
const EVENT_INTERVAL = [70000, 130000];
const SPAWN_DIST = [2000, 3500]; // world units from player

const compass = (dx, dy) => {
  const dirs = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
  const idx = Math.round(((Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return dirs[idx];
};

export class CosmicEventSystem {
  constructor(scene) {
    this.scene = scene;
    this.active = null;
    this.nextAt = scene.time.now + Phaser.Math.Between(...FIRST_EVENT_DELAY);
  }

  getMapMarkers() {
    return this.active ? [{ x: this.active.x, y: this.active.y, kind: this.active.kind }] : [];
  }

  update(time, delta) {
    if (this.scene.respawning) return;
    if (this.active) {
      this[`_update_${this.active.kind}`](time, delta * (this.scene.worldTimeScale ?? 1));
    } else if (time >= this.nextAt && !this.scene.inputSystem?.isMinigameActive) {
      this._spawn(time);
    }
  }

  _finish() {
    this.active = null;
    this.nextAt = this.scene.time.now + Phaser.Math.Between(...EVENT_INTERVAL);
  }

  // Tear down the active event's visuals immediately (used on cosmic-scale
  // change - a galactic-scale supernova/derelict must not linger when you
  // descend into a galaxy or system).
  clear() {
    const e = this.active;
    if (!e) return;
    ["core", "glow", "head", "tail", "hulk", "ring", "label", "a", "b"].forEach((k) => e[k]?.destroy?.());
    (e.motes || []).forEach((m) => m?.destroy?.());
    if (e.light) this.scene.lights.removeLight(e.light);
    this.active = null;
  }

  /**
   * Spawn a specific event right now, for SituationDirector. Returns its
   * {x, y} so the situation can be waypointed, or null if one is already
   * running. Unlike _spawn it doesn't roll for a kind - a headline event
   * should be the one that was promised on the banner.
   */
  forceEvent(kind) {
    if (this.active || this.scene.respawning) return null;
    const p = this.scene.player;
    if (!p) return null;

    const angle = Math.random() * Math.PI * 2;
    const dist = Phaser.Math.Between(...SPAWN_DIST);
    const x = p.x + Math.cos(angle) * dist;
    const y = p.y + Math.sin(angle) * dist;
    const dir = compass(x - p.x, y - p.y);

    const spawn = this[`_spawn${kind.charAt(0).toUpperCase()}${kind.slice(1)}`];
    if (typeof spawn !== "function") return null;
    spawn.call(this, this.scene.time.now, x, y, dir);
    playSfx("alert");
    return { x, y };
  }

  _spawn(time) {
    const p = this.scene.player;
    const angle = Math.random() * Math.PI * 2;
    const dist = Phaser.Math.Between(...SPAWN_DIST);
    const x = p.x + Math.cos(angle) * dist;
    const y = p.y + Math.sin(angle) * dist;
    const dir = compass(x - p.x, y - p.y);

    // A kilonova only appears once the universe is rich enough for one to pay
    // out. Spawning it earlier would send the player sprinting across the map
    // for an empty harvest, which teaches the wrong lesson about the gate.
    const cs = this.scene.universe?.currentState;
    const mergerPossible = harvestableFrom("merger", cs).length > 0;

    const roll = Math.random();
    if (mergerPossible && roll < 0.12) this._spawnMerger(time, x, y, dir);
    else if (roll < 0.42) this._spawnSupernova(time, x, y, dir);
    else if (roll < 0.72) this._spawnComet(time, x, y, dir);
    else this._spawnDerelict(time, x, y, dir);

    playSfx("alert");
  }

  _claim(kind) {
    this.scene.onEventReward?.(kind);
  }

  _label(x, y, text, colorHex) {
    return this.scene.add.text(x, y - 46, text, {
      fontFamily: FONTS.cond,
      fontSize: "13px",
      color: colorHex,
      align: "center",
      backgroundColor: "#0c0d12",
      padding: { x: 8, y: 5 },
    }).setOrigin(0.5).setDepth(1000);
  }

  // ------------------------------------------------------------- kilonova
  //
  // Two neutron stars falling into each other. The ONLY source of gold,
  // platinum and uranium in the game, because it's the only source of them in
  // reality - the r-process needs a neutron flux nothing else provides.
  //
  // Deliberately the rarest and shortest-lived event: it is the thing players
  // learn to drop everything for, and the reason the age of a universe starts
  // mattering minute to minute.

  _spawnMerger(time, x, y, dir) {
    const lowQuality = this.scene.graphicsQualityLow;
    const lightIntensity = this.scene.graphicsQualityHigh ? 2.4 : this.scene.graphicsQualityMedium ? 1.6 : 0;

    // Two cores in a tightening orbit - the inspiral you can actually watch.
    const a = this.scene.add.circle(x, y, 5, 0xdff0ff, 1)
      .setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
    const b = this.scene.add.circle(x, y, 5, 0xdff0ff, 1)
      .setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
    const glow = this.scene.add.circle(x, y, 26, 0x9fd8ff, lowQuality ? 0.16 : 0.28)
      .setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    const light = lightIntensity > 0
      ? this.scene.lights.addLight(x, y, 620, 0xbfe3ff, lightIntensity) : null;
    const label = this._label(x, y, "", "#9fd8ff");

    this.active = {
      kind: "merger", x, y, a, b, glow, light, label,
      // Short window on purpose. A kilonova is a sprint, not an errand.
      mergeAt: time + 42000,
      separation: 46,
      captured: false,
    };
    narrate(CURATOR.events.merger(dir), "awe");
  }

  _update_merger(time) {
    const e = this.active;
    const p = this.scene.player;
    const remaining = Math.max(0, Math.ceil((e.mergeAt - time) / 1000));
    const t = 1 - Math.max(0, (e.mergeAt - time) / 42000); // 0 -> 1

    // The inspiral: separation collapses and the orbit accelerates, which is
    // what a real one does - it loses energy to gravitational waves.
    const sep = e.separation * Math.pow(1 - t, 0.7);
    const spin = time / (260 - t * 210);
    e.a.setPosition(e.x + Math.cos(spin) * sep, e.y + Math.sin(spin) * sep);
    e.b.setPosition(e.x - Math.cos(spin) * sep, e.y - Math.sin(spin) * sep);
    e.glow.setScale(1 + t * 1.8);
    if (e.light) e.light.setIntensity(1.6 + t * 3.2);

    e.label.setText(
      `Neutron star inspiral\n${remaining}s left${e.captured ? ", matter taken" : ", close in to harvest"}`
    );

    if (!e.captured && Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < 300) {
      e.captured = true;
      playSfx("surveyMilestone");
      narrate(pick(CURATOR.events.mergerCaptured), "awe");
      this.scene.onHarvest?.("merger");
    }

    if (time >= e.mergeAt) this._detonateMerger();
  }

  _detonateMerger() {
    const e = this.active;
    // The kilonova itself: a hard blue-white flash, then gone.
    this.scene.cameras.main.flash(320, 190, 220, 255, false);
    playSfx("explosion");
    if (!e.captured) narrate(pick(CURATOR.events.mergerMissed), "grim");

    ["a", "b", "glow", "label"].forEach((k) => e[k]?.destroy?.());
    if (e.light) this.scene.lights.removeLight(e.light);
    this._finish();
  }

  // ---------------------------------------------------------- supernova

  _spawnSupernova(time, x, y, dir) {
    const lowQuality = this.scene.graphicsQualityLow;
    const glowAlpha = lowQuality ? 0.18 : 0.3;
    const lightIntensity = this.scene.graphicsQualityHigh ? 2 : this.scene.graphicsQualityMedium ? 1.4 : 0;

    const core = this.scene.add.circle(x, y, 12, 0xfff2d5, 1)
      .setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
    const glow = this.scene.add.circle(x, y, 30, 0xffca7a, glowAlpha)
      .setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    const light = lightIntensity > 0 ? this.scene.lights.addLight(x, y, 700, 0xffd9a0, lightIntensity) : null;
    const label = this._label(x, y, "", PALETTE.sodium);

    this.active = {
      kind: "supernova", x, y, core, glow, light, label,
      detonateAt: time + 90000, captured: false,
    };
    narrate(CURATOR.events.supernova(dir));
    curatorReact("supernova");
  }

  _update_supernova(time) {
    const e = this.active;
    const p = this.scene.player;
    const remaining = Math.max(0, Math.ceil((e.detonateAt - time) / 1000));

    // Increasingly violent pulsing as the end approaches
    const panic = 1 - Math.min(1, (e.detonateAt - time) / 90000);
    const throb = 1 + panic * 1.6 + Math.sin(time / (120 - panic * 80)) * 0.25 * (1 + panic);
    e.core.setScale(throb);
    e.glow.setScale(throb * (1 + panic));
    if (e.light) {
      e.light.setIntensity(2 + panic * 3);
    }

    e.label.setText(
      `Dying star\n${remaining}s left${e.captured ? ", matter taken" : ", fly close to harvest"}`
    );

    if (!e.captured && Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < 280) {
      e.captured = true;
      playSfx("scanComplete");
      narrate(pick(CURATOR.events.supernovaCaptured));
      this._claim("supernova");
      // A dying massive star is where iron comes from, and the only place.
      this.scene.onHarvest?.("supernova");
    }

    if (time >= e.detonateAt) this._detonateSupernova();
  }

  _detonateSupernova() {
    const e = this.active;
    const p = this.scene.player;

    // The full cinematic burst, severity 5, white-gold
    this.scene.anomalySystem.playResolutionEffect(e.x, e.y, 0xffe2b0, 5);
    playSfx("explosion");

    // Blast damage inside 700 units, falling off with distance
    const dist = Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y);
    if (dist < 700 && this.scene.time.now >= (p.invulnerableUntil || 0)) {
      const armor = HULL_STATS[getLoadoutLocal().hull]?.damageTaken ?? 1;
      const dmg = Math.round(35 * (1 - dist / 700) * armor);
      if (dmg > 0) {
        const remaining = p.takeDamage(dmg);
        if (remaining <= 0) this.scene.handleShipDestroyed();
      }
    }

    // Fading remnant glow where the star was
    const remnant = this.scene.add.circle(e.x, e.y, 60, 0xc77dd8, 0.18)
      .setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: remnant, alpha: 0, scale: 2.2, duration: 20000,
      onComplete: () => remnant.destroy(),
    });

    this._cleanupSupernova();
    this._finish();
  }

  _cleanupSupernova() {
    const e = this.active;
    e.core.destroy();
    e.glow.destroy();
    e.label.destroy();
    if (e.light) this.scene.lights.removeLight(e.light);
  }

  // -------------------------------------------------------------- comet

  _spawnComet(time, x, y, dir) {
    const p = this.scene.player;
    const lowQuality = this.scene.graphicsQualityLow;
    const mediumQuality = this.scene.graphicsQualityMedium;
    // Aim to pass NEAR the player (offset so it crosses, not hits)
    const aimX = p.x + (Math.random() - 0.5) * 1200;
    const aimY = p.y + (Math.random() - 0.5) * 1200;
    const angle = Math.atan2(aimY - y, aimX - x);

    const head = this.scene.add.circle(x, y, 7, 0xdff6ff, 1)
      .setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
    const light = !lowQuality ? this.scene.lights.addLight(x, y, 300, 0x9fe6f0, mediumQuality ? 1 : 1.5) : null;
    const tail = lowQuality
      ? this.scene.add.circle(x, y, 6, 0x9fe6f0, 0.25).setDepth(5).setBlendMode(Phaser.BlendModes.ADD)
      : this.scene.add.particles(x, y, "evtex:spark", {
        speed: { min: 10, max: 40 },
        scale: { start: 0.35, end: 0 },
        lifespan: { min: 500, max: 1100 },
        frequency: mediumQuality ? 90 : 45,
        blendMode: "ADD",
        tint: [0x9fe6f0, 0xffffff],
      });
    const label = this._label(x, y, "COMET\nSKIM THE HEAD TO SAMPLE", "#4ec9e0");

    this.active = {
      kind: "comet", x, y, head, tail, light, label,
      vx: Math.cos(angle) * 95, vy: Math.sin(angle) * 95,
      endAt: time + 65000, sampled: false, motes: [], lastMoteAt: 0,
      lowQuality,
    };
    narrate(CURATOR.events.comet(dir));
  }

  _update_comet(time, delta) {
    const e = this.active;
    const p = this.scene.player;
    const dt = delta / 1000;

    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.head.setPosition(e.x, e.y);
    if (e.tail?.setPosition) {
      e.tail.setPosition(e.x, e.y);
    }
    if (e.light) {
      e.light.setPosition(e.x, e.y);
    }
    e.label.setPosition(e.x, e.y - 46);

    // Shed a hull-repair mote in the wake every ~700ms
    const moteInterval = e.lowQuality ? 1400 : 700;
    if (time - e.lastMoteAt > moteInterval) {
      e.lastMoteAt = time;
      const gfx = this.scene.add.graphics({ x: e.x, y: e.y }).setDepth(3);
      gfx.fillStyle(0x9fe6f0, 0.9);
      gfx.fillRect(-2.5, -2.5, 5, 5);
      gfx.rotation = Math.PI / 4;
      const mote = { x: e.x, y: e.y, gfx, collected: false };
      e.motes.push(mote);
      this.scene.tweens.add({
        targets: gfx, alpha: 0, delay: 14000, duration: 2000,
        onComplete: () => { mote.collected = true; gfx.destroy(); },
      });
    }

    // Collect wake motes by flying through them
    for (const mote of e.motes) {
      if (mote.collected) continue;
      if (Phaser.Math.Distance.Between(p.x, p.y, mote.x, mote.y) < 42) {
        mote.collected = true;
        this.scene.tweens.killTweensOf(mote.gfx);
        mote.gfx.destroy();
        p.heal(4);
        playSfx("salvage");
      }
    }

    // Sample the head at close range (the risky, rewarding part)
    if (!e.sampled && Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < 200) {
      e.sampled = true;
      e.label.setText("Comet\nsampled");
      playSfx("scanComplete");
      this._claim("comet");
    }

    if (time >= e.endAt) {
      e.motes.forEach((m) => { if (!m.collected) { this.scene.tweens.killTweensOf(m.gfx); m.gfx.destroy(); } });
      e.head.destroy();
      if (e.tail) {
        if (e.tail.destroy) e.tail.destroy();
        else if (e.tail.setVisible) e.tail.setVisible(false);
      }
      e.label.destroy();
      if (e.light) this.scene.lights.removeLight(e.light);
      this._finish();
    }
  }

  // ----------------------------------------------------------- derelict

  _spawnDerelict(time, x, y, dir) {
    const lowQuality = this.scene.graphicsQualityLow;
    const light = !lowQuality ? this.scene.lights.addLight(x, y, 220, HEX.star2, 0.8) : null;
    const hulk = this.scene.add.image(x, y, TextureFactory.hullKey("hauler"))
      .setScale(0.11).setTint(0x6a7086).setAlpha(0.9)
      .setRotation(Math.random() * Math.PI * 2).setDepth(4);
    const label = this._label(x, y, "DERELICT HULK\nHOLD POSITION ALONGSIDE TO SALVAGE", PALETTE.star2);
    const ring = this.scene.add.graphics({ x, y }).setDepth(999);

    this.active = {
      kind: "derelict", x, y, hulk, light, label, ring,
      endAt: time + 180000, progress: 0, needed: 2500, done: false,
      driftAngle: Math.random() * Math.PI * 2,
    };
    narrate(CURATOR.events.derelict(dir));
  }

  _update_derelict(time, delta) {
    const e = this.active;
    const p = this.scene.player;

    // Slow drift + slow tumble
    e.x += Math.cos(e.driftAngle) * 8 * (delta / 1000);
    e.y += Math.sin(e.driftAngle) * 8 * (delta / 1000);
    e.hulk.setPosition(e.x, e.y);
    e.hulk.rotation += 0.0004 * delta;
    // No light at low quality. Touching a null one here threw every frame,
    // and Phaser stops its loop on an uncaught error: the game froze.
    if (e.light) e.light.setPosition(e.x, e.y);
    e.label.setPosition(e.x, e.y - 52);
    e.ring.setPosition(e.x, e.y);

    // Salvage channel: progress while close, decay while away
    const near = Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < 170;
    e.progress = Phaser.Math.Clamp(e.progress + (near ? delta : -delta * 1.5), 0, e.needed);

    e.ring.clear();
    if (e.progress > 0) {
      e.ring.lineStyle(3, HEX.sodium, 0.9);
      e.ring.beginPath();
      e.ring.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + (e.progress / e.needed) * Math.PI * 2);
      e.ring.strokePath();
    }

    if (!e.done && e.progress >= e.needed) {
      e.done = true;
      p.heal(25);
      playSfx("install");
      narrate(pick(CURATOR.events.derelictLooted));
      this._claim("derelict");

      const burst = this.scene.add.particles(e.x, e.y, "evtex:spark", {
        speed: { min: 40, max: 140 }, scale: { start: 0.4, end: 0 },
        lifespan: 600, quantity: 14, blendMode: "ADD", tint: [HEX.sodium, 0xffffff],
      });
      this.scene.time.delayedCall(700, () => burst.destroy());
      this._cleanupDerelict();
      this._finish();
      return;
    }

    if (time >= e.endAt) {
      this._cleanupDerelict();
      this._finish();
    }
  }

  _cleanupDerelict() {
    const e = this.active;
    this.scene.tweens.add({
      targets: e.hulk, alpha: 0, duration: 600,
      onComplete: () => e.hulk.destroy(),
    });
    e.label.destroy();
    e.ring.destroy();
    if (e.light) this.scene.lights.removeLight(e.light);
  }

  destroy() {
    if (!this.active) return;
    if (this.active.kind === "supernova") this._cleanupSupernova();
    else if (this.active.kind === "derelict") this._cleanupDerelict();
    else if (this.active.kind === "comet") {
      const e = this.active;
      e.motes.forEach((m) => { if (!m.collected) m.gfx.destroy(); });
      e.head.destroy(); e.tail?.destroy?.(); e.label.destroy();
      if (e.light) this.scene.lights.removeLight(e.light);
    }
    this.active = null;
  }
}
