// src/components/game/world/civPlacement.pinned.test.js
//
// A people seeded with a life comet lives exactly where the comet struck: the
// server stores the pin (civ.home), and placement honours it at every scale
// the people climbs to.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  homeGalaxyId, homeStarId, civHost, civAnchorObject, civVisibleAt, civHostStructureAt,
} from "./civPlacement.js";
import { generateScaleObjects, generateSystem, worldSeed } from "./worldScales.js";

const SEED = "pin-test";

function findPin() {
  for (let cx = 0; cx < 6; cx++) {
    const gal = generateScaleObjects(SEED, cx, 0, "galactic").find((o) => o.category === "galaxy");
    if (!gal) continue;
    for (let sx = -2; sx <= 2; sx++) {
      const star = generateScaleObjects(worldSeed(SEED, "stellar", [gal.id]), sx, 0, "stellar")
        .find((o) => o.category === "star");
      if (!star) continue;
      const planets = generateSystem(worldSeed(SEED, "planetary", [gal.id, star.id]))
        .filter((o) => o.category === "planet");
      return { gal: gal.id, star: star.id, planet: planets[planets.length - 1] };
    }
  }
  throw new Error("no pin found");
}

const PIN = findPin();
const civ = (type) => ({
  id: "civ_seed_1",
  type,
  location: { x: 99999, y: 99999 },
  home: { path: [PIN.gal, PIN.star], planetId: PIN.planet.id, planetName: PIN.planet.name },
});

test("a pinned Type0 lives on exactly its pinned world", () => {
  assert.deepEqual(civHost(SEED, civ("Type0")), [PIN.gal, PIN.star]);
  assert.equal(civAnchorObject(SEED, civ("Type0")).id, PIN.planet.id);
  assert.equal(civVisibleAt(SEED, civ("Type0"), { scale: "planetary", path: [PIN.gal, PIN.star] }), true);
  assert.equal(civHostStructureAt(SEED, civ("Type0"), { scale: "galactic", path: [] }), PIN.gal);
  assert.equal(civHostStructureAt(SEED, civ("Type0"), { scale: "stellar", path: [PIN.gal] }), PIN.star);
});

test("a pinned Type2 encloses its pinned star", () => {
  assert.deepEqual(civHost(SEED, civ("Type2")), [PIN.gal]);
  assert.equal(civAnchorObject(SEED, civ("Type2")).id, PIN.star);
});

test("a pinned Type3 is its pinned galaxy", () => {
  assert.equal(civAnchorObject(SEED, civ("Type3")).id, PIN.gal);
});

test("the pin beats the location", () => {
  assert.equal(homeGalaxyId(SEED, civ("Type0")), PIN.gal);
  assert.equal(homeStarId(SEED, civ("Type0"), PIN.gal), PIN.star);
});

test("unpinned civs are unchanged", () => {
  const plain = { id: "civ_abc", type: "Type0" };
  const gal = homeGalaxyId(SEED, plain.id);
  const star = homeStarId(SEED, plain.id, gal);
  assert.deepEqual(civHost(SEED, plain), star ? [gal, star] : [gal]);
});
