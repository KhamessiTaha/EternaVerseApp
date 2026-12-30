// src/components/game/scenes/universe/mapLayers.js
//
// UniverseScene, split by concern: The full map and The Hunt's layer of it (charted space, Wonders, the
// last sweep, leads and echoes), plus the rumour hooks React calls.
//
// Methods, not functions: UniverseScene mixes these onto its prototype, so
// `this` is the scene exactly as it was when they lived in the class body.
import { WONDER_COUNT, isWonderClass } from "../../world/wonders.js";

// The full map's reach in chunks from the player.
export const MAP_VIEW_RADIUS = 9;

export const mapLayersMethods = {
  // Keep renderFullMap but it now just sends data
  renderFullMap() {
    this.fullMapSystem.render(
      this.player,
      this.currentChunk,
      this.chunkSystem.loadedChunks,
      this.anomalySystem.backendAnomalies,
      this.anomalySystem.resolvedAnomalies,
      this.civilizationSystem.getMapMarkers(),
      // Works go on the map too - a beacon you raised an hour ago is only
      // permanent if you can still find it.
      [
        ...this.cosmicEventSystem.getMapMarkers(),
        ...(this.lifeCometSystem?.getMapMarkers() ?? []),
        ...this.artifactSystem.getMapMarkers(),
      ],
      this._huntMapData(),
    );
  },

  /**
   * The Hunt's layer of the full map: charted space, Wonders found, and the
   * last sweep. renderFullMap can run often while the map is open, so the
   * two expensive parts are cached on what actually changes them.
   */
  _huntMapData() {
    const galactic = this.world?.scale === "galactic";
    const { chunkX, chunkY } = this.currentChunk;

    const chartKey = `${chunkX}:${chunkY}:${this.charted?.size ?? 0}`;
    if (this._chartCacheKey !== chartKey) {
      this._chartCacheKey = chartKey;
      this._chartCache = galactic && this.charted ? this.charted.inRadius(chunkX, chunkY, MAP_VIEW_RADIUS) : [];
    }

    const discoveries = this.universe?.discoveries || [];
    if (this._wonderCacheLen !== discoveries.length) {
      this._wonderCacheLen = discoveries.length;
      this._wonderCache = discoveries
        .filter((d) => d.category === "wonder" || isWonderClass(d.objectClass))
        .map((d) => ({ x: d.location?.x ?? 0, y: d.location?.y ?? 0, kind: d.objectClass, name: d.name }));
      this._wonderKinds = new Set(this._wonderCache.map((w) => w.kind)).size;
    }

    return {
      viewRadius: MAP_VIEW_RADIUS,
      galactic,
      charted: this._chartCache,
      chartedCount: this.charted?.size ?? 0,
      wonders: galactic ? this._wonderCache : [],
      wonderKinds: this._wonderKinds ?? 0,
      wonderTotal: WONDER_COUNT,
      signal: this.signalSystem?.getMapSignal() ?? null,
      leads: [...(this.rumourSystem?.getMapData() ?? []), ...(this.echoSystem?.getMapData() ?? [])],
    };
  },

  /**
   * Everything already found in this universe: its discoveries, plus legacy
   * echoes the server marked found (their discovery record can be evicted
   * from the capped list; the echo's foundAt can't).
   */
  _scannedIds(universe) {
    return [
      ...(universe?.discoveries || []).map((d) => d.id),
      ...(universe?.echoes || []).filter((e) => e?.foundAt).map((e) => e.id),
    ];
  },

  /** A new rumour (source: wonder | anomaly | daily). Called from React. */
  grantRumour(source) {
    return this.rumourSystem?.grant(source) ?? false;
  },

  /** The lead log, for the Codex. */
  listRumours() {
    return this.rumourSystem?.list() ?? [];
  },
};
