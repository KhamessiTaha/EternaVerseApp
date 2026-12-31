// src/components/game/systems/CuratorMarks.js
//
// Where the things the Curator cares about are on the player's screen, in
// viewport px (curator/marks.js does the projection). Read by HUD.getData()
// at its existing ~30 Hz push, so the Eye can glance at your people, the ship,
// the comet, and whatever the pointer is near, and its beam can reach them.
// It never points across scales: your people's mark is the next structure to
// dive into, or nothing if you have to rise first (WaypointSystem.locateCiv).
import { projectMark, nearestNotable, pickPlace } from "../curator/marks.js";
import { isWonderClass } from "../world/wonders.js";
import { civDesignation } from "../utils";

export class CuratorMarks {
  constructor(scene) {
    this.scene = scene;
    this.rect = null;
    this._onResize = () => { this.rect = null; };
    scene.scale?.on?.("resize", this._onResize);
    if (typeof window !== "undefined") window.addEventListener("resize", this._onResize);
  }

  _rect() {
    if (!this.rect) {
      const c = this.scene.game?.canvas;
      if (!c?.getBoundingClientRect) return null;
      const r = c.getBoundingClientRect();
      this.rect = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
    return this.rect;
  }

  getMarks() {
    const s = this.scene;
    const cam = s.cameras?.main;
    const rect = this._rect();
    if (!cam || !rect || !rect.width) return null;
    const view = cam.worldView;
    const at = (p) => projectMark(p, view, rect);

    const ship = s.player ? at({ x: s.player.x, y: s.player.y }) : null;

    // Your people: where the Locator would point, at this scale.
    let people = null;
    const chosenId = s.universe?.chosenCivId;
    const chosen = chosenId ? (s.universe?.civilizations || []).find((c) => c.id === chosenId) : null;
    if (chosen && !chosen.extinct && s.waypointSystem?.locateCiv) {
      const loc = s.waypointSystem.locateCiv(chosen);
      const m = loc.pos ? at(loc.pos) : null;
      people = m ? { ...m, mode: loc.mode } : { on: false, mode: loc.mode };
    }

    // Visible civ beacons (with ids, unlike getMapMarkers()).
    const beacons = [];
    for (const [id, b] of s.civilizationSystem?.beacons ?? []) {
      if (!b.visible) continue;
      const p = b.loc ?? b.data?.location;
      if (!p) continue;
      const m = at(p);
      if (m) beacons.push({ ...m, civId: id, mine: id === chosenId, name: civDesignation(id) });
    }
    const onBeacons = beacons.filter((b) => b.on);
    let civ = null;
    if (onBeacons.length) {
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      civ = nearestNotable({ x: cx, y: cy }, onBeacons, Infinity);
    }

    const sit = s.situationDirector?.getSituation?.();
    const situation = sit && Number.isFinite(sit.x) ? at({ x: sit.x, y: sit.y }) : null;
    const cometM = s.lifeCometSystem?.getMapMarkers?.()?.[0] ?? null;
    const comet = cometM ? at(cometM) : null;
    const eventM = s.cosmicEventSystem?.getMapMarkers?.()?.[0] ?? null;
    const evMark = eventM ? at(eventM) : null;
    const event = evMark ? { ...evMark, kind: eventM.kind } : null;

    // A notable place for a beacon: a found Wonder on screen, else your people's world.
    const wonders = s.world?.scale === "galactic" ? this._wonders(s).map((w) => at(w)).filter(Boolean) : [];
    const place = pickPlace({ wonders, people, ship });

    return { ship, people, civ, situation, comet, event, place, hover: this._hover(s, at, rect, { beacons, comet, event }) };
  }

  // Found Wonders' world positions (the full map lists them the same way).
  _wonders(s) {
    const discoveries = s.universe?.discoveries || [];
    if (this._wonderLen !== discoveries.length) {
      this._wonderLen = discoveries.length;
      this._wonderPts = discoveries
        .filter((d) => (d.category === "wonder" || isWonderClass(d.objectClass)) && d.location)
        .map((d) => ({ x: d.location.x ?? 0, y: d.location.y ?? 0 }));
    }
    return this._wonderPts;
  }

  // Whatever the pointer is near, for "What's that?".
  _hover(s, at, rect, { beacons, comet, event }) {
    const ptr = s.input?.activePointer;
    const gw = s.scale?.width, gh = s.scale?.height;
    if (!ptr || !gw || !gh) return null;
    const pointer = { x: rect.left + ptr.x * (rect.width / gw), y: rect.top + ptr.y * (rect.height / gh) };
    const notables = [];
    for (const chunk of s.chunkSystem?.loadedChunks?.values?.() ?? []) {
      for (const entry of chunk.objects ?? []) {
        const d = entry.descriptor;
        if (!d) continue;
        const m = at(d);
        if (m?.on) notables.push({ x: m.x, y: m.y, kind: "object", name: d.name, category: d.category, objectClass: d.objectClass });
      }
      for (const a of chunk.anomalies ?? []) {
        if (a.resolved) continue;
        const m = at(a);
        if (m?.on) notables.push({ x: m.x, y: m.y, kind: "anomaly" });
      }
    }
    for (const b of beacons) if (b.on) notables.push({ x: b.x, y: b.y, kind: "civ", civId: b.civId, mine: b.mine, name: b.name });
    if (event?.on) notables.push({ x: event.x, y: event.y, kind: "event" });
    if (comet?.on) notables.push({ x: comet.x, y: comet.y, kind: "comet" });
    return nearestNotable(pointer, notables);
  }

  destroy() {
    this.scene.scale?.off?.("resize", this._onResize);
    if (typeof window !== "undefined") window.removeEventListener("resize", this._onResize);
  }
}
