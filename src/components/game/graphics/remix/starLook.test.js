import { test } from "node:test";
import assert from "node:assert/strict";
import { starLook } from "./starLook.js";
import { blackbody } from "./blackbody.js";

const star = (objectClass, i) => ({ id: `s:test:${i}`, category: "star", objectClass, x: 900, y: 300, rotation: 0 });

const TEMPS = {
  O: [30000, 45000], B: [10000, 30000], A: [7500, 10000], F: [6000, 7500],
  G: [5200, 6000], K: [3700, 5200], M: [2400, 3700],
};

test("starLook is deterministic per id and differs between ids", () => {
  assert.deepEqual(starLook(star("G", 1)), starLook(star("G", 1)));
  assert.notDeepEqual(starLook(star("G", 1)), starLook(star("G", 2)));
});

test("each spectral class burns in its own temperature range, coloured as a blackbody", () => {
  for (const [cls, [lo, hi]] of Object.entries(TEMPS)) {
    for (let i = 0; i < 200; i++) {
      const l = starLook(star(cls, i));
      assert.equal(l.family, "star");
      assert.ok(l.temperature >= lo && l.temperature <= hi, `${cls}: ${l.temperature}`);
      assert.deepEqual(l.color, blackbody(l.temperature));
    }
  }
});

test("an unknown spectral class gets a sun-like star", () => {
  const { temperature } = starLook(star("Z", 1));
  assert.ok(temperature >= 5200 && temperature <= 6000);
});

test("blackbody colours run from red to blue", () => {
  const hot = blackbody(40000);
  assert.ok(hot[2] > hot[0], `hot ${hot}`);
  const cool = blackbody(3000);
  assert.ok(cool[0] > cool[2], `cool ${cool}`);
  for (const c of blackbody(5800)) assert.ok(c > 0.85, `sun ${blackbody(5800)}`);
  for (const k of [1000, 3000, 5800, 12000, 40000]) {
    const c = blackbody(k);
    assert.ok(Math.abs(Math.max(...c) - 1) < 1e-9, `normalised at ${k}`);
    for (const v of c) assert.ok(v >= 0 && v <= 1);
  }
});
