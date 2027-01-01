import { ANOMALY_CATALOG } from "./content/anomalyCatalog.js";

export const CHUNK_SIZE = 1000;
export const UNIVERSE_SIZE = 100000;
export const MINIMAP_SIZE = 96;
export const ANOMALY_SPAWN_CHANCE = 0.3;
export const CHUNK_UNLOAD_RADIUS = 3;

export const SCAN_RANGE = 350;          // world units
export const SCAN_DURATION_MS = 1200;   // channel time
export const SCAN_CANCEL_RANGE = SCAN_RANGE * 1.15; // leave range -> cancel

// Mirrors utils/stabilityConfig.js (server is authoritative). Used only to
// decide when to show the CRITICAL overlay; the backend owns real behavior.
export const STABILITY_CRITICAL_THRESHOLD = 0.15;
export const STABILITY_CLEAR_THRESHOLD = 0.25;

// Built from content/anomalyCatalog.js, which owns the twelve kinds, their
// order, colours and the game each one opens (sceneForType).
export const ANOMALY_TYPE_MAP = Object.fromEntries(
  ANOMALY_CATALOG.map(({ id, color, label, baseRadius, category, scene }) => [
    id,
    { color, label, baseRadius, category, scene },
  ])
);

export const ANOMALY_TYPES = ANOMALY_CATALOG.map(({ id, color, label, baseRadius, category, scene }) => ({
  type: id,
  color,
  label,
  baseRadius,
  category,
  scene,
}));