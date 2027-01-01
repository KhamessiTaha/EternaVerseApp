// src/components/game/content/anomalyCatalog.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { ANOMALY_CATALOG, CATALOG_IDS, sceneForType, GAME_SCENES } from "./anomalyCatalog.js";
import { ANOMALY_TYPES, ANOMALY_TYPE_MAP } from "../constants.js";

test("catalog order is pinned (field derivation indexes into it)", () => {
  assert.deepEqual(CATALOG_IDS, [
    "blackHoleMerger", "darkMatterClump", "cosmicString", "supernovaChain",
    "quantumFluctuation", "quantumTunneling", "darkEnergySurge", "galacticCollision",
    "magneticReversal", "cosmicVoid", "pulsarGlitch", "strangelet",
  ]);
});

test("every kind routes to one of the ten games, and every game is used", () => {
  assert.equal(GAME_SCENES.length, 10);
  for (const k of ANOMALY_CATALOG) assert.ok(GAME_SCENES.includes(k.scene), k.id);
  assert.deepEqual(new Set(ANOMALY_CATALOG.map((k) => k.scene)), new Set(GAME_SCENES));
});

test("routing follows the design's table", () => {
  assert.equal(sceneForType("blackHoleMerger"), "GravityWellScene");
  assert.equal(sceneForType("darkMatterClump"), "EinsteinRingScene");
  assert.equal(sceneForType("cosmicString"), "EinsteinRingScene");
  assert.equal(sceneForType("supernovaChain"), "CascadeReactionScene");
  assert.equal(sceneForType("quantumFluctuation"), "WaveformCollapseScene");
  assert.equal(sceneForType("quantumTunneling"), "WaveformCollapseScene");
  assert.equal(sceneForType("darkEnergySurge"), "ExpansionContainmentScene");
  assert.equal(sceneForType("galacticCollision"), "StructuralRealignmentScene");
  assert.equal(sceneForType("magneticReversal"), "PolarityBalanceScene");
  assert.equal(sceneForType("cosmicVoid"), "FastRadioBurstScene");
  assert.equal(sceneForType("pulsarGlitch"), "PulsarGlitchScene");
  assert.equal(sceneForType("strangelet"), "StrangeMatterScene");
  assert.throws(() => sceneForType("nope"));
});

test("the constants are built from the catalog", () => {
  assert.equal(ANOMALY_TYPES[0].type, "blackHoleMerger");
  assert.deepEqual(ANOMALY_TYPES.map((t) => t.type), CATALOG_IDS);
  assert.equal(ANOMALY_TYPE_MAP.pulsarGlitch.color, 0xa9cbff);
  assert.equal(ANOMALY_TYPE_MAP.pulsarGlitch.baseRadius, 13);
  assert.equal(ANOMALY_TYPE_MAP.strangelet.color, 0xe487e0);
  assert.equal(ANOMALY_TYPE_MAP.strangelet.category, "quantum");
  assert.equal(ANOMALY_TYPE_MAP.blackHoleMerger.color, 0x8b7bd8);
});

test("labels are sentence case", () => {
  for (const k of ANOMALY_CATALOG) assert.match(k.label, /^[A-Z][a-z ]+$/, k.label);
});
