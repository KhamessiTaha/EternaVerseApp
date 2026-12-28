import { test } from "node:test";
import assert from "node:assert/strict";
import { bakeFamily, bakeSize, bakeKey, scaleForTexture } from "./bakePolicy.js";

const d = (category, objectClass, extra = {}) => ({ id: "x:1", category, objectClass, ...extra });

test("bakeFamily picks the family for planets, stars and remixable galaxies", () => {
  assert.equal(bakeFamily(d("planet", "terran"), "high"), "planet");
  assert.equal(bakeFamily(d("star", "G"), "medium"), "star");
  assert.equal(bakeFamily(d("galaxy", "Sb"), "high"), "galaxy");
  assert.equal(bakeFamily(d("galaxy", "S0"), "high"), "galaxy");
});

test("bakeFamily leaves everything else on its static texture", () => {
  assert.equal(bakeFamily(d("galaxy", "Sb", { edgeOn: true }), "high"), null);
  assert.equal(bakeFamily(d("nebula", "nebula"), "high"), null);
  assert.equal(bakeFamily(d("phenomenon", "quasar"), "high"), null);
  assert.equal(bakeFamily(d("phenomenon", "merger"), "high"), null);
  assert.equal(bakeFamily(d("wonder", "dyson"), "high"), null);
  assert.equal(bakeFamily(d("echo", "fallen"), "high"), null);
  assert.equal(bakeFamily(null, "high"), null);
});

test("low quality bakes nothing", () => {
  for (const desc of [d("planet", "terran"), d("star", "G"), d("galaxy", "Sb")]) {
    assert.equal(bakeFamily(desc, "low"), null);
  }
});

test("bakeSize: high 256, medium 128", () => {
  assert.equal(bakeSize("high"), 256);
  assert.equal(bakeSize("medium"), 128);
});

test("bakeKey includes the phase for galaxies only", () => {
  assert.equal(bakeKey(d("planet", "terran"), "planet", 256, "stellar_peak"), "bake:planet:x:1:256");
  assert.equal(bakeKey(d("galaxy", "Sb"), "galaxy", 128, "dark_ages"), "bake:galaxy:x:1:128:dark_ages");
  assert.notEqual(
    bakeKey(d("galaxy", "Sb"), "galaxy", 128, "dark_ages"),
    bakeKey(d("galaxy", "Sb"), "galaxy", 128, "twilight_era"),
  );
});

test("a swapped texture keeps the object's on-screen size", () => {
  assert.equal(scaleForTexture(0.8, 128, 256), 0.4);
  assert.equal(scaleForTexture(0.5, 256, 128), 1);
});
