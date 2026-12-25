// src/components/game/world/rumours.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import seedrandom from "seedrandom";
import { pickRumour, bearingTo, createRumourStore, RUMOUR_MAX, RUMOUR_RADIUS } from "./rumours.js";
import { wonderForCell, WONDER_CELL_CHUNKS, WONDER_IDS } from "./wonders.js";
import { WONDER_SETS, GRAND_SET, setProgress, kindWant, setOfKind } from "./wonderSets.js";
import { CHUNK_SIZE } from "../constants.js";

const CELL = WONDER_CELL_CHUNKS * CHUNK_SIZE;
const SEED = "rumour-test";
const origin = { x: 4000, y: 4000 };

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), raw: m };
};

// --- sets mirror ---------------------------------------------------------

test("client set table mirrors the backend's (pinned on both sides)", () => {
  assert.deepEqual(
    WONDER_SETS.map((s) => [s.id, s.bonus, s.members.join(",")]),
    [
      ["heavySky", 450, "einsteinRing,bulletCluster,bhBinary"],
      ["deadStars", 350, "magnetar,pulsar,frb"],
      ["riversOfLight", 350, "blazar,stellarStream,lymanBlob"],
      ["quietPlaces", 300, "voidGalaxy,ringGalaxy,greenPea"],
    ],
  );
  assert.equal(GRAND_SET.bonus, 1200);
  assert.deepEqual(WONDER_SETS.flatMap((s) => s.members).sort(), [...WONDER_IDS].sort());
});

test("setProgress and setOfKind", () => {
  const p = setProgress(["magnetar", "pulsar", "frb", "blazar", "Sb"]);
  assert.equal(p.find((s) => s.id === "deadStars").complete, true);
  assert.deepEqual(p.find((s) => s.id === "riversOfLight").got, ["blazar"]);
  assert.equal(setOfKind("greenPea").id, "quietPlaces");
  assert.equal(setOfKind("Sb"), null);
});

test("kindWant: the closest set wants most, owned kinds least", () => {
  const w = kindWant(["magnetar", "pulsar"]);
  assert.ok(w.frb > w.blazar, "finishing Dead Stars beats starting another set");
  assert.ok(w.blazar > w.magnetar, "a new kind beats a duplicate");
});

// --- picking -------------------------------------------------------------

test("a lead is deterministic for a given rng, and points at a real Wonder", () => {
  const a = pickRumour({ seed: SEED, from: origin, found: [], rng: seedrandom("r1") });
  const b = pickRumour({ seed: SEED, from: origin, found: [], rng: seedrandom("r1") });
  assert.deepEqual(a, b);
  const [, cx, cy] = a.id.split(":").map(Number);
  const w = wonderForCell(SEED, cx, cy);
  assert.equal(w.kind, a.kind);
  assert.equal(a.r, RUMOUR_RADIUS);
});

test("leads sit 2-5 cells out, and the Wonder is always well inside the circle", () => {
  const pcx = Math.floor(origin.x / CELL);
  for (let i = 0; i < 200; i++) {
    const lead = pickRumour({ seed: SEED, from: origin, found: [], rng: seedrandom(`spread${i}`) });
    const [, cx, cy] = lead.id.split(":").map(Number);
    const ring = Math.max(Math.abs(cx - pcx), Math.abs(cy - pcx));
    assert.ok(ring >= 2 && ring <= 5, `ring ${ring}`);
    const w = wonderForCell(SEED, cx, cy);
    assert.ok(Math.hypot(w.x - lead.x, w.y - lead.y) <= RUMOUR_RADIUS * 0.65 + 1e-6, "inside the inner circle");
  }
});

test("never a Wonder already found or already rumoured", () => {
  const taken = new Set();
  for (let i = 0; i < 40; i++) {
    const lead = pickRumour({ seed: SEED, from: origin, found: [], isTaken: (id) => taken.has(id), rng: seedrandom(`t${i}`) });
    if (!lead) break;
    assert.equal(taken.has(lead.id), false);
    taken.add(lead.id);
  }
  assert.ok(taken.size > 10, "plenty of leads in reach");
});

