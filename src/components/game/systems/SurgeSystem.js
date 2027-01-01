// src/components/game/systems/SurgeSystem.js
//
// Anomaly Surges: the PUNCTUATION of the loop. Scanning and slingshotting are
// the calm flow; a surge is the spike - every couple of minutes the fabric
// tears in a cluster right on top of you, demanding you drop the flow and
// contain it. Ignore it and the tears SPREAD; seal it fast and you're rewarded
// (full boost, a flourish, the Curator's rare approval). This is the rhythm
// that keeps hours from blurring: calm -> alarm -> engage -> relief.
//
// The server issues every surge (backend utils/surges.js): this system keeps
// the rhythm and asks for one; the tears come back as awake stored anomalies,
// so interaction, hazards, maps and scanning handle them like any other. The
// server also stores two hidden reserve tears per surge; they surface after
// 34 s if the surge is still open (world/surgeModel.js visibleStored), and that
// reveal is the escalation. Spec: docs/superpowers/specs/2027-01-01-anomalies-design.md
import { playSfx } from "../audio.js";
import { musicCue } from "../music.js";
import { narrate, pick, CURATOR } from "../narrator.js";
import { surgeRefused, tallySurge, clampSurgeCount } from "../world/surgeModel.js";

const FIRST_SURGE_DELAY = 95000; // ms of settle time before the first surge
const CALM_MIN = 80000;          // base calm between surges (scaled by stability)
const CALM_MAX = 150000;
const ABANDON_AFTER = 105000;    // give-up window if the player just leaves
const CHECK_INTERVAL = 500;      // ms between (cheap) containment checks

export class SurgeSystem {
  constructor(scene) {
    this.scene = scene;
    // { ids, reserveIds, surgeId, total, startedAt, escalated } once the
    // server has opened it; { pending: true, total, ... } while a Cascade's
    // request is in flight (so the Director reads it as running, not lost).
    this.active = null;
    this.pending = false; // an ambient request in flight
    this.nextAt = FIRST_SURGE_DELAY;
    this._lastCheck = 0;
    this.contained = 0;
    // How the last surge ended ("contained" | "fizzled"), null while one
    // runs: a Cascade Failure is only won by containing its surge.
    this.lastOutcome = null;
    this._destroyed = false;
  }

  getSurge() {
    if (!this.active) return { active: false };
    if (this.active.pending) {
      return { active: true, total: this.active.total, resolved: 0, remaining: this.active.total, escalated: false };
    }
    const { resolved, present } = this._tally();
    return { active: true, total: this.active.total, resolved, remaining: present, escalated: this.active.escalated };
  }

  _stability() {
    return this.scene.universe?.currentState?.stabilityIndex ?? 1;
  }

  update(time) {
    if (this.active) {
      if (this.active.pending) return;
      if (time - this._lastCheck > CHECK_INTERVAL) { this._lastCheck = time; this._tick(time); }
      return;
    }
    if (this.pending || time < this.nextAt) return;
    if (!this._canSurge()) { this.nextAt = time + 15000; return; }
    this._begin(time);
  }

  _canSurge() {
    const s = this.scene;
    return (s.world?.scale ?? "galactic") === "galactic"
      && !s.respawning
      && !s.inputSystem?.isMinigameActive
      && !s.firstLightId
      && s.player
      && this.scene.time.now > (s.player.invulnerableUntil || 0);
  }

  // Ask the server for a surge around the player. Resolves to the response,
  // or { ok: false } - never rejects (GameplayPage's handler swallows errors).
  _request(extra = {}) {
    const p = this.scene.player;
    const ask = this.scene.onRequestSurge;
    if (!ask || !p) return Promise.resolve({ ok: false });
    return Promise.resolve(ask({ x: p.x, y: p.y, ...extra })).catch(() => ({ ok: false }));
  }

