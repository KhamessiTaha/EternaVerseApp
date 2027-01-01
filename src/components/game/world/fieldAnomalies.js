// src/components/game/world/fieldAnomalies.js
//
// Field anomalies: the dormant ones scattered through every world, derived
// from the universe seed on its own stream so nothing else in the chunk shifts
// them. MIRROR of the backend's utils/fieldAnomalies.js - same seedrandom
// (3.0.5), same stream key, same draw order, pinned by the same golden table.
// The server re-derives a chunk to verify every seal.
import seedrandom from "seedrandom";
import { CHUNK_SIZE, ANOMALY_SPAWN_CHANCE } from "../constants.js";
import { CATALOG_IDS } from "../content/anomalyCatalog.js";

// The server accepts any field anomaly below this presence; the client shows
// fewer, following the chunk's turbulence.
export const FIELD_PRESENCE_CAP = 0.95;

export function fieldChunk(seed, cx, cy) {
  const rng = seedrandom(`${seed}#anomaly#${cx}:${cy}`);
  const presence = rng();
  const count = Math.floor(rng() * 2) + 1;
  const anomalies = [];
  for (let i = 0; i < count; i++) {
    const type = CATALOG_IDS[Math.floor(rng() * CATALOG_IDS.length)];
    const severity = Math.floor(rng() * 3) + 1;
    const x = cx * CHUNK_SIZE + rng() * CHUNK_SIZE;
    const y = cy * CHUNK_SIZE + rng() * CHUNK_SIZE;
    anomalies.push({ id: `f:${cx}:${cy}:${i}`, type, severity, x, y });
  }
  return { presence, anomalies };
}

export const fieldPresent = (presence, turbulence) =>
  presence < Math.min(FIELD_PRESENCE_CAP, ANOMALY_SPAWN_CHANCE * turbulence);
