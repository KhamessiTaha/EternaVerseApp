import { test } from "node:test";
import assert from "node:assert/strict";
import { EXPLOSION_KINDS, explosionRecipe, cooling, falloff, heard } from "./explosionRecipes.js";

const lum = (hex) => 0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255);

test("every kind has a fireball, debris, a shock ring and a boom", () => {
  for (const kind of EXPLOSION_KINDS) {
    const r = explosionRecipe(kind);
    assert.ok(r.fireball.count > 0, kind);
    assert.ok(r.debris.count > 0, kind);
    assert.ok(r.shock.length > 0, kind);
    assert.ok(r.boom.size >= 1 && r.boom.size <= 3, kind);
    assert.ok(r.reach > 0, kind);
  }
});

test("an unknown kind is a programming error", () => {
  assert.throws(() => explosionRecipe("firecracker"), /unknown explosion/);
});

test("low quality halves the particles and drops smoke and lights", () => {
  const med = explosionRecipe("ship", { quality: "medium" });
  const low = explosionRecipe("ship", { quality: "low" });
  assert.equal(low.fireball.count, Math.max(1, Math.round(med.fireball.count / 2)));
  assert.equal(low.debris.count, Math.max(1, Math.round(med.debris.count / 2)));
  assert.equal(low.smoke, null);
  assert.equal(low.light, null);
  assert.ok(med.smoke && med.light);
});

test("high quality adds particles, never removes layers", () => {
  const med = explosionRecipe("rift", { quality: "medium" });
  const high = explosionRecipe("rift", { quality: "high" });
  assert.ok(high.fireball.count > med.fireball.count);
  assert.ok(high.embers.count >= med.embers.count);
});

test("the supernova is the biggest thing that blows up", () => {
  const sn = explosionRecipe("supernova");
  for (const kind of EXPLOSION_KINDS) {
    if (kind === "supernova") continue;
    const r = explosionRecipe(kind, { severity: 5 });
    assert.ok(sn.fireball.radius > r.fireball.radius, kind);
    assert.ok(sn.reach >= r.reach, kind);
  }
  assert.equal(sn.boom.size, 3);
});

test("a seal grows with the anomaly's severity", () => {
  const s1 = explosionRecipe("seal", { severity: 1 });
  const s5 = explosionRecipe("seal", { severity: 5 });
  assert.ok(s5.fireball.radius > s1.fireball.radius);
  assert.ok(s5.fireball.count > s1.fireball.count);
  assert.ok(s5.shake.intensity > s1.shake.intensity);
});

test("a hit is small: no smoke, no light, the smallest boom", () => {
  const r = explosionRecipe("hit", { quality: "high" });
  assert.equal(r.smoke, null);
  assert.equal(r.light, null);
  assert.equal(r.boom.size, 1);
});

test("fire cools from white through orange to a dark red", () => {
  assert.equal(cooling(0), 0xffffff);
  const samples = [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((t) => cooling(t));
  for (let i = 1; i < samples.length; i++) assert.ok(lum(samples[i]) <= lum(samples[i - 1]), `step ${i}`);
  const end = samples.at(-1);
  assert.ok(((end >> 16) & 255) > (end & 255), "ends reddish");
  assert.ok(lum(end) < 60, "ends dark");
});

test("the kilonova burns blue-white, not orange", () => {
  const mid = cooling(0.4, "blue");
  assert.ok((mid & 255) > ((mid >> 16) & 255), "blue over red");
  const kn = explosionRecipe("kilonova");
  assert.ok(kn.fireball.colors.every((c) => (c & 255) >= ((c >> 16) & 255) - 40));
});

test("cooling clamps outside 0..1", () => {
  assert.equal(cooling(-1), cooling(0));
  assert.equal(cooling(2), cooling(1));
});

test("falloff is 1 at the blast, 0 at the reach, and never rises", () => {
  assert.equal(falloff(0, 1000), 1);
  assert.equal(falloff(1000, 1000), 0);
  assert.equal(falloff(5000, 1000), 0);
  let prev = 1;
  for (let d = 0; d <= 1000; d += 50) {
    const f = falloff(d, 1000);
    assert.ok(f <= prev);
    prev = f;
  }
});

test("you feel a blast only inside its reach, and hear it a little further", () => {
  const r = explosionRecipe("ship");
  const near = heard(r, 0);
  const edge = heard(r, r.reach * 1.5);
  const far = heard(r, r.reach * 3);
  assert.ok(near.shake > 0 && near.vol > 0);
  assert.equal(edge.shake, 0);
  assert.ok(edge.vol > 0 && edge.vol < near.vol);
  assert.equal(far.vol, 0);
  assert.equal(far.shake, 0);
});
