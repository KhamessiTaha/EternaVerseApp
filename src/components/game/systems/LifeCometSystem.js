// src/components/game/systems/LifeCometSystem.js
//
// The Life Comet: a pale green-blue comet full of the first chemistry of life.
// Catch it at the galactic scale, carry it down into a star system (it follows
// you through every ENTER), and throw it at a world with [F]. If the world can
// bear life and the server agrees, a people is born there - watched as a short
// time-lapse - already worshipping the one who threw the sky.
//
// Deliberately NOT part of CosmicEventSystem: _enterScale clears that on every
// scale change, and carrying the comet down IS the feature. Instead
// _enterScale calls onScaleChanged(), which keeps a towed comet and drops
// anything else.
//
// Every timer here (the schedule, the melt, the time-lapse) advances on the
// scene's delta inside update(), which doesn't run while the game is paused -
// so the pause stops all of them. The rules live in world/lifeComet.js.
import Phaser from "phaser";
import { playSfx } from "../audio.js";
import { narrate, narrateOnce, pick, CURATOR } from "../narrator.js";
import { getSettings } from "../settings.js";
import {
  LIFE_COMET,
  canBearLife,
  nextSpawnAt,
  spawnBlocked,
  crossedWarning,
  aimTarget,
  cometAfterScaleChange,
  birthPlan,
  isPlanetOfStar,
} from "../world/lifeComet.js";

import { FONTS, PALETTE } from '../ui/theme.js';
const COLOR = 0x7fffd4;
const TOW_DISTANCE = 110;          // where the head rides behind the ship
const MAX_TURN = (50 * Math.PI) / 180; // aim assist: at most 50 deg/s of bend
const RESULT_TIMEOUT_MS = 10000;
const RINGS_EVERY_MS = 250;

// Time-lapse beats (ms from impact).
const WATER_AT = 500;
const WATER_MS = 1800;
const BRANCH_AT = 2600;            // the earliest the server's answer is used

