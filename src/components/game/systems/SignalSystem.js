// src/components/game/systems/SignalSystem.js
//
// THE HUNT's verb: Deep Sweep [E]. See world/wonders.js for the Wonders it
// finds and docs/superpowers/specs/2026-12-23-the-hunt-design.md for why.
//
// The loop it exists to create: "something's out there" (a quiet SIGNAL
// DETECTED readout) -> sweep -> a WEDGE of likely directions and a distance
// band -> fly the wedge -> sweep again -> warmer / colder -> the wedge narrows
// -> LOCKED -> it comes into view -> scan it -> the reveal.
//
// The single most important rule: the sweep is NOT an arrow. The bearing it
// shows is deliberately off by up to most of the cone (wonders.sweepReading),
// and the cone is wide at range. If this ever points straight at the target,
// it has become the Locator, and the hunt is gone.
import { playSfx } from "../audio.js";
import { musicCue } from "../music.js";
import { narrate, narrateOnce, pick, CURATOR, curatorReact } from "../narrator.js";
import { getShipModifiers } from "../content/upgradeCatalog.js";
import {
  SWEEP_RANGE, SWEEP_COOLDOWN_MS, nearestWonder, sweepReading, trendFor, wonderKind,
} from "../world/wonders.js";
import { nearestEcho, echoKind } from "../world/echoes.js";
import { markBeat, genesisHolds } from "../firstSession.js";

const LOCK_COLOR = 0xdfa73f;
const DETECT_INTERVAL_MS = 600;  // passive "is anything in range" check
const WEDGE_MS = 5000;           // how long a sweep's wedge stays on screen
const READOUT_MS = 12000;        // how long the HUD keeps the last reading
const WEDGE_LEN = 520;           // world units the wedge reaches from the ship

const TREND_COLOR = {
  warmer: 0xf5cf7a,
  colder: 0x5b8dd9,
  steady: 0x4ec9e0,
  new: 0x4ec9e0,
};

