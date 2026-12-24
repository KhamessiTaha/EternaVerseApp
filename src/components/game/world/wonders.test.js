// src/components/game/world/wonders.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHUNK_SIZE } from "../constants.js";
import { getChunkWeb } from "./densityField.js";
import {
  WONDER_KINDS, WONDER_COUNT, WONDER_CELL_CHUNKS, WONDER_CHANCE, SWEEP_RANGE,
  wonderForCell, wondersInChunk, nearestWonder, sweepReading, coneFor, bandFor,
  trendFor, wrapAngle, wonderKind, isWonderClass, cellOf,
} from "./wonders.js";

const cells = (n) => {
  const out = [];
  for (let x = -n; x < n; x++) for (let y = -n; y < n; y++) out.push([x, y]);
  return out;
};

test("placement is deterministic per seed and cell, and differs across seeds", () => {
  assert.deepEqual(wonderForCell("s1", 3, -2), wonderForCell("s1", 3, -2));
  const a = cells(6).map(([x, y]) => wonderForCell("s1", x, y)?.kind ?? null);
  const b = cells(6).map(([x, y]) => wonderForCell("s2", x, y)?.kind ?? null);
  assert.notDeepEqual(a, b);
});

test("the spawn cell always holds a Wonder, 3-5 chunks out and within sweep range of spawn", () => {
  for (let i = 0; i < 200; i++) {
    const w = wonderForCell(`seed-${i}`, 0, 0);
    assert.ok(w, `seed-${i} has no origin Wonder`);
    assert.ok(w.chunkX >= 3 && w.chunkX <= 5 && w.chunkY >= 3 && w.chunkY <= 5);
    assert.ok(Math.hypot(w.x, w.y) < SWEEP_RANGE, "a first sweep from spawn must hear it");
  }
});

test("roughly WONDER_CHANCE of cells hold a Wonder", () => {
  const all = cells(20).filter(([x, y]) => !(x === 0 && y === 0));
  const share = all.filter(([x, y]) => wonderForCell("density", x, y)).length / all.length;
  assert.ok(Math.abs(share - WONDER_CHANCE) < 0.05, `share was ${share}`);
});

test("a Wonder sits inside its own cell, away from the edges, so neighbours never touch", () => {
  for (const [x, y] of cells(10)) {
    const w = wonderForCell("edges", x, y);
    if (!w) continue;
    const offX = w.chunkX - x * WONDER_CELL_CHUNKS;
    const offY = w.chunkY - y * WONDER_CELL_CHUNKS;
    assert.ok(offX >= 1 && offX <= 6 && offY >= 1 && offY <= 6);
    assert.equal(Math.floor(w.x / CHUNK_SIZE), w.chunkX);
    assert.equal(Math.floor(w.y / CHUNK_SIZE), w.chunkY);
  }
});

test("every Wonder lives in a habitat its kind allows - the astronomy is real", () => {
  for (const [x, y] of cells(25)) {
    const w = wonderForCell("habitat", x, y);
    if (!w) continue;
    assert.equal(w.webClass, getChunkWeb("habitat", w.chunkX, w.chunkY).webClass);
    assert.ok(wonderKind(w.kind).habitat[w.webClass] > 0, `${w.kind} found in a ${w.webClass}`);
  }
});

test("void galaxies only in voids, colliding clusters only in clusters", () => {
  let voids = 0;
  let clusters = 0;
  for (const seed of ["h1", "h2", "h3", "h4"]) {
    for (const [x, y] of cells(25)) {
      const w = wonderForCell(seed, x, y);
      if (w?.kind === "voidGalaxy") { voids++; assert.equal(w.webClass, "void"); }
      if (w?.kind === "bulletCluster") { clusters++; assert.equal(w.webClass, "cluster"); }
    }
  }
  assert.ok(voids > 0 && clusters > 0, "both should occur in a large enough sample");
});

test("all twelve kinds are actually reachable", () => {
  const seen = new Set();
  for (const seed of ["r1", "r2", "r3", "r4", "r5", "r6"]) {
    for (const [x, y] of cells(20)) {
      const w = wonderForCell(seed, x, y);
      if (w) seen.add(w.kind);
    }
  }
  assert.equal(seen.size, WONDER_COUNT);
});

test("catalog integrity: unique ids, every kind has a habitat and the full copy", () => {
  assert.equal(new Set(WONDER_KINDS.map((k) => k.id)).size, WONDER_COUNT);
  for (const k of WONDER_KINDS) {
    const total = k.habitat.void + k.habitat.filament + k.habitat.cluster;
    assert.ok(total > 0, `${k.id} has nowhere to live`);
    assert.ok(typeof k.label === "string" && k.label.length > 2, `${k.id}.label`);
    for (const field of ["signature", "codex", "curator"]) {
      assert.ok(typeof k[field] === "string" && k[field].length > 30, `${k.id}.${field}`);
    }
    assert.ok(k.research >= 100 && k.research <= 250);
    assert.ok(isWonderClass(k.id));
  }
  assert.equal(isWonderClass("Sb"), false);
});

test("wondersInChunk returns the Wonder in its chunk and nothing elsewhere in the cell", () => {
  const w = wonderForCell("chunky", 0, 0);
  const hits = wondersInChunk("chunky", w.chunkX, w.chunkY);
  assert.equal(hits.length, 1);
  const d = hits[0];
  assert.equal(d.id, "won:0:0");
  assert.equal(d.category, "wonder");
  assert.equal(d.rarity, "legendary");
  assert.equal(d.objectClass, w.kind);
  assert.equal(d.research, wonderKind(w.kind).research);
  assert.ok(d.name.length <= 32, "server truncates names at 32");

  let others = 0;
  for (let cx = 0; cx < WONDER_CELL_CHUNKS; cx++) {
    for (let cy = 0; cy < WONDER_CELL_CHUNKS; cy++) {
      if (cx === w.chunkX && cy === w.chunkY) continue;
      others += wondersInChunk("chunky", cx, cy).length;
    }
  }
  assert.equal(others, 0);
});

