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
import { narrate, narrateOnce, pick, CURATOR, curatorReact } from "../narrator.js";
import { getLoadoutLocal } from "../loadoutStore.js";
import { HULL_STATS } from "../content/hullCatalog.js";
import { TextureFactory } from "../graphics/TextureFactory.js";
import { harvestableFrom } from "../world/materials.js";

import { FONTS, HEX, PALETTE } from '../ui/theme.js';
import { explode } from "../graphics/ExplosionFx.js";
import { forgeReadout, shellsVisible, shockArrivalMs, blastDamage, FORGED, BLAST_RADIUS, SHOCK_SPEED, SHELLS } from "../content/forge.js";
import { makeShells, updateShells, collapseShells, destroyShells, RemnantField } from "./events/forgeFx.js";
import { cometSample, lifeProgress, LIFE_SET, LIFE_COMPLETE_LINE } from "../content/cometChemistry.js";
import { addMolecules, addLog, addElements, getLore } from "../lore/loreStore.js";
import { derelictLore } from "../lore/derelictLore.js";
import { makeDerelictGame } from "../lore/derelictInterior.js";
import { dropSalvage } from "../world/salvageDrop.js";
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
    // What a supernova leaves: remnants to fly through, and its shock front,
    // which outlives the event by a few seconds (damage lands when it arrives).
    this.remnants = new RemnantField(scene);
    this.shocks = [];
  }

  getMapMarkers() {
    return this.active ? [{ x: this.active.x, y: this.active.y, kind: this.active.kind }] : [];
  }

  update(time, delta) {
    if (this.scene.respawning) return;
    this.remnants.update(this.scene.player);
    this._updateShocks(time);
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
    this.remnants.clear();
    this.shocks = [];
    const e = this.active;
    if (!e) return;
    // Never tear the hulk out from under a player who is aboard it.
    if (e.kind === "derelict" && e.aboard) return;
    ["core", "glow", "head", "tail", "hulk", "ring", "label", "a", "b"].forEach((k) => e[k]?.destroy?.());
    (e.motes || []).forEach((m) => m?.gfx?.destroy?.());
    destroyShells(e.shells);
    if (e.light) this.scene.lights.removeLight(e.light);
    this.active = null;
  }

  // The supernova's shock front: a ring moving at SHOCK_SPEED. It hurts you
  // when it reaches you, at the strength for where you are THEN, so
  // outrunning it works.
  _updateShocks(time) {
    if (!this.shocks.length) return;
    const p = this.scene.player;
    for (const s of this.shocks) {
      const radius = ((time - s.t0) / 1000) * SHOCK_SPEED;
      if (!s.hit && p) {
        const dist = Phaser.Math.Distance.Between(p.x, p.y, s.x, s.y);
        if (radius >= dist) {
          s.hit = true;
          if (this.scene.time.now >= (p.invulnerableUntil || 0)) {
            const armor = HULL_STATS[getLoadoutLocal().hull]?.damageTaken ?? 1;
            const dmg = blastDamage(dist, armor);
            if (dmg > 0) {
              const remaining = p.takeDamage(dmg);
              if (remaining <= 0) this.scene.handleShipDestroyed();
            }
          }
        }
      }
      if (radius > BLAST_RADIUS + 200) s.done = true;
    }
    this.shocks = this.shocks.filter((s) => !s.done);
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
    const ev = this.active;
    narrate(pick(CURATOR.events.merger(dir)), "awe", { urgency: "alert", stillTrue: () => this.active === ev });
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
    // The kilonova itself: a hard blue-white flash and r-process fire that
    // burns blue before it reddens (graphics/explosionRecipes.js).
    this.scene.cameras.main.flash(320, 190, 220, 255, false);
    explode(this.scene, e.x, e.y, "kilonova");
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
    // Its onion shells, shown as you come close (content/forge.js).
    const shells = makeShells(this.scene, x, y);

    this.active = {
      kind: "supernova", x, y, core, glow, light, label, shells,
      detonateAt: time + 90000, captured: false, collapsing: false,
    };
    const ev = this.active;
    narrate(pick(CURATOR.events.supernova(dir)), undefined, { urgency: "alert", stillTrue: () => this.active === ev });
    curatorReact("supernova");
  }

  _update_supernova(time) {
    const e = this.active;
    if (e.collapsing) return;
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

    // Up close the star opens into its shells, and the countdown is the iron
    // core growing toward the mass it can't hold.
    const dist = Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y);
    updateShells(e.shells, shellsVisible(dist), panic, time);
    e.label.setText(
      `Dying star\n${forgeReadout(panic)}\n${remaining}s left${e.captured ? ", matter taken" : ", fly close to harvest"}`
    );

    if (!e.captured && dist < 280) {
      e.captured = true;
      playSfx("scanComplete");
      narrate(pick(CURATOR.events.supernovaCaptured));
      this._claim("supernova");
      // A dying massive star is where iron comes from, and the only place.
      this.scene.onHarvest?.("supernova");
      // What it forged, for the card and the Codex's Lore tab.
      const fresh = addElements(FORGED.elements.map((x) => x.symbol));
      this.scene.onLore?.({ kind: "forge", fresh });
    }

    if (time >= e.detonateAt) this._detonateSupernova();
  }

  _detonateSupernova() {
    const e = this.active;
    e.collapsing = true;
    e.label.setVisible(false);

    // The core gives way: every shell falls in (300 ms), then the bounce.
    this.scene.tweens.add({ targets: [e.core, e.glow], scale: 0.2, duration: 300, ease: "Cubic.easeIn" });
    collapseShells(this.scene, e.shells, 300, () => {
      if (this.active !== e) return;
      // The neutrino flash, then the biggest blast in the game.
      this.scene.cameras.main.flash(220, 255, 250, 235, false);
      explode(this.scene, e.x, e.y, "supernova");
      // Filaments of the star's own layers, flung out in their colours.
      if (!this.scene.graphicsQualityLow) {
        const fil = this.scene.add.particles(e.x, e.y, "evtex:spark", {
          speed: { min: 280, max: 880 },
          lifespan: { min: 1400, max: 2600 },
          scale: { start: 0.5, end: 0 },
          tint: SHELLS.map((s) => parseInt(s.color.slice(1), 16)),
          blendMode: "ADD",
          emitting: false,
        }).setDepth(1502);
        fil.explode(70);
        this.scene.time.delayedCall(2700, () => fil.destroy());
      }
      // The shock front travels; damage lands when it reaches the ship.
      this.shocks.push({ x: e.x, y: e.y, t0: this.scene.time.now, hit: false });
      const p = this.scene.player;
      if (p && Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < BLAST_RADIUS) {
        const ms = shockArrivalMs(Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y));
        if (ms > 250) this.scene.onHint?.("The shock front is coming. Get clear!", "warn", Math.min(3000, ms + 400));
      }
      // What's left: a remnant to fly through, for the rest of the session here.
      this.remnants.add(e.x, e.y);

      this._cleanupSupernova();
      this._finish();
    });
  }

  _cleanupSupernova() {
    const e = this.active;
    e.core.destroy();
    e.glow.destroy();
    e.label.destroy();
    destroyShells(e.shells);
    e.shells = null;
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
    const label = this._label(x, y, "Comet\nskim the head to sample its ices", "#4ec9e0");

    this.active = {
      kind: "comet", x, y, head, tail, light, label,
      // What its ices carry (content/cometChemistry.js), fixed at birth.
      seedKey: `${this.scene.universe?.seed ?? "u"}:${Math.round(x)}:${Math.round(y)}:${Math.round(time)}`,
      vx: Math.cos(angle) * 95, vy: Math.sin(angle) * 95,
      endAt: time + 65000, sampled: false, motes: [], lastMoteAt: 0,
      lowQuality,
    };
    narrate(pick(CURATOR.events.comet(dir)));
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
      this._readSample(e);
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

  // The sample's spectrum: what this comet carries. Finding the last of the
  // six ingredients of life connects ordinary comets to the Life Comet, and
  // calls the next one in.
  _readSample(e) {
    const molecules = cometSample(e.seedKey);
    const fresh = addMolecules(molecules);
    const progress = lifeProgress(getLore().molecules);
    const completedNow = progress.complete && fresh.some((id) => LIFE_SET.includes(id));
    this.scene.onLore?.({ kind: "sample", molecules, fresh, progress, completedNow });
    if (completedNow) {
      this.scene.time.delayedCall(2500, () => {
        narrate(LIFE_COMPLETE_LINE, "awe");
        this.scene.lifeCometSystem?.hasten?.();
      });
    }
  }

  // ----------------------------------------------------------- derelict

  _spawnDerelict(time, x, y, dir) {
    const lowQuality = this.scene.graphicsQualityLow;
    const light = !lowQuality ? this.scene.lights.addLight(x, y, 220, HEX.star2, 0.8) : null;
    const hulk = this.scene.add.image(x, y, TextureFactory.hullKey("hauler"))
      .setScale(0.11).setTint(0x6a7086).setAlpha(0.9)
      .setRotation(Math.random() * Math.PI * 2).setDepth(4);
    const label = this._label(x, y, "Derelict hulk\ndock alongside to board", PALETTE.star2);
    const ring = this.scene.add.graphics({ x, y }).setDepth(999);

    this.active = {
      kind: "derelict", x, y, hulk, light, label, ring,
      endAt: time + 180000, progress: 0, needed: 2500, docked: false, aboard: false,
      driftAngle: Math.random() * Math.PI * 2,
      // Who sailed it and how it died (lore/derelictLore.js), fixed at birth.
      seedKey: `${this.scene.universe?.seed ?? "u"}:${Math.round(x)}:${Math.round(y)}:${Math.round(time)}`,
    };
    narrate(pick(CURATOR.events.derelict(dir)));
  }

  _update_derelict(time, delta) {
    const e = this.active;
    const p = this.scene.player;
    if (e.aboard) return; // the hulk holds still while you're inside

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

    // Docking: hold alongside until the ring closes; then F boards.
    const near = Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < 170;
    if (!e.docked) {
      e.progress = Phaser.Math.Clamp(e.progress + (near ? delta : -delta * 1.5), 0, e.needed);
      if (e.progress >= e.needed) {
        e.docked = true;
        playSfx("install");
        narrateOnce("first-docked", CURATOR.lines.docked);
      }
    }
    e.label.setText(e.docked
      ? (near ? "Derelict hulk\nF to board" : "Derelict hulk\ndocked, come alongside to board")
      : "Derelict hulk\ndock alongside to board");

    e.ring.clear();
    if (e.progress > 0) {
      e.ring.lineStyle(3, e.docked ? HEX.oiii : HEX.sodium, 0.9);
      e.ring.beginPath();
      e.ring.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + (e.progress / e.needed) * Math.PI * 2);
      e.ring.strokePath();
    }

    if (time >= e.endAt) {
      this._cleanupDerelict();
      this._finish();
    }
  }

  /** Docked and alongside a derelict, so F would go aboard. */
  canBoard() {
    const e = this.active;
    const p = this.scene.player;
    if (!e || e.kind !== "derelict" || !e.docked || e.aboard || !p) return false;
    return Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < 200;
  }

  /** Go aboard: the interior runs in DerelictScene; _leaveDerelict gets the haul. */
  board() {
    if (!this.canBoard()) return false;
    const e = this.active;
    const cs = this.scene.universe?.currentState;
    const ageGyr = Number(cs?.age) > 0 ? Number(cs.age) / 1e9 : 5;
    const lore = derelictLore(e.seedKey, { ageGyr });
    // Older, calmer universes leave gentler wrecks; an unstable one, worse.
    const stability = cs?.stabilityIndex ?? 0.6;
    const severity = Phaser.Math.Clamp(Math.round(1 + (1 - stability) * 4), 1, 5);
    e.aboard = true;
    e.label.setVisible(false);
    this.scene.inputSystem?.pauseMovement?.();
    playSfx("install");
    this.scene.scene.launch("DerelictScene", {
      def: makeDerelictGame(lore),
      anomaly: { severity },
      onExit: (result) => this._leaveDerelict(e, lore, result),
    });
    return true;
  }

  // Back aboard your own ship with whatever you carried out.
  _leaveDerelict(e, lore, result) {
    this.scene.inputSystem?.resumeMovement?.();
    const p = this.scene.player;
    for (const i of result.logsRead) addLog(lore.logs[i]);
    if (result.blackBox) {
      addLog(lore.blackBox);
      this.scene.grantRumour?.("derelict");
    }
    if (result.crates > 0) {
      p?.heal?.(10 + result.crates * 4);
      this._claim("derelict");
      dropSalvage(this.scene, e.x, e.y, result.crates * 2);
    }
    if (result.blackBox) narrate(CURATOR.lines.blackBox(lore.shipName));
    else if (result.logsRead.length) narrate(pick(CURATOR.events.derelictLooted));
    else narrate(CURATOR.lines.emptyDerelict);
    this.scene.onLore?.({
      kind: "derelict",
      shipName: lore.shipName,
      people: lore.people,
      era: lore.era,
      logs: result.logsRead.map((i) => lore.logs[i]),
      blackBox: result.blackBox ? lore.blackBox : null,
      crates: result.crates,
    });

    e.aboard = false;
    if (this.active === e) {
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
    this.remnants.clear();
    this.shocks = [];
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