test("falls back to neighbouring cells when the far ring is exhausted, then to null", () => {
  const pcx = Math.floor(origin.x / CELL);
  const farTaken = (id) => {
    const [, cx, cy] = id.split(":").map(Number);
    return Math.max(Math.abs(cx - pcx), Math.abs(cy - pcx)) >= 2;
  };
  const near = pickRumour({ seed: SEED, from: origin, found: [], isTaken: farTaken, rng: seedrandom("n") });
  if (near) {
    const [, cx, cy] = near.id.split(":").map(Number);
    assert.equal(Math.max(Math.abs(cx - pcx), Math.abs(cy - pcx)), 1);
  }
  assert.equal(pickRumour({ seed: SEED, from: origin, found: [], isTaken: () => true }), null);
});

test("leads lean toward the kind that would finish your closest set", () => {
  // Find a sky with plenty of choice and count how often each kind is picked.
  const found = ["einsteinRing", "bulletCluster"]; // Heavy Sky needs bhBinary
  const count = (kinds) => {
    let n = 0;
    for (let i = 0; i < 400; i++) {
      const l = pickRumour({ seed: SEED, from: origin, found: kinds, rng: seedrandom(`w${i}`) });
      if (l.kind === "bhBinary") n++;
    }
    return n;
  };
  assert.ok(count(found) > count([]), "wanting it makes it likelier");
});

// --- reading -------------------------------------------------------------

test("bearingTo: compass, sectors and inside", () => {
  const lead = { x: 0, y: -20000, r: RUMOUR_RADIUS };
  const b = bearingTo({ x: 0, y: 0 }, lead);
  assert.equal(b.compass, "N"); // screen y grows downward: north is -y
  assert.equal(b.sectors, 20);
  assert.equal(b.inside, false);
  assert.equal(bearingTo({ x: 1000, y: -19000 }, lead).inside, true);
  assert.equal(bearingTo({ x: 0, y: 0 }, { x: 15000, y: 15000, r: 1 }).compass, "SE");
});

// --- storage -------------------------------------------------------------

const lead = (n) => ({ id: `won:${n}:0`, kind: "blazar", webClass: "filament", x: n * 8000, y: 100, r: RUMOUR_RADIUS });

test("store: add, cap, dedupe, persist, remove, arrive", () => {
  const storage = memoryStorage();
  const s = createRumourStore("u1", { storage });
  assert.equal(s.fresh, true);
  assert.equal(s.add(lead(1)), true);
  assert.equal(s.add(lead(1)), false, "duplicate");
  assert.equal(s.add({ id: "nope" }), false, "junk");
  s.add(lead(2));
  s.add(lead(3));
  assert.equal(s.full, true);
  assert.equal(s.add(lead(4)), false, `capped at ${RUMOUR_MAX}`);

  const again = createRumourStore("u1", { storage });
  assert.equal(again.fresh, false);
  assert.deepEqual(again.list().map((l) => l.id), ["won:1:0", "won:2:0", "won:3:0"]);
  assert.equal(again.markArrived("won:2:0"), true);
  assert.equal(again.markArrived("won:2:0"), false, "only once");
  assert.equal(again.remove("won:1:0").id, "won:1:0");
  assert.equal(again.remove("won:1:0"), null);

  const third = createRumourStore("u1", { storage });
  assert.deepEqual(third.list().map((l) => [l.id, l.arrived]), [["won:2:0", true], ["won:3:0", false]]);
  assert.equal(createRumourStore("u2", { storage }).list().length, 0, "per universe");
});

test("store: junk storage and a broken storage are survivable", () => {
  const storage = memoryStorage();
  storage.setItem("ev:rumours:u1", "{not json");
  assert.deepEqual(createRumourStore("u1", { storage }).list(), []);
  storage.setItem("ev:rumours:u1", JSON.stringify({ leads: [lead(1), { id: "won:x" }, null] }));
  assert.deepEqual(createRumourStore("u1", { storage }).list().map((l) => l.id), ["won:1:0"]);

  const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  const s = createRumourStore("u1", { storage: broken });
  assert.equal(s.add(lead(1)), true, "works for the session");
  assert.equal(s.list().length, 1);
});

test("touch persists an empty log so fresh is only true once", () => {
  const storage = memoryStorage();
  createRumourStore("u9", { storage }).touch();
  assert.equal(createRumourStore("u9", { storage }).fresh, false);
});