test("nearestWonder hears the first Wonder from spawn, honours found, and honours range", () => {
  const first = nearestWonder("near", 0, 0, SWEEP_RANGE);
  assert.ok(first);
  // The origin one is the guaranteed hunt, but a neighbouring cell's may be
  // nearer - either way the result must be the true nearest within range.
  assert.ok(first.dist <= Math.hypot(wonderForCell("near", 0, 0).x, wonderForCell("near", 0, 0).y));

  const skipped = nearestWonder("near", 0, 0, SWEEP_RANGE, (id) => id === first.wonder.id);
  assert.ok(!skipped || skipped.wonder.id !== first.wonder.id);
  assert.ok(!skipped || skipped.dist >= first.dist);

  assert.equal(nearestWonder("near", 0, 0, 10), null);
});

test("the sweep never points the true direction outside the wedge it draws", () => {
  const from = { x: 0, y: 0 };
  for (const dist of [200, 1400, 3900, 8000, 15000]) {
    for (const r of [0, 0.25, 0.5, 0.75, 0.999999]) {
      const target = { x: dist * Math.cos(1.1), y: dist * Math.sin(1.1) };
      const reading = sweepReading(from, target, SWEEP_RANGE, () => r);
      const off = Math.abs(wrapAngle(reading.angle - reading.trueAngle));
      assert.ok(off <= reading.cone, `off by ${off} with cone ${reading.cone}`);
      assert.ok(Math.abs(reading.dist - dist) < 1e-6);
    }
  }
});

test("the sweep is a hint far away and nearly exact up close", () => {
  assert.ok(coneFor(15000) > coneFor(3000));
  assert.ok(coneFor(15000) > (25 * Math.PI) / 180, "far: wide enough not to be an arrow");
  assert.ok(coneFor(300) < (6 * Math.PI) / 180, "near: tight enough to trust");
  // Noise actually moves the bearing - otherwise it's just the Locator again.
  const t = { x: 10000, y: 0 };
  const lo = sweepReading({ x: 0, y: 0 }, t, SWEEP_RANGE, () => 0).angle;
  const hi = sweepReading({ x: 0, y: 0 }, t, SWEEP_RANGE, () => 0.999).angle;
  assert.ok(Math.abs(hi - lo) > (10 * Math.PI) / 180);
});

test("bands go LOCKED -> STRONG -> CLEAR -> FAINT with distance", () => {
  assert.equal(bandFor(100).id, "locked");
  assert.equal(bandFor(2000).id, "strong");
  assert.equal(bandFor(6000).id, "clear");
  assert.equal(bandFor(14000).id, "faint");
});

test("warmer/colder ignores jitter but catches real progress", () => {
  assert.equal(trendFor(undefined, 5000), "new");
  assert.equal(trendFor(10000, 9900), "steady");
  assert.equal(trendFor(10000, 8000), "warmer");
  assert.equal(trendFor(3000, 4500), "colder");
});

// GOLDEN VECTOR. The backend's tests/wonders.test.js pins the SAME table for
// the same seed. The server regenerates placement to verify Wonder claims, so
// if client and server ever disagree, real finds get rejected. The two repos
// are separate, so instead of importing each other, both sides assert these
// exact values. Change placement -> regenerate -> update BOTH files.
const GOLDEN = [
  { cell: [0, 0], kind: "bulletCluster", chunk: [5, 4], x: 5612, y: 4632, designation: 7710, webClass: "cluster" },
  { cell: [1, 0], kind: "bulletCluster", chunk: [14, 4], x: 14396, y: 4628, designation: 1891, webClass: "cluster" },
  { cell: [0, 1], kind: null },
  { cell: [-1, -1], kind: null },
  { cell: [2, -3], kind: "stellarStream", chunk: [20, -20], x: 20246, y: -19273, designation: 4460, webClass: "filament" },
  { cell: [-4, 5], kind: null },
  { cell: [7, 7], kind: null },
  { cell: [-6, -2], kind: "einsteinRing", chunk: [-43, -10], x: -42233, y: -9199, designation: 5499, webClass: "filament" },
  { cell: [3, 3], kind: null },
  { cell: [10, -10], kind: null },
];

test("golden vector: placement matches the table the server also pins", () => {
  for (const g of GOLDEN) {
    const w = wonderForCell("golden-hunt", ...g.cell);
    if (g.kind === null) { assert.equal(w, null, `cell ${g.cell}`); continue; }
    assert.deepEqual(
      { kind: w.kind, chunk: [w.chunkX, w.chunkY], x: Math.round(w.x), y: Math.round(w.y), designation: w.designation, webClass: w.webClass },
      { kind: g.kind, chunk: g.chunk, x: g.x, y: g.y, designation: g.designation, webClass: g.webClass },
      `cell ${g.cell}`
    );
  }
});

test("cellOf floors toward negative infinity", () => {
  assert.equal(cellOf(0), 0);
  assert.equal(cellOf(7), 0);
  assert.equal(cellOf(8), 1);
  assert.equal(cellOf(-1), -1);
  assert.equal(cellOf(-8), -1);
  assert.equal(cellOf(-9), -2);
});
