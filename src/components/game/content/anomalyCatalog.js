// src/components/game/content/anomalyCatalog.js
//
// The twelve anomaly kinds and the game each one opens. MIRROR of the
// backend's utils/anomalyCatalog.js: the ORDER matters, because field
// anomalies draw their type as an index into this list
// (world/fieldAnomalies.js). Reordering changes every field anomaly in every
// world - update both repos and both golden tables together.
// Spec: docs/superpowers/specs/2027-01-01-anomalies-design.md
//
// Colours are muted jewel tones (a false-colour instrument, not arcade neon),
// one distinct hue per kind. `category` mirrors the backend's schema enum.

export const GAME_SCENES = [
  "GravityWellScene",
  "EinsteinRingScene",
  "CascadeReactionScene",
  "WaveformCollapseScene",
  "ExpansionContainmentScene",
  "StructuralRealignmentScene",
  "PolarityBalanceScene",
  "FastRadioBurstScene",
  "PulsarGlitchScene",
  "StrangeMatterScene",
];

export const ANOMALY_CATALOG = [
  { id: "blackHoleMerger", label: "Black hole merger", color: 0x8b7bd8, baseRadius: 15, category: "gravitational", scene: "GravityWellScene" },
  { id: "darkMatterClump", label: "Dark matter clump", color: 0xc77dd8, baseRadius: 14, category: "gravitational", scene: "EinsteinRingScene" },
  { id: "cosmicString", label: "Cosmic string", color: 0xd4a544, baseRadius: 14, category: "structural", scene: "EinsteinRingScene" },
  { id: "supernovaChain", label: "Supernova chain", color: 0xe0824a, baseRadius: 18, category: "stellar", scene: "CascadeReactionScene" },
  { id: "quantumFluctuation", label: "Quantum fluctuation", color: 0x4fd1a5, baseRadius: 10, category: "quantum", scene: "WaveformCollapseScene" },
  { id: "quantumTunneling", label: "Quantum tunneling", color: 0x3fd0c9, baseRadius: 10, category: "quantum", scene: "WaveformCollapseScene" },
  { id: "darkEnergySurge", label: "Dark energy surge", color: 0x5b8dd9, baseRadius: 12, category: "cosmological", scene: "ExpansionContainmentScene" },
  { id: "galacticCollision", label: "Galactic collision", color: 0xe0524a, baseRadius: 16, category: "structural", scene: "StructuralRealignmentScene" },
  { id: "magneticReversal", label: "Magnetic reversal", color: 0x4ec9e0, baseRadius: 13, category: "electromagnetic", scene: "PolarityBalanceScene" },
  { id: "cosmicVoid", label: "Cosmic void", color: 0x6d6ad4, baseRadius: 14, category: "structural", scene: "FastRadioBurstScene" },
  { id: "pulsarGlitch", label: "Pulsar glitch", color: 0xa9cbff, baseRadius: 13, category: "electromagnetic", scene: "PulsarGlitchScene" },
  { id: "strangelet", label: "Strangelet", color: 0xe487e0, baseRadius: 12, category: "quantum", scene: "StrangeMatterScene" },
];

export const CATALOG_IDS = ANOMALY_CATALOG.map((k) => k.id);

const BY_ID = Object.fromEntries(ANOMALY_CATALOG.map((k) => [k.id, k]));

export const anomalyKind = (type) => BY_ID[type] ?? null;

export function sceneForType(type) {
  const kind = BY_ID[type];
  if (!kind) throw new Error(`Unknown anomaly type: ${type}`);
  return kind.scene;
}
