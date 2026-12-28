// src/components/game/systems/EchoSystem.js
//
// Legacy echoes in the running game (pure logic in world/echoes.js; the server
// decides and pays for them - backend utils/echoes.js).
//
// The loop: arrive in a new universe -> the Curator says what followed you
// here -> each echo is a coloured circle on the full map and a bearing on the
// HUD -> fly there -> "this is where it's coming from" -> Deep Sweep hears it
// (SignalSystem treats echoes like Wonders) -> scan it -> the reveal.
//
// Echoes live at galactic scale. Unlike rumours, their circles are fixed by
// the server, so nothing here is stored: what's found is on the universe.
import { playSfx } from "../audio.js";
import { musicCue } from "../music.js";
import { narrate, pick, CURATOR } from "../narrator.js";
import { bearingTo } from "../world/rumours.js";
import { unfoundEchoes, echoKind, echoHex, echoTitle, ECHO_KIND_IDS } from "../world/echoes.js";

const TICK_MS = 500;
const ARRIVAL_DELAY_MS = 6000;   // after the scene has settled and spawn lines have played
const DRAW_MARGIN = 2500;        // draw a circle's edge in-world when this close to it
const FOUND_LINE_DELAY_MS = 1400;

export class EchoSystem {
  constructor(scene) {
    this.scene = scene;
    this.arrived = new Set();  // circles entered this session (said once each)
    this._timer = 0;
    this.edge = scene.add.graphics().setDepth(3);
    scene.time.delayedCall(ARRIVAL_DELAY_MS, () => this._hail());
  }

  _galactic() {
    return (this.scene.world?.scale ?? "galactic") === "galactic";
  }

  _isFound = (id) => !!this.scene.scanSystem?.isScanned(id);

  /** Echoes still out there, with their lead circles. */
  unfound() {
    return unfoundEchoes(this.scene.universe, this._isFound).filter((e) => e.lead && Number.isFinite(e.lead.r));
  }

  /** The Curator names what followed you here - once, when the session starts. */
  _hail() {
    const left = this.unfound();
    if (!left.length) return;
    const counts = Object.fromEntries(ECHO_KIND_IDS.map((k) => [k, left.filter((e) => e.kind === k).length]));
    playSfx("signalDetected");
    narrate(CURATOR.echo.arrival(counts), "awe");
    this.scene.events.emit("hint", {
      message: "Echoes of your past universes are out here — open the map [M] to see where.",
      variant: "info",
      duration: 7000,
    });
  }

  update(time, delta) {
    this._timer -= delta;
    if (this._timer > 0) return;
    this._timer = TICK_MS;

    const g = this.edge;
    g.clear();
    const p = this.scene.player;
    if (!p || !this._galactic()) return;

    for (const e of this.unfound()) {
      const b = bearingTo(p, e.lead);
      if (b.inside && !this.arrived.has(e.id)) {
        this.arrived.add(e.id);
        playSfx("signalLock");
        narrate(pick(CURATOR.echo.arrived), "curious");
      }
      if (Math.abs(b.dist - e.lead.r) < DRAW_MARGIN || b.inside) {
        g.lineStyle(3, echoKind(e.kind).color, b.inside ? 0.22 : 0.35);
        g.strokeCircle(e.lead.x, e.lead.y, e.lead.r);
      }
    }
  }

  /** HUD: the nearest echo circle's bearing, or null. */
  getHud() {
    const p = this.scene.player;
    if (!p || !this._galactic()) return null;
    const left = this.unfound();
    let best = null;
    for (const e of left) {
      const b = bearingTo(p, e.lead);
      if (!best || b.dist < best.b.dist) best = { b, e };
    }
    if (!best) return null;
    return {
      compass: best.b.compass,
      sectors: best.b.sectors,
      inside: best.b.inside,
      count: left.length,
      kind: best.e.kind,
      color: echoHex(best.e.kind),
    };
  }

  /** Full map: echo circles, in their own colour - never the echo itself. */
  getMapData() {
    if (!this._galactic()) return [];
    return this.unfound().map((e) => ({
      id: e.id, x: e.lead.x, y: e.lead.y, r: e.lead.r,
      arrived: this.arrived.has(e.id), color: echoHex(e.kind), label: "ECHO",
    }));
  }

  /** The payoff beat. Called by ScanSystem when an echo's scan completes. */
  onEchoFound(target) {
    const scene = this.scene;
    const echo = (scene.universe?.echoes || []).find((e) => e?.id === target.id);
    const kind = echoKind(target.discovery.objectClass);
    const color = kind?.color ?? 0xc9a6ff;

    playSfx("wonder");
    musicCue("found");
    scene.cameras.main.flash(520, (color >> 16) & 255, (color >> 8) & 255, color & 255, false);
    const cam = scene.cameras.main;
    scene.tweens.add({ targets: cam, zoom: cam.zoom * 1.1, duration: 420, ease: "Cubic.easeOut", yoyo: true, hold: 600 });

    // Slower, wider rings than a Wonder's: something arriving from far away.
    for (const [delay, scale] of [[0, 8], [220, 13], [440, 18]]) {
      const ring = scene.add.graphics({ x: target.x, y: target.y }).setDepth(60);
      ring.lineStyle(2.5, color, 0.85);
      ring.strokeCircle(0, 0, 40);
      scene.tweens.add({
        targets: ring, scaleX: scale, scaleY: scale, alpha: 0, delay,
        duration: 1700, ease: "Sine.easeOut", onComplete: () => ring.destroy(),
      });
    }
    if (scene.textures.exists("evtex:spark")) {
      const sparks = scene.add.particles(target.x, target.y, "evtex:spark", {
        speed: { min: 20, max: 140 }, scale: { start: 0.45, end: 0 },
        lifespan: { min: 1400, max: 2600 }, quantity: 36, angle: { min: 0, max: 360 },
        blendMode: "ADD", tint: [color, 0xffffff],
      });
      scene.time.delayedCall(2700, () => sparks.destroy());
    }

    const line = echo && CURATOR.echo.found[echo.kind];
    if (line) scene.time.delayedCall(FOUND_LINE_DELAY_MS, () => narrate(line(echoTitle(echo)), "awe"));
  }

  clear() {
    this.edge.clear();
  }

  destroy() {
    this.edge?.destroy();
  }
}
