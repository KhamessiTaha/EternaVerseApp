import { test } from "node:test";
import assert from "node:assert/strict";
import { ringLayout, EYE } from "./menuSky.js";

test("the Wonders ring is a tilted ellipse round the Eye, its far half behind it", () => {
  const pts = ringLayout(12, 0);
  assert.equal(pts.length, 12);
  assert.deepEqual([EYE.x, EYE.y], [1330, 455]);
  assert.ok(Math.abs(pts[0].x - (1330 + 360 * Math.cos(-0.14))) < 1e-6);
  assert.ok(Math.abs(pts[0].y - (455 + 360 * Math.sin(-0.14))) < 1e-6);
  // Slots 0 and 6 sit on the rim (z ~ 0); five pass behind and five in front.
  assert.equal(pts.filter((p) => p.z < -1e-9).length, 5);
  assert.equal(pts.filter((p) => p.z > 1e-9).length, 5);
  assert.ok(pts.every((p) => p.depth >= 0.5 && p.depth <= 1));
});

test("the ring turns with its angle", () => {
  const a = ringLayout(12, 0)[0];
  const b = ringLayout(12, Math.PI / 2)[0];
  assert.ok(b.z > 0.99, "a quarter turn brings slot 0 to the front");
  assert.notEqual(a.x, b.x);
});
