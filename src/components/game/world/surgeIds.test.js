import test from "node:test";
import assert from "node:assert/strict";
import { surgeAnomalyId } from "./surgeIds.js";

// The server's shape check for minor anomaly ids (utils/minorAnomalies.js).
const MINOR_ID_PATTERN = /^-?\d+:-?\d+:\d+$/;

test("surge ids pass the server's minor-anomaly shape check", () => {
  for (const [cx, cy] of [[0, 0], [-3, 7], [12, -40]]) {
    assert.match(surgeAnomalyId(cx, cy, 1798629491374, 0), MINOR_ID_PATTERN);
  }
});

test("a new session never re-issues an id the server has already seen", () => {
  // Both sessions spawn their first tear in the same chunk with seq 0 - the
  // old scheme gave both "3:-2:900", which the server rejected as resolved.
  const yesterday = surgeAnomalyId(3, -2, 1798600000000, 0);
  const today = surgeAnomalyId(3, -2, 1798686400000, 0);
  assert.notEqual(today, yesterday);
});

test("tears spawned in the same millisecond still differ", () => {
  const now = 1798629491374;
  const ids = new Set([0, 1, 2, 3, 4, 5].map((seq) => surgeAnomalyId(0, 0, now, seq)));
  assert.equal(ids.size, 6);
});

test("surge indices can't collide with a chunk's seeded anomalies", () => {
  const index = Number(surgeAnomalyId(0, 0, 1798629491374, 0).split(":")[2]);
  assert.ok(index > 1e9, `index ${index} is in the seeded range`);
});
