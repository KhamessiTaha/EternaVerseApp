// src/components/game/minigames/kit.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import seedrandom from "seedrandom";
import { makeFloaters, makeSparks, makeRings, rgba, C, W, H } from "./kit.js";
import { PALETTE } from "../ui/theme.js";

test("the stage and palette are pinned", () => {
  assert.equal(W, 1280);
  assert.equal(H, 720);
  assert.equal(C.halpha, PALETTE.halpha);
  assert.equal(C.void, "#05060b");
});

test("rgba converts a palette hex", () => {
  assert.equal(rgba("#F2645E", 0.5), "rgba(242,100,94,0.5)");
});

test("floaters drop after 0.9 s", () => {
  const f = makeFloaters();
  f.add("hit", 0, 0, C.oiii);
  f.update(0.5);
  assert.equal(f.count(), 1);
  f.update(0.5);
  assert.equal(f.count(), 0);
});

test("sparks are deterministic for a seed and gone after their life", () => {
  const snap = () => {
    const s = makeSparks(seedrandom("k"));
    s.add(10, 20, C.sodium, 6, 90, 0.7);
    s.update(0.1);
    return s.list().map((p) => [p.x, p.y]);
  };
  assert.deepEqual(snap(), snap());
  const s = makeSparks(seedrandom("k"));
  s.add(0, 0, C.sodium, 6, 90, 0.7);
  s.update(0.71);
  assert.equal(s.list().length, 0);
});

test("rings expire", () => {
  const r = makeRings();
  r.add(0, 0, C.oiii, 6, 60, 0.6);
  r.update(0.61);
  assert.equal(r.count(), 0);
});