const COMPASS = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
const compassOf = (angle) =>
  COMPASS[Math.round((((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

export class SignalSystem {
  constructor(scene) {
    this.scene = scene;
    this.cooldownUntil = 0;
    this.lastSweep = null;     // { at, quiet, targetId, reading, trend, kind }
    this.detected = null;      // { targetId } while a Wonder is in range
    this._detectTimer = 0;

    this.wedge = scene.add.graphics().setDepth(40);
    this.lockRing = scene.add.graphics().setDepth(41);

    this._onKey = () => this.sweep();
    scene.input.keyboard.on("keydown-E", this._onKey);
  }

  _atGalactic() {
    return (this.scene.world?.scale ?? "galactic") === "galactic";
  }

  _range() {
    const u = this.scene.universe;
    return SWEEP_RANGE * getShipModifiers(u?.upgrades, u?.doctrine).scanRange;
  }

  _isFound = (id) => !!this.scene.scanSystem?.isScanned(id);

  /**
   * The nearest thing worth hunting in range - a Wonder or a legacy echo -
   * as one target shape: { id, x, y, dist, signature, color, echo }.
   */
  _nearest() {
    const p = this.scene.player;
    if (!p) return null;
    const range = this._range();
    const cands = [];
    const w = nearestWonder(this.scene.worldSeed(), p.x, p.y, range, this._isFound);
    if (w) {
      cands.push({
        id: w.wonder.id, x: w.wonder.x, y: w.wonder.y, dist: w.dist,
        signature: wonderKind(w.wonder.kind)?.signature ?? "", color: LOCK_COLOR, echo: false,
      });
    }
    const e = nearestEcho(this.scene.universe?.echoes, p.x, p.y, range, this._isFound);
    if (e) {
      const kind = echoKind(e.echo.kind);
      cands.push({
        id: e.echo.id, x: e.echo.x, y: e.echo.y, dist: e.dist,
        signature: kind?.signature ?? "", color: kind?.color ?? LOCK_COLOR, echo: true,
      });
    }
    return cands.sort((a, b) => a.dist - b.dist)[0] ?? null;
  }

  _hint(message, variant = "info", duration = 6000) {
    this.scene.events.emit("hint", { message, variant, duration });
  }

  /** [E]: one sonar ping. Always gives feedback - a silent key feels broken. */
  sweep() {
    const scene = this.scene;
    if (scene.paused || scene.respawning || scene.inputSystem?.isMinigameActive) return;
    const p = scene.player;
    if (!p) return;

    if (!this._atGalactic()) {
      playSfx("uiDenied");
      this._hint("Deep Sweep listens across intergalactic space — ascend [BACKSPACE] to use it.", "info", 5000);
      return;
    }

    const now = scene.time.now;
    if (now < this.cooldownUntil) {
      playSfx("uiDenied");
      return;
    }
    this.cooldownUntil = now + SWEEP_COOLDOWN_MS;
    this._pulse(p.x, p.y);
    markBeat("sweep"); // Genesis Directive: they've used the verb

    const hit = this._nearest();
    if (!hit) {
      playSfx("sweepQuiet");
      this.lastSweep = { at: now, quiet: true };
      narrateOnce("hunt-quiet", pick(CURATOR.hunt.quiet), "curious", { topic: "hunt" });
      return;
    }

    const reading = sweepReading(p, hit, this._range());
    const prev = this.lastSweep && !this.lastSweep.quiet && this.lastSweep.targetId === hit.id
      ? this.lastSweep.reading.dist
      : undefined;
    const trend = trendFor(prev, reading.dist);

    this.lastSweep = { at: now, quiet: false, targetId: hit.id, reading, trend, origin: { x: p.x, y: p.y }, target: hit };

    playSfx(trend === "warmer" ? "sweepWarmer" : trend === "colder" ? "sweepColder" : "sweep");
    if (trend === "warmer" || trend === "colder") curatorReact(trend);
    // One hunt line at a time: a newer reading replaces an older one, and a
    // warmer/colder line is dropped once the trail has moved on.
    const sweep = this.lastSweep;
    const still = () => this.lastSweep === sweep;
    if (reading.band.id === "locked") {
      playSfx("signalLock");
      narrateOnce("hunt-locked", pick(CURATOR.hunt.locked), "awe", { topic: "hunt" });
    } else if (trend === "warmer") {
      narrateOnce("hunt-warmer", pick(CURATOR.hunt.warmer), "amused", { topic: "hunt", stillTrue: still });
    } else if (trend === "colder") {
      narrateOnce("hunt-colder", pick(CURATOR.hunt.colder), "curious", { topic: "hunt", stillTrue: still });
    }
    narrateOnce("hunt-first-sweep", pick(CURATOR.hunt.firstSweep), "curious");
  }

  /** The expanding sonar ring - the sweep's own feedback, hit or miss. */
  _pulse(x, y) {
    const ring = this.scene.add.graphics({ x, y }).setDepth(39);
    ring.lineStyle(2, 0x4ec9e0, 0.8);
    ring.strokeCircle(0, 0, 30);
    this.scene.tweens.add({
      targets: ring, scaleX: 22, scaleY: 22, alpha: 0,
      duration: 1100, ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  update(time, delta) {
    this._detectTimer -= delta;
    if (this._detectTimer <= 0) {
      this._detectTimer = DETECT_INTERVAL_MS;
      this._detect();
    }
    this._drawWedge(time);
    this._drawLock(time);
  }

  /**
   * Passive listening. Quiet by design: it only ever says "something is in
   * range", never where - that's what the sweep is for.
   */
  _detect() {
    if (!this._atGalactic() || !this.scene.player) {
      this.detected = null;
      return;
    }
    const hit = this._nearest();
    const was = this.detected?.targetId;
    this.detected = hit ? { targetId: hit.id } : null;
    if (hit && hit.id !== was) playSfx("signalDetected");
    // The first-signal teaching waits while the Genesis Directive is still on
    // an earlier beat (the guaranteed Wonder is in range from spawn, and this
    // used to talk over the First Light tear). It fires once the arc reaches
    // "Listen", or straight away for anyone not in the arc.
    if (hit && !genesisHolds("sweep")
      && narrateOnce("hunt-first-detect", pick(CURATOR.hunt.firstDetect), "curious")) {
      this._hint("A signal. Press [E] to Deep Sweep — it shows which way, roughly. Sweep again as you fly to see if you're getting warmer.", "info", 9000);
    }
    // A found Wonder stops being hunted the moment it's scanned.
    if (this.lastSweep?.targetId && this._isFound(this.lastSweep.targetId)) this.lastSweep = null;
  }

  _drawWedge(time) {
    const g = this.wedge;
    g.clear();
    const s = this.lastSweep;
    if (!s || s.quiet || !this._atGalactic()) return;
    const age = time - s.at;
    if (age > WEDGE_MS) return;

    const p = this.scene.player;
    const f = 1 - age / WEDGE_MS;
    const color = TREND_COLOR[s.trend] ?? TREND_COLOR.new;
    const { angle, cone } = s.reading;
    const len = Math.min(WEDGE_LEN, s.reading.dist);

    g.fillStyle(color, 0.1 * f);
    g.slice(p.x, p.y, len, angle - cone, angle + cone, false);
    g.fillPath();
    g.lineStyle(1.5, color, 0.65 * f);
    g.lineBetween(p.x, p.y, p.x + Math.cos(angle - cone) * len, p.y + Math.sin(angle - cone) * len);
    g.lineBetween(p.x, p.y, p.x + Math.cos(angle + cone) * len, p.y + Math.sin(angle + cone) * len);
    g.beginPath();
    g.arc(p.x, p.y, len, angle - cone, angle + cone, false);
    g.strokePath();
  }

  /** LOCKED: the Wonder is close enough to point at directly. Ring it. */
  _drawLock(time) {
    const g = this.lockRing;
    g.clear();
    const s = this.lastSweep;
    if (!s || s.quiet || s.reading.band.id !== "locked" || !this._atGalactic()) return;
    if (this._isFound(s.targetId)) return;
    const w = s.target;
    const pulse = 0.5 + 0.5 * Math.sin(time / 220);
    g.lineStyle(2, w.color ?? LOCK_COLOR, 0.45 + 0.45 * pulse);
    g.strokeCircle(w.x, w.y, 190 + pulse * 10);
    // Four ticks pointing in, so it reads as a target lock rather than a halo.
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + time / 2400;
      const r0 = 205 + pulse * 10;
      g.lineBetween(w.x + Math.cos(a) * r0, w.y + Math.sin(a) * r0, w.x + Math.cos(a) * (r0 + 22), w.y + Math.sin(a) * (r0 + 22));
    }
  }

  /** A hunted target was scanned: stop tracking it (the found beat is elsewhere). */
  onTargetFound(id) {
    if (this.lastSweep?.targetId === id) this.lastSweep = null;
    this.wedge.clear();
    this.lockRing.clear();
  }

  /** The reveal. Called by ScanSystem when a Wonder's scan completes. */
  onWonderFound(target) {
    const scene = this.scene;
    const kind = wonderKind(target.discovery.objectClass);
    this.onTargetFound(target.id);

    playSfx("wonder");
    curatorReact("wonder");
    musicCue("found"); // the score brightens and plays the Wonder theme
    scene.cameras.main.flash(420, 223, 167, 63, false);
    const cam = scene.cameras.main;
    const z = cam.zoom;
    scene.tweens.add({ targets: cam, zoom: z * 1.12, duration: 380, ease: "Cubic.easeOut", yoyo: true, hold: 500 });

    // Gold shockwave and a slow spray of sparks from the Wonder itself.
    for (const [delay, scale] of [[0, 9], [160, 14]]) {
      const ring = scene.add.graphics({ x: target.x, y: target.y }).setDepth(60);
      ring.lineStyle(3, 0xdfa73f, 0.9);
      ring.strokeCircle(0, 0, 40);
      scene.tweens.add({
        targets: ring, scaleX: scale, scaleY: scale, alpha: 0, delay,
        duration: 1300, ease: "Cubic.easeOut", onComplete: () => ring.destroy(),
      });
    }
    if (scene.textures.exists("evtex:spark")) {
      const sparks = scene.add.particles(target.x, target.y, "evtex:spark", {
        speed: { min: 60, max: 260 }, scale: { start: 0.5, end: 0 },
        lifespan: { min: 900, max: 1800 }, quantity: 40, angle: { min: 0, max: 360 },
        blendMode: "ADD", tint: [0xdfa73f, 0xffe2b0, kind?.color ?? 0xffffff],
      });
      scene.time.delayedCall(1900, () => sparks.destroy());
    }

    if (kind) scene.time.delayedCall(1400, () => narrate(kind.curator, "awe"));
  }

  /** HUD payload (SignalOverlay). Cheap: no world queries, just state. */
  getSignal() {
    if (!this._atGalactic()) return null;
    const now = this.scene.time.now;
    const cooldown = Math.max(0, (this.cooldownUntil - now) / SWEEP_COOLDOWN_MS);
    const s = this.lastSweep && now - this.lastSweep.at < READOUT_MS ? this.lastSweep : null;

    let reading = null;
    if (s && !s.quiet) {
      reading = {
        band: s.reading.band.id,
        bandLabel: s.reading.band.label,
        trend: s.trend,
        coneDeg: Math.round((s.reading.cone * 180) / Math.PI),
        compass: compassOf(s.reading.angle),
        signature: s.target?.signature ?? "",
        // A legacy echo reads in its own colour, so the player knows before
        // they arrive that this one is from their own past.
        echo: !!s.target?.echo,
        color: s.target?.echo ? `#${s.target.color.toString(16).padStart(6, "0")}` : null,
      };
    }
    return { detected: !!this.detected, cooldown, quiet: !!s?.quiet, reading };
  }

  /**
   * The last sweep, for the full map: where it was taken and which way it
   * pointed. Deliberately no distance - only the band - or the map would
   * become the arrow the sweep refuses to be.
   */
  getMapSignal() {
    const s = this.lastSweep;
    if (!s || s.quiet || !this._atGalactic()) return null;
    return {
      x: s.origin.x, y: s.origin.y,
      angle: s.reading.angle, cone: s.reading.cone,
      band: s.reading.band.id, trend: s.trend,
    };
  }

  /** Cosmic-scale change: a galactic wedge must not linger inside a galaxy. */
  clear() {
    this.wedge.clear();
    this.lockRing.clear();
    this.detected = null;
  }

  destroy() {
    this.scene.input?.keyboard?.off("keydown-E", this._onKey);
    this.wedge?.destroy();
    this.lockRing?.destroy();
  }
}
