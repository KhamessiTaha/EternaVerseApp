// src/components/game/world/fieldAnomalies.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldChunk, fieldPresent, FIELD_PRESENCE_CAP } from "./fieldAnomalies.js";

const SEED = "golden-seed";

// GOLDEN VECTOR - identical to the backend's tests/fieldAnomalies.test.js.
// Field anomalies are derived, never stored: the server re-derives the chunk to
// verify a seal, so client and server must agree to the draw. The repos are
// separate, so both pin this table. Change derivation -> regenerate -> update BOTH.
const GOLDEN = [
  { chunk: [0, 0], presence: 0.348598, anomalies: [
    { id: "f:0:0:0", type: "pulsarGlitch", severity: 1, x: 59, y: 198 },
    { id: "f:0:0:1", type: "supernovaChain", severity: 3, x: 303, y: 357 },
  ] },
  { chunk: [1, 0], presence: 0.280199, anomalies: [
    { id: "f:1:0:0", type: "supernovaChain", severity: 3, x: 1906, y: 53 },
  ] },
  { chunk: [-3, -2], presence: 0.599961, anomalies: [
    { id: "f:-3:-2:0", type: "blackHoleMerger", severity: 1, x: -2677, y: -1614 },
  ] },
  { chunk: [7, -11], presence: 0.971635, anomalies: [
    { id: "f:7:-11:0", type: "strangelet", severity: 1, x: 7941, y: -10544 },
    { id: "f:7:-11:1", type: "quantumFluctuation", severity: 1, x: 7557, y: -10484 },
  ] },
  { chunk: [-1, 5], presence: 0.388965, anomalies: [
    { id: "f:-1:5:0", type: "strangelet", severity: 1, x: -241, y: 5180 },
  ] },
  { chunk: [12, 12], presence: 0.208676, anomalies: [
    { id: "f:12:12:0", type: "darkMatterClump", severity: 1, x: 12737, y: 12888 },
    { id: "f:12:12:1", type: "quantumTunneling", severity: 2, x: 12875, y: 12574 },
  ] },
];

test("derivation matches the server's golden table", () => {
  for (const row of GOLDEN) {
    const [cx, cy] = row.chunk;
    const { presence, anomalies } = fieldChunk(SEED, cx, cy);
    assert.deepEqual({
      chunk: row.chunk,
      presence: Number(presence.toFixed(6)),
      anomalies: anomalies.map((a) => ({ id: a.id, type: a.type, severity: a.severity, x: Math.round(a.x), y: Math.round(a.y) })),
    }, row);
  }
});

test("presence follows turbulence under the server's cap", () => {
  assert.equal(FIELD_PRESENCE_CAP, 0.95);
  assert.equal(fieldPresent(0.2, 1), true);     // 0.2 < 0.3
  assert.equal(fieldPresent(0.35, 1), false);
  assert.equal(fieldPresent(0.9, 10), true);    // capped at 0.95
  assert.equal(fieldPresent(0.96, 10), false);
  assert.equal(fieldPresent(0.1, 0), false);
});