const compass = (dx, dy) => {
  const dirs = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
  const idx = Math.round(((Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return dirs[idx];
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class LifeCometSystem {
  constructor(scene) {
    this.scene = scene;
    this.state = "idle";       // idle | free | towed | thrown | birth
    this.playMs = 0;
    this.comet = null;         // { x, y, vx, vy, freeMs, towedMs, thrownMs, wasThrown }
    this.gfx = null;           // the comet's visuals
    this.rings = null;         // green rings around worlds that can bear life
    this.ringsAt = -Infinity;
    this.birth = null;         // the time-lapse in progress
    this.nextAt = nextSpawnAt({ playMs: 0, worldsSeeded: this._worldsSeeded(), firstOfSession: true });
  }

  // ------------------------------------------------------------ queries

  _worldsSeeded() {
    return this.scene.universe?.metrics?.worldsSeeded ?? 0;
  }

  _seededIds() {
    const ids = new Set();
    for (const c of this.scene.universe?.civilizations || []) {
      if (c?.home?.planetId) ids.add(c.home.planetId);
    }
    return ids;
  }

  _heading() {
    return (this.scene.player?.rotation ?? 0) - Math.PI / 2;
  }

  // Planets drawn right now (planetary scale), with their drawn radius.
  _planets() {
    const out = [];
    if (this.scene.world?.scale !== "planetary") return out;
    for (const chunk of this.scene.chunkSystem?.loadedChunks?.values() || []) {
      for (const entry of chunk.objects) {
        const d = entry.descriptor;
        if (d.category !== "planet" || !entry.image) continue;
        out.push({ id: d.id, x: d.x, y: d.y, objectClass: d.objectClass, name: d.name, r: entry.image.displayWidth / 2 });
      }
    }
    return out;
  }

  getMapMarkers() {
    if (!this.comet || (this.state !== "free" && this.state !== "thrown")) return [];
    return [{ x: this.comet.x, y: this.comet.y, kind: "lifeComet" }];
  }

  getHud() {
    const c = this.comet;
    if (!c || !["free", "towed", "thrown"].includes(this.state)) return null;
    const p = this.scene.player;
    const scale = this.scene.world?.scale;
    const melting = this.state !== "free" || c.wasThrown;
    const msLeft = melting ? LIFE_COMET.MELT_MS - c.towedMs : LIFE_COMET.FREE_MS - c.freeMs;
    let target = null;
    if (this.state === "towed" && scale === "planetary" && p) {
      const t = aimTarget({ x: p.x, y: p.y, heading: this._heading() }, this._planets(), this._seededIds());
      if (t) target = { name: t.name, objectClass: t.objectClass };
    }
    return { state: this.state, msLeft, dx: c.x - (p?.x ?? 0), dy: c.y - (p?.y ?? 0), scale, target };
  }

  // ------------------------------------------------------------- update

  update(time, delta) {
    if (this.scene.respawning || !this.scene.player) return;
    const dt = Math.min(delta, 50) / 1000;
    this.playMs += delta;

    switch (this.state) {
      case "idle": this._tryspawn(); break;
      case "free": this._updateFree(delta, dt); break;
      case "towed": this._updateTowed(delta, dt); break;
      case "thrown": this._updateThrown(delta, dt); break;
      case "birth": this._updateBirth(delta); break;
      default: break;
    }
    this._drawComet();
    this._drawRings();
  }

  _schedule() {
    this.nextAt = nextSpawnAt({ playMs: this.playMs, worldsSeeded: this._worldsSeeded(), firstOfSession: false });
  }

  /**
   * Call the next Life Comet in soon: the player has just found every
   * ingredient of life in ordinary comets (content/cometChemistry.js). The
   * cap and the seeding cooldown still apply (spawnBlocked). False when one
   * is already out or the cap is reached.
   */
  hasten(inMs = 15000) {
    if (this.state !== "idle" || this.nextAt === null) return false;
    this.nextAt = Math.min(this.nextAt, this.playMs + inMs);
    return true;
  }

  _tryspawn() {
    if (this.nextAt === null || this.playMs < this.nextAt) return;
    if (this.scene.world?.scale !== "galactic") return;
    const s = this.scene;
    const blocked = spawnBlocked({
      worldsSeeded: this._worldsSeeded(),
      lastSeedAt: s.universe?.eventRewards?.seedLife,
      now: Date.now(),
      busy: !!(s.cosmicEventSystem?.active || s.situationDirector?.active || s.inputSystem?.isMinigameActive),
    });
    if (blocked === "cap") { this.nextAt = null; return; }
    if (blocked) return; // busy or cooling down: try again next frame
    this._spawn();
  }

  _spawn() {
    const p = this.scene.player;
    const angle = Math.random() * Math.PI * 2;
    const dist = Phaser.Math.Between(...LIFE_COMET.SPAWN_DIST);
    const x = p.x + Math.cos(angle) * dist;
    const y = p.y + Math.sin(angle) * dist;
    // Drifting slowly across the line of sight, so it doesn't run from you.
    const drift = angle + Math.PI / 2 + (Math.random() - 0.5);
    this.comet = { x, y, vx: Math.cos(drift) * 35, vy: Math.sin(drift) * 35, freeMs: 0, towedMs: 0, thrownMs: 0, wasThrown: false };
    this.state = "free";
    this._makeComet();
    playSfx("alert");
    narrate(pick(CURATOR.lifeComet.announce(compass(x - p.x, y - p.y))), "awe");
  }

  _updateFree(delta, dt) {
    const c = this.comet;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (c.wasThrown) {
      // A missed throw drifts; it's still melting, and it can be caught again.
      if (this._melt(delta)) return;
    } else {
      c.freeMs += delta;
      if (c.freeMs >= LIFE_COMET.FREE_MS) { this._drop(); return; }
    }
    const p = this.scene.player;
    if (Phaser.Math.Distance.Between(p.x, p.y, c.x, c.y) < LIFE_COMET.CATCH_RADIUS) {
      this.state = "towed";
      c.vx = 0; c.vy = 0;
      this.gfx?.label?.setVisible(false);
      playSfx("scanComplete");
      narrate(pick(CURATOR.lifeComet.caught), "awe");
    }
  }

  _updateTowed(delta, dt) {
    if (this._melt(delta)) return;
    // A soft spring to a point behind the ship.
    const c = this.comet;
    const p = this.scene.player;
    const h = this._heading();
    const tx = p.x - Math.cos(h) * TOW_DISTANCE;
    const ty = p.y - Math.sin(h) * TOW_DISTANCE;
    c.vx += ((tx - c.x) * 18 - c.vx * 7) * dt;
    c.vy += ((ty - c.y) * 18 - c.vy * 7) * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
  }

  /** [F] inside a star system (InputSystem decides via releaseAction). */
  release() {
    if (this.state !== "towed") return;
    const c = this.comet;
    const p = this.scene.player;
    const h = this._heading();
    const speed = (p.body?.velocity?.length?.() ?? 0) + LIFE_COMET.THROW_BOOST;
    c.x = p.x + Math.cos(h) * 40;
    c.y = p.y + Math.sin(h) * 40;
    c.vx = Math.cos(h) * speed;
    c.vy = Math.sin(h) * speed;
    c.thrownMs = 0;
    this.state = "thrown";
    playSfx("alert");
    narrate(pick(CURATOR.lifeComet.thrown));
  }

  _updateThrown(delta, dt) {
    if (this._melt(delta)) return;
    const c = this.comet;
    const planets = this._planets();

    // Gentle aim assist: bend toward the nearest world that can bear life
    // inside the cone ahead - at most MAX_TURN per second, so a straight
    // throw stays straight and a near miss still lands.
    const speed = Math.hypot(c.vx, c.vy);
    let heading = Math.atan2(c.vy, c.vx);
    const target = aimTarget({ x: c.x, y: c.y, heading }, planets, this._seededIds());
    if (target) {
      const want = Math.atan2(target.y - c.y, target.x - c.x);
      const diff = Phaser.Math.Angle.Wrap(want - heading);
      heading += Phaser.Math.Clamp(diff, -MAX_TURN * dt, MAX_TURN * dt);
      c.vx = Math.cos(heading) * speed;
      c.vy = Math.sin(heading) * speed;
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.thrownMs += delta;

    const hit = planets.find((pl) => Math.hypot(pl.x - c.x, pl.y - c.y) < pl.r);
    if (hit) { this._impact(hit); return; }

    if (c.thrownMs >= LIFE_COMET.THROW_MS) {
      // A miss: it slows to a drift and can be caught again.
      c.vx *= 0.12;
      c.vy *= 0.12;
      c.wasThrown = true;
      this.state = "free";
    }
  }

  /** Advance the melt; true if it boiled away (and the comet is gone). */
  _melt(delta) {
    const c = this.comet;
    const prev = LIFE_COMET.MELT_MS - c.towedMs;
    c.towedMs += delta;
    const left = LIFE_COMET.MELT_MS - c.towedMs;
    const warn = crossedWarning(prev, left);
    // The fifteen-second warning replaces a minute warning still waiting.
    if (warn === 60000) narrate(pick(CURATOR.lifeComet.melting60), undefined, { topic: "comet" });
    if (warn === 15000) narrate(pick(CURATOR.lifeComet.melting15), "grim", { topic: "comet" });
    if (left > 0) return false;
    this.scene.anomalySystem?.playResolutionEffect?.(c.x, c.y, COLOR, 1);
    narrate(pick(CURATOR.lifeComet.melted), "grim");
    this._drop();
    return true;
  }

  // Comet gone (melted, left, lost, dropped by a scale change): back to idle.
  _drop() {
    this._destroyComet();
    this.comet = null;
    this.state = "idle";
    this._schedule();
  }

  // -------------------------------------------------------- scale / loss

  /** Called from _enterScale after the player has been placed. */
  onScaleChanged() {
    const before = this.state;
    this._destroyComet();
    this._destroyRings();
    this._destroyBirth();
    this.state = cometAfterScaleChange(before);
    if (this.state === "towed") {
      // Re-attach behind the ship at the new scale.
      const p = this.scene.player;
      const h = this._heading();
      Object.assign(this.comet, { x: p.x - Math.cos(h) * TOW_DISTANCE, y: p.y - Math.sin(h) * TOW_DISTANCE, vx: 0, vy: 0 });
      this._makeComet();
      this.gfx.label?.setVisible(false);
    } else if (before !== "idle") {
      this.comet = null;
      this._schedule();
    }
  }

  /** The ship was destroyed: a towed comet goes down with it. */
  onShipLost() {
    if (this.state !== "towed") return;
    narrate(pick(CURATOR.lifeComet.lostWithShip), "grim");
    this._drop();
  }

  // ------------------------------------------------------------- impact

  _impact(planet) {
    const c = this.comet;
    this._destroyComet();
    this.comet = null;

    if (!canBearLife(planet.objectClass)) {
      // A dead world: a burst of steam, and nothing.
      this.scene.anomalySystem?.playResolutionEffect?.(c.x, c.y, 0xdff6ff, 2); // booms by itself
      narrate(pick(CURATOR.lifeComet.brokeUp));
      this.state = "idle";
      this._schedule();
      return;
    }

    this.state = "birth";
    const token = {};
    this.birth = { token, planet, t: 0, plan: null, branchAt: null, fx: this._makeBirthFx(planet) };
    this._flash();

    const world = this.scene.world;
    const anchor = this.scene.descentStack?.[0];
    const seed = this.scene.universe?.seed ?? "seed";
    const payload = {
      galaxyId: world.path[0],
      starId: world.path[1],
      planetId: planet.id,
      planetClass: planet.objectClass,
      planetName: planet.name,
      galaxyX: anchor?.playerX ?? 0,
      galaxyY: anchor?.playerY ?? 0,
    };
    if (world.path.length !== 2 || !isPlanetOfStar(seed, payload.starId, planet.id) || !this.scene.onSeedLife) {
      this._onResult(token, { ok: false, reason: "That world can't be found" });
      return;
    }
    const timeout = new Promise((resolve) => setTimeout(() => resolve({ ok: false }), RESULT_TIMEOUT_MS));
    Promise.race([this.scene.onSeedLife(payload), timeout])
      .catch(() => ({ ok: false }))
      .then((result) => this._onResult(token, result));
  }

  _onResult(token, result) {
    // The Curator speaks even if the player has already left the system.
    const plan = birthPlan(result);
    if (result?.ok) {
      narrateOnce("first-seeding", CURATOR.lifeComet.birth[0], "awe") || narrate(pick(CURATOR.lifeComet.birth), "awe");
      // The scene's copy of the universe refreshes a beat later, so trust the
      // count the server just returned.
      const seededNow = result.worldsSeeded ?? this._worldsSeeded();
      if (seededNow >= LIFE_COMET.CAP) narrateOnce("life-comet-capped", CURATOR.lifeComet.capped[0]);
    } else {
      narrate(pick(CURATOR.lifeComet.refused), "grim");
      this.scene.events?.emit?.("hint", { message: plan.reason, variant: "warn", duration: 6000 });
    }
    if (this.birth?.token === token) this.birth.plan = plan;
  }

  // ---------------------------------------------------------- birth fx

  _flash() {
    const s = this.scene;
    s.cameras.main.flash(260, 200, 255, 235, false);
    if (getSettings().cameraShake) s.cameras.main.shake(320, 0.004);
    playSfx("boom", 2, 0.8);
  }

  _makeBirthFx(planet) {
    const s = this.scene;
    const { x, y, r, objectClass } = planet;
    const rand = Phaser.Math.RND;

    const shock = s.add.circle(x, y, r, 0x000000, 0).setStrokeStyle(3, 0xeafff6, 0.9).setDepth(-0.4);

    const water = s.add.graphics({ x, y }).setDepth(-0.9).setAlpha(0);
    if (objectClass === "ocean") {
      water.fillStyle(0x2a66cc, 0.75).fillCircle(0, 0, r * 0.97);
    } else if (objectClass === "desert" || objectClass === "ice") {
      water.lineStyle(Math.max(2, r * 0.12), 0x4a8fe0, 0.8).strokeCircle(0, 0, r * 0.88);
    } else {
      water.fillStyle(0x3d7fd6, 0.45).fillCircle(0, 0, r * 0.97);
    }

    const life = s.add.graphics({ x, y }).setDepth(-0.85).setAlpha(0);
    const patches = objectClass === "terran" || objectClass === "ocean" ? 10 : 6;
    for (let i = 0; i < patches; i++) {
      const a = rand.angle() * (Math.PI / 180);
      const d = Math.sqrt(rand.frac()) * r * 0.7;
      life.fillStyle(i % 2 ? 0x4fbf6a : 0x3f9a55, 0.75)
        .fillCircle(Math.cos(a) * d, Math.sin(a) * d, r * (0.1 + rand.frac() * 0.14));
    }
    life.lineStyle(Math.max(1.5, r * 0.07), 0xffffff, 0.45).strokeEllipse(0, -r * 0.15, r * 1.55, r * 0.42);

    // Night side: away from the system's star, which sits at the origin.
    const away = Math.atan2(y, x);
    const night = s.add.graphics({ x, y }).setDepth(-0.8).setAlpha(0);
    night.fillStyle(0x02030a, 0.55).slice(0, 0, r * 0.98, away - Math.PI / 2, away + Math.PI / 2).fillPath();
    const cities = [];
    for (let i = 0; i < 14; i++) {
      const a = away + (rand.frac() - 0.5) * Math.PI * 0.85;
      const d = r * (0.2 + rand.frac() * 0.7);
      cities.push(s.add.circle(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.4 + rand.frac() * 1.2, 0xffd27a, 1)
        .setDepth(-0.75).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD));
    }
    return { shock, water, life, night, cities };
  }

  _updateBirth(delta) {
    const b = this.birth;
    if (!b) { this.state = "idle"; this._schedule(); return; }
    b.t += delta;
    const t = b.t;
    const fx = b.fx;

    // 1. The impact's shockwave.
    const k = clamp01(t / 900);
    fx.shock.setScale(1 + k * 3).setAlpha(1 - k);

    // 2. Water spreads.
    const water = clamp01((t - WATER_AT) / WATER_MS);

    // The server's answer decides what follows (held on water until it comes).
    if (b.plan && b.branchAt === null && t >= BRANCH_AT) b.branchAt = t;
    if (b.branchAt === null) {
      fx.water.setAlpha(water);
      return;
    }
    const since = t - b.branchAt;

    if (b.plan.stages.includes("recede")) {
      fx.water.setAlpha(1 - clamp01(since / 2000));
      if (since >= 2200) this._endBirth();
      return;
    }

    // 3. Life, 4. fire - then the overlay fades so the world looks like itself.
    const fade = 1 - clamp01((since - 7000) / 2500);
    fx.water.setAlpha(fade);
    fx.life.setAlpha(clamp01(since / 2500) * fade);
    fx.night.setAlpha(clamp01((since - 2800) / 1500) * fade);
    const lit = Math.floor(clamp01((since - 3200) / 2500) * fx.cities.length);
    fx.cities.forEach((c, i) => c.setAlpha(i < lit ? fade : 0));
    if (since >= 9500) this._endBirth();
  }

  _endBirth() {
    this._destroyBirth();
    this.state = "idle";
    this._schedule();
  }

  _destroyBirth() {
    const fx = this.birth?.fx;
    if (fx) {
      [fx.shock, fx.water, fx.life, fx.night, ...fx.cities].forEach((o) => o?.destroy?.());
    }
    this.birth = null;
  }

  // ------------------------------------------------------- comet visuals

  _makeComet() {
    const s = this.scene;
    const c = this.comet;
    const low = s.graphicsQualityLow;
    const head = s.add.circle(c.x, c.y, 7, 0xeafff6, 1).setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
    const glow = s.add.circle(c.x, c.y, 24, COLOR, low ? 0.2 : 0.32).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    const tail = low
      ? null
      : s.add.particles(c.x, c.y, "evtex:spark", {
        speed: { min: 8, max: 30 },
        scale: { start: 0.4, end: 0 },
        lifespan: { min: 700, max: 1500 },
        frequency: s.graphicsQualityMedium ? 70 : 35,
        blendMode: "ADD",
        tint: [COLOR, 0xffffff, 0xb8ffe6],
      }).setDepth(6);
    const light = !low ? s.lights.addLight(c.x, c.y, 320, COLOR, s.graphicsQualityMedium ? 1 : 1.5) : null;
    const tether = s.add.graphics().setDepth(5);
    const label = s.add.text(c.x, c.y - 46, "LIFE COMET\nFLY INTO IT TO CATCH IT", {
      fontFamily: FONTS.cond,
      fontSize: "13px",
      color: PALETTE.oiii,
      align: "center",
      backgroundColor: "#0c0d12",
      padding: { x: 8, y: 5 },
    }).setOrigin(0.5).setDepth(1000);
    this.gfx = { head, glow, tail, light, tether, label };
  }

  _drawComet() {
    const g = this.gfx;
    const c = this.comet;
    if (!g || !c) return;
    g.head.setPosition(c.x, c.y);
    g.glow.setPosition(c.x, c.y).setScale(1 + Math.sin(this.playMs / 260) * 0.08);
    g.tail?.setPosition(c.x, c.y);
    g.light?.setPosition(c.x, c.y);
    g.label.setPosition(c.x, c.y - 46);
    g.tether.clear();
    if (this.state === "towed") {
      const p = this.scene.player;
      g.tether.lineStyle(2, COLOR, 0.55).lineBetween(p.x, p.y, c.x, c.y);
      g.tether.lineStyle(6, COLOR, 0.12).lineBetween(p.x, p.y, c.x, c.y);
    }
  }

  _destroyComet() {
    const g = this.gfx;
    if (!g) return;
    ["head", "glow", "tail", "tether", "label"].forEach((k) => g[k]?.destroy?.());
    if (g.light) this.scene.lights.removeLight(g.light);
    this.gfx = null;
  }

  // While a comet is in tow inside a system: a soft green ring on every world
  // that can bear life (grey on one that already carries your seed).
  _drawRings() {
    const show = this.state === "towed" && this.scene.world?.scale === "planetary";
    if (!show) { this._destroyRings(); return; }
    if (this.playMs - this.ringsAt < RINGS_EVERY_MS && this.rings) return;
    this.ringsAt = this.playMs;
    if (!this.rings) this.rings = this.scene.add.graphics().setDepth(-0.5);
    const seeded = this._seededIds();
    this.rings.clear();
    for (const pl of this._planets()) {
      if (!canBearLife(pl.objectClass)) continue;
      const taken = seeded.has(pl.id);
      this.rings.lineStyle(2, taken ? 0x7a7f8c : 0x5fe08a, taken ? 0.35 : 0.55).strokeCircle(pl.x, pl.y, pl.r + 18);
    }
  }

  _destroyRings() {
    this.rings?.destroy();
    this.rings = null;
    this.ringsAt = -Infinity;
  }

  destroy() {
    this._destroyComet();
    this._destroyRings();
    this._destroyBirth();
    this.comet = null;
    this.state = "idle";
  }
}
