import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SHELLS, CHANDRASEKHAR, coreMass, forgeReadout, shellsVisible, FORGED, shockArrivalMs, blastDamage,
  REMNANT_MAX, SHOCK_SPEED,
} from "./forge.js";

test("the shells run from hydrogen outside to the iron core", () => {
  assert.equal(SHELLS[0].symbol, "H");
  assert.equal(SHELLS.at(-1).symbol, "Fe");
  for (let i = 1; i < SHELLS.length; i++) assert.ok(SHELLS[i].r < SHELLS[i - 1].r, SHELLS[i].symbol);
  for (const s of SHELLS) assert.match(s.color, /^#[0-9a-fA-F]{6}$/);
});

test("the iron core grows from 1.20 to the Chandrasekhar limit", () => {
  assert.equal(CHANDRASEKHAR, 1.44);
  assert.equal(coreMass(0), 1.2);
  assert.equal(coreMass(1), 1.44);
  let prev = 0;
  for (let t = 0; t <= 1; t += 0.05) {
    const m = coreMass(t);
    assert.ok(m >= prev);
    prev = m;
  }
  assert.equal(coreMass(-1), 1.2);
  assert.equal(coreMass(3), 1.44);
});

test("the readout names the core and the limit", () => {
  assert.equal(forgeReadout(0), "Iron core 1.20 of 1.44 solar masses");
  assert.equal(forgeReadout(1), "Iron core 1.44 of 1.44 solar masses");
});

test("the shells show only up close", () => {
  assert.equal(shellsVisible(0), 1);
  assert.equal(shellsVisible(600), 1);
  assert.equal(shellsVisible(900), 0);
  assert.equal(shellsVisible(5000), 0);
  const mid = shellsVisible(750);
  assert.ok(mid > 0 && mid < 1);
});

test("the forged list ends in iron and nickel, and says where gold comes from", () => {
  const syms = FORGED.elements.map((e) => e.symbol);
  assert.ok(syms.includes("Fe") && syms.includes("Ni"));
  assert.ok(!syms.includes("Au"));
  assert.match(FORGED.gold, /neutron stars/);
  for (const e of FORGED.elements) assert.ok(e.name && e.where, e.symbol);
});

test("the shockwave takes time to reach you", () => {
  assert.equal(shockArrivalMs(0), 0);
  assert.equal(shockArrivalMs(SHOCK_SPEED), 1000);
  assert.ok(shockArrivalMs(700) > shockArrivalMs(300));
});

test("blast damage falls off to nothing at 700 units and scales with armour", () => {
  assert.equal(blastDamage(0, 1), 35);
  assert.equal(blastDamage(350, 1), 18);
  assert.equal(blastDamage(700, 1), 0);
  assert.equal(blastDamage(2000, 1), 0);
  assert.ok(blastDamage(100, 0.5) < blastDamage(100, 1));
});

test("remnants are capped", () => {
  assert.equal(REMNANT_MAX, 3);
});