  /**
   * Stage a surge on demand, larger than the ambient ones, for
   * SituationDirector. Returns how many live tears it asked for (the server
   * opens exactly that many), or 0 if it can't stage one now.
   *
   * Kept separate from _begin so the ambient rhythm keeps its own cadence and
   * its own narration - a Cascade Failure is announced by the Director with a
   * deadline, not by the routine surge line. If the server refuses, the surge
   * reads as fizzled (the Cascade is lost) with no narration.
   */
  forceSurge(count) {
    if (this.active || this.pending || !this._canSurge()) return 0;
    const n = clampSurgeCount(count);
    const now = this.scene.time.now;
    this.active = { pending: true, ids: [], reserveIds: [], total: n, startedAt: now, escalated: false };
    this.lastOutcome = null;
    // Push the next ambient surge out so the player isn't fighting two.
    this.nextAt = now + CALM_MAX;
    this._request({ count: n, reason: "cascade" }).then((data) => {
      if (this._destroyed || !this.active?.pending) return;
      if (!data?.ok || !data.tears?.length) {
        this.active = null;
        this.lastOutcome = "fizzled";
        return;
      }
      this._open(data);
    });
    return n;
  }

  _begin(time) {
    this.pending = true;
    this._request().then((data) => {
      if (this._destroyed) return;
      this.pending = false;
      if (this.active) return; // a Cascade got there first
      if (!data?.ok || !data.tears?.length) { this.nextAt = surgeRefused(this.scene.time.now ?? time); return; }
      this._open(data);
      playSfx("surgeAlarm");
      this.scene.cameras.main.flash(260, 90, 30, 40, false);
      narrate(pick(CURATOR.surge.start), "warning");
    });
  }

  // The server opened a surge: track its tears and show them now (not on the
  // next React render), so the first containment check already sees them.
  _open(data) {
    const live = data.tears.filter((t) => !t.reserve).map((t) => t.id);
    this.active = {
      ids: live,
      reserveIds: data.tears.filter((t) => t.reserve).map((t) => t.id),
      surgeId: data.surgeId,
      total: live.length,
      startedAt: this.scene.time.now,
      escalated: false,
    };
    this.lastOutcome = null;
    if (data.universe) this.scene.updateFromUniverse?.(data.universe);
  }

  // How many of the surge's tears are sealed vs still out there.
  _tally() {
    const anomalies = this.scene.anomalySystem;
    return tallySurge(this.active.ids, anomalies.resolvedAnomalies, new Set(anomalies.stored.keys()));
  }

  _tick(time) {
    // The reserve tears surfacing is the escalation: count them in, sound it.
    if (!this.active.escalated) {
      const stored = this.scene.anomalySystem.stored;
      const revealed = this.active.reserveIds.filter((id) => stored.has(id));
      if (revealed.length > 0) {
        this.active.escalated = true;
        this.active.ids.push(...revealed);
        this.active.total += revealed.length;
        playSfx("surgeAlarm");
        narrate(pick(CURATOR.surge.escalate), "warning");
      }
    }

    const { resolved, present } = this._tally();
    if (present === 0) {
      // No tears left in-world: contained if the player sealed them all.
      if (resolved >= this.active.total) this._contain();
      else this._fizzle();
      return;
    }
    if (time - this.active.startedAt > ABANDON_AFTER) this._fizzle();
  }

  _contain() {
    this.contained += 1;
    this.lastOutcome = "contained";
    if (this.scene.inputSystem) this.scene.inputSystem.boostEnergy = 100; // reward: full boost
    playSfx("surgeContained");
    musicCue("relief");
    this.scene.cameras.main.flash(320, 80, 220, 180, false);
    narrate(pick(CURATOR.surge.contained), "awe");
    this._end(this.scene.time.now);
  }

  _fizzle() {
    this.lastOutcome = "fizzled";
    narrate(pick(CURATOR.surge.fizzled), "grim");
    this._end(this.scene.time.now);
  }

  _end(time) {
    this.active = null;
    const stability = this._stability();
    // Unstable universes surge more often; calm ones get real breathing room.
    const calm = (CALM_MIN + Math.random() * (CALM_MAX - CALM_MIN)) * (0.55 + stability * 0.6);
    this.nextAt = time + calm;
  }

  destroy() {
    this._destroyed = true;
  }
}
