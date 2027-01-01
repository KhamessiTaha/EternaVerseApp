// src/components/game/content/anomalyCopy.test.js
//
// One anomaly system: anomalies are awake or dormant now, never "critical" or
// "minor". Scans every line the Curator can say. (The stability overlay's own
// "critical" is about the fabric, not an anomaly, and isn't a narrator line.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { CURATOR, TIPS, MUSINGS } from "../narrator.js";

function strings(v, out = []) {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out));
  return out;
}

test("no player-facing line says Critical or minor anomaly", () => {
  const lines = strings([CURATOR, TIPS, MUSINGS]);
  assert.ok(lines.length > 50, `only ${lines.length} lines found`);
  const bad = lines.filter((s) => /\b(critical|minor)\b.*\b(anomal|tear)/i.test(s));
  assert.deepEqual(bad, []);
});
