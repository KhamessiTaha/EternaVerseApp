import { test } from "node:test";
import assert from "node:assert/strict";
import { galaxyLook } from "./galaxyLook.js";
import { GALAXY_POOLS } from "./sourceLibrary.js";
import { OBJECT_CLASSES } from "../../world/researchValues.js";

const galaxy = (objectClass, i, extra = {}) => ({
  id: `g:test:${i}`, category: "galaxy", objectClass, x: 900, y: 300, rotation: 0, ...extra,
});
const galaxyClasses = Object.entries(OBJECT_CLASSES)
  .filter(([, info]) => info.category === "galaxy")
  .map(([id, info]) => [id, info.morph === "lenticular" ? "elliptical" : info.morph]);

test("galaxyLook is deterministic per id and phase and differs between ids", () => {
  assert.deepEqual(galaxyLook(galaxy("Sb", 1), "stellar_peak"), galaxyLook(galaxy("Sb", 1), "stellar_peak"));
  assert.notDeepEqual(galaxyLook(galaxy("Sb", 1), "stellar_peak"), galaxyLook(galaxy("Sb", 2), "stellar_peak"));
});

test("galaxyLook remixes photos of the galaxy's own morphology", () => {
  for (const [cls, morph] of galaxyClasses) {
    for (let i = 0; i < 100; i++) {
      const l = galaxyLook(galaxy(cls, i), "stellar_peak");
      const tag = `${cls} #${i}`;
      assert.equal(l.family, "galaxy");
      assert.ok(GALAXY_POOLS[morph].includes(l.photoId), `${tag}: photo ${l.photoId}`);
      if (l.photo2Id !== null) {
        assert.ok(GALAXY_POOLS[morph].includes(l.photo2Id), `${tag}: photo2 ${l.photo2Id}`);
        assert.notEqual(l.photo2Id, l.photoId, tag);
      }
      assert.ok(l.swirl >= -0.8 && l.swirl <= 0.8, `${tag}: swirl ${l.swirl}`);
      if (morph === "elliptical") {
        assert.equal(l.swirl, 0, tag);
        assert.equal(l.knots, 0, tag);
      } else {
        assert.ok(l.knots > 0, `${tag}: knots ${l.knots}`);
      }
      assert.equal(typeof l.mirror, "boolean");
    }
  }
});

test("younger eras grade galaxies bluer and older eras redder", () => {
  const mean = (phase) => {
    let sum = 0;
    for (let i = 0; i < 200; i++) {
      const { temperature } = galaxyLook(galaxy("Sc", i), phase);
      assert.ok(temperature >= -1 && temperature <= 1, `${phase}: ${temperature}`);
      sum += temperature;
    }
    return sum / 200;
  };
  const dark = mean("dark_ages");
  const peak = mean("stellar_peak");
  const degenerate = mean("degenerate_era");
  assert.ok(dark < peak && peak < degenerate, `${dark} < ${peak} < ${degenerate}`);
  assert.deepEqual(galaxyLook(galaxy("Sc", 3), "no_such_phase"), galaxyLook(galaxy("Sc", 3), "stellar_peak"));
});

test("galaxyLook declines what it cannot remix", () => {
  assert.equal(galaxyLook(galaxy("Sb", 1, { edgeOn: true }), "stellar_peak"), null);
  for (const cls of ["nebula", "quasar", "merger", "nope"]) {
    assert.equal(galaxyLook(galaxy(cls, 1), "stellar_peak"), null, cls);
  }
});
