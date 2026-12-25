// src/components/game/systems/RumourSystem.js
//
// Rumours in the running game (pure logic in world/rumours.js).
//
// The loop: find a Wonder (or seal a critical tear, or finish the Daily
// Survey) -> the Curator passes on a lead beyond sweep range -> it's a circle
// on the full map and a bearing on the HUD -> fly there -> "this is where it
// pointed" -> Deep Sweep finishes the hunt -> finding it earns the next lead.
//
// Leads only exist at galactic scale (that's where Wonders are). A grant that
// arrives while you're inside a galaxy waits until you come back out.
import { playSfx } from "../audio.js";
import { narrate, pick, CURATOR } from "../narrator.js";
import { wonderKind, isWonderClass } from "../world/wonders.js";
import { setOfKind, setProgress } from "../world/wonderSets.js";
import { createRumourStore, pickRumour, bearingTo, HABITAT_PHRASE } from "../world/rumours.js";
import { isGenesisActive } from "../firstSession.js";

const TICK_MS = 500;
const NEXT_LEAD_DELAY_MS = 9000;   // after a find: let the reveal card and the Curator's awe line land first
const BACKFILL_DELAY_MS = 25000;   // an existing hunter's first lead, once the session has settled
const DRAW_MARGIN = 2500;          // draw a lead's edge in-world when this close to it

export class RumourSystem {
  constructor(scene) {
    this.scene = scene;
    this.store = createRumourStore(scene.universe?._id ?? scene.universe?.id);
    this.pending = [];             // grant sources waiting for galactic scale
    this._timer = 0;
    this._fullSaid = false;
    this.edge = scene.add.graphics().setDepth(3);

    // Someone who was hunting before rumours existed gets one lead, once.
    if (this.store.fresh && this._foundClasses().size > 0) {
      scene.time.delayedCall(BACKFILL_DELAY_MS, () => this.grant("backfill"));
    }
  }

  _galactic() {
    return (this.scene.world?.scale ?? "galactic") === "galactic";
  }

  /** Wonder kinds collected in this universe (server classes + optimistic discoveries). */
  _foundClasses() {
    const u = this.scene.universe;
    const out = new Set();
    for (const c of u?.research?.classesDiscovered || []) if (isWonderClass(c)) out.add(c);
    for (const d of u?.discoveries || []) if (isWonderClass(d.objectClass)) out.add(d.objectClass);
    return out;
  }

  _isScanned = (id) => !!this.scene.scanSystem?.isScanned(id);

  _where(lead) {
    const b = bearingTo(this.scene.player, lead);
    return `${b.compass}, ${b.sectors} sectors out, ${HABITAT_PHRASE[lead.webClass] ?? "somewhere out there"}.`;
  }

  /**
   * Pass on a new lead. `source` picks the Curator's framing:
   * wonder | anomaly | daily | backfill. Returns true if one was given.
   */
  grant(source = "wonder") {
    const scene = this.scene;
    if (!scene.player || !this._galactic()) {
      if (this.pending.length < 3) this.pending.push(source);
      return false;
    }
    if (this.store.full) {
      if (!this._fullSaid) { this._fullSaid = true; narrate(CURATOR.hunt.rumour.full, "curious"); }
      return false;
    }

    const found = this._foundClasses();
    const lead = pickRumour({
      seed: scene.worldSeed(),
      from: scene.player,
      found,
      isTaken: (id) => this._isScanned(id) || this.store.has(id),
    });
    if (!lead || !this.store.add({ ...lead, source, at: Date.now() })) {
      this.store.touch();
      return false;
    }
    this._fullSaid = false;

    const kind = wonderKind(lead.kind);
    const line = (CURATOR.hunt.rumour[source] ?? CURATOR.hunt.rumour.wonder)(kind?.signature ?? "A signal.", this._where(lead));
    const set = setOfKind(lead.kind);
    const finishes = set && !found.has(lead.kind)
      && setProgress(found).find((s) => s.id === set.id)?.got.length === set.members.length - 1;
    playSfx("signalDetected");
    narrate(finishes ? `${line} ${CURATOR.hunt.rumour.forSet(set.label)}` : line, "curious");
    scene.events.emit("hint", { message: "New lead — open the map [M] to see where it points.", variant: "info", duration: 6000 });
    return true;
  }

  /** A Wonder was scanned: close its lead, and earn the next one. */
  onWonderFound(id) {
    this.store.remove(id);
    // During the Genesis Directive the first Wonder is a step, not the start
    // of a chase: a lead now would pull a new player away from contact and
    // champion. The arc hands one over when it ends (grant("genesis")).
    if (isGenesisActive()) return;
    this.scene.time.delayedCall(NEXT_LEAD_DELAY_MS, () => this.grant("wonder"));
  }

  update(time, delta) {
    this._timer -= delta;
    if (this._timer > 0) return;
    this._timer = TICK_MS;

    const g = this.edge;
    g.clear();
    const p = this.scene.player;
    if (!p || !this._galactic()) return;

    if (this.pending.length && !this.scene.paused) this.grant(this.pending.shift());

    for (const lead of this.store.list()) {
      // Found by stumbling on it rather than by following the lead.
      if (this._isScanned(lead.id)) { this.store.remove(lead.id); continue; }

      const b = bearingTo(p, lead);
      if (b.inside && !lead.arrived) {
        this.store.markArrived(lead.id);
        playSfx("signalLock");
        narrate(pick(CURATOR.hunt.rumour.arrived), "curious");
      }
      // The circle's edge in the world, so crossing into it is visible.
      if (Math.abs(b.dist - lead.r) < DRAW_MARGIN || b.inside) {
        g.lineStyle(3, 0xdfa73f, b.inside ? 0.22 : 0.35);
        g.strokeCircle(lead.x, lead.y, lead.r);
      }
    }
  }

  /** HUD: the nearest lead's bearing, or null. */
  getHud() {
    const p = this.scene.player;
    if (!p || !this._galactic()) return null;
    const leads = this.store.list();
    let best = null;
    for (const lead of leads) {
      const b = bearingTo(p, lead);
      if (!best || b.dist < best.dist) best = b;
    }
    return best && { compass: best.compass, sectors: best.sectors, inside: best.inside, count: leads.length };
  }

  /** Full map: lead circles. Only the circle - never the Wonder itself. */
  getMapData() {
    if (!this._galactic()) return [];
    return this.store.list().map((l) => ({ id: l.id, x: l.x, y: l.y, r: l.r, arrived: l.arrived }));
  }

  /** Codex: every lead, with what the Curator said it sounds like and which set it would serve. */
  list() {
    const p = this.scene.player;
    return this.store.list().map((l) => {
      const set = setOfKind(l.kind);
      return {
        id: l.id,
        signature: wonderKind(l.kind)?.signature ?? "",
        habitat: HABITAT_PHRASE[l.webClass] ?? "",
        setLabel: set?.label ?? null,
        bearing: p && this._galactic() ? bearingTo(p, l) : null,
      };
    });
  }

  clear() {
    this.edge.clear();
  }

  destroy() {
    this.edge?.destroy();
  }
}
