import { test } from "node:test";
import assert from "node:assert/strict";
import { planetLook } from "./planetLook.js";
import { PLANET_POOLS } from "./sourceLibrary.js";
import { PLANET_CLASSES } from "../../world/worldScales.js";

const planet = (objectClass, i, extra = {}) => ({
  id: `p:test:${i}`, category: "planet", objectClass, x: 900, y: 300, rotation: 0, ...extra,
});
const deg = (rad) => (rad * 180) / Math.PI;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const HUE = {
  terran: [-20, 20], ocean: [-25, 25], desert: [-25, 15], rocky: [-30, 30],
  // Gas giants stay realistic (owner ruling): the tan and blue source giants
  // drift only slightly, so no green or pink Jupiters.
  barren: [-15, 15], ice: [-30, 30], gas: [-15, 15], lava: [-15, 10],
};
const CLOUDS = { terran: [0.3, 0.8], ocean: [0.4, 0.9], ice: [0, 0.3], desert: [0, 0.15] };

test("planetLook is deterministic per id and differs between ids", () => {
  assert.deepEqual(planetLook(planet("terran", 1)), planetLook(planet("terran", 1)));
  assert.notDeepEqual(planetLook(planet("terran", 1)), planetLook(planet("terran", 2)));
});

test("planetLook stays inside each class's palette", () => {
  for (const cls of Object.keys(PLANET_CLASSES)) {
    for (let i = 0; i < 300; i++) {
      const l = planetLook(planet(cls, i));
      const tag = `${cls} #${i}`;
      assert.equal(l.family, "planet");
      assert.ok(PLANET_POOLS[cls].includes(l.mapId), `${tag}: map ${l.mapId}`);
      assert.ok(l.lon >= 0 && l.lon < 1, `${tag}: lon ${l.lon}`);
      assert.ok(l.tilt >= -0.5 && l.tilt <= 0.5, `${tag}: tilt ${l.tilt}`);
      assert.ok(l.zoom >= 0.55 && l.zoom <= 1, `${tag}: zoom ${l.zoom}`);
      const h = deg(l.hueShift);
      assert.ok(h >= HUE[cls][0] - 1e-9 && h <= HUE[cls][1] + 1e-9, `${tag}: hue ${h}`);
      if (cls === "barren") assert.ok(l.saturation <= 0.6, `${tag}: sat ${l.saturation}`);
      if (cls === "gas") assert.ok(l.saturation >= 0.7 && l.saturation <= 1.2, `${tag}: sat ${l.saturation}`);
      if (cls === "ice") {
        assert.ok(l.saturation <= 0.5, `${tag}: sat ${l.saturation}`);
        assert.ok(l.brightness >= 1.15, `${tag}: brightness ${l.brightness}`);
      }

      if (cls === "terran" && l.mapId !== "earth") assert.ok(l.oceanLevel >= 0.3 && l.oceanLevel <= 0.55, tag);
      else if (cls === "ocean" && l.mapId !== "earth") assert.ok(l.oceanLevel >= 0.55 && l.oceanLevel <= 0.75, tag);
      else assert.equal(l.oceanLevel, 0, `${tag}: ocean ${l.oceanLevel}`);
      assert.equal(l.oceanColor.length, 3);

      if (cls === "lava") assert.ok(l.emissive >= 0.6 && l.emissive <= 1, tag);
      else assert.equal(l.emissive, 0, tag);

      const [lo, hi] = CLOUDS[cls] ?? [0, 0];
      assert.ok(l.cloudCover >= lo && l.cloudCover <= hi, `${tag}: clouds ${l.cloudCover}`);
      assert.equal(l.cloudMapId, l.cloudCover > 0 ? "earthClouds" : null, tag);

      if (["rocky", "barren", "lava"].includes(cls)) assert.equal(l.atmoThickness, 0, tag);
      assert.equal(l.atmoColor.length, 3);
      if (cls !== "gas") assert.equal(l.ring, null, `${tag}: ring`);
    }
  }
});

test("about a third of gas giants have rings", () => {
  let rings = 0;
  for (let i = 0; i < 1000; i++) {
    const { ring } = planetLook(planet("gas", i));
    if (ring) {
      rings++;
      assert.ok(ring.inner > 1 && ring.inner < ring.outer, "ring sits outside the disc");
      assert.equal(ring.tint.length, 3);
    }
  }
  assert.ok(rings / 1000 >= 0.28 && rings / 1000 <= 0.42, `ring rate ${rings / 1000}`);
});

test("the baked light points at the system's star whatever the sprite's rotation", () => {
  const a = planetLook(planet("rocky", 1, { x: 1000, y: 0, rotation: 0 })).light;
  assert.ok(near(a[0], -1) && near(a[1], 0), `unrotated ${a}`);
  const b = planetLook(planet("rocky", 1, { x: 1000, y: 0, rotation: Math.PI / 2 })).light;
  assert.ok(near(b[0], 0) && near(b[1], 1), `rotated ${b}`);
  const c = planetLook(planet("rocky", 1, { x: 0, y: 0 })).light;
  assert.ok(near(c[0], -Math.SQRT1_2, 1e-4) && near(c[1], -Math.SQRT1_2, 1e-4), `default ${c}`);
  for (let i = 0; i < 50; i++) {
    const [x, y] = planetLook(planet("gas", i, { x: i * 37 - 900, y: 400 - i * 13, rotation: i })).light;
    assert.ok(near(Math.hypot(x, y), 1), "unit length");
  }
});

test("an unknown planet class falls back to a rocky look instead of throwing", () => {
  const l = planetLook(planet("mystery", 1));
  assert.ok(PLANET_POOLS.rocky.includes(l.mapId));
});
