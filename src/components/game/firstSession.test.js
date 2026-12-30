// src/components/game/firstSession.test.js
import { test } from "node:test";
import assert from "node:assert/strict";

// localStorage shim (node has none) - must exist before importing the module.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

// A fresh module instance (the arc is a module singleton) - optionally keeping
// storage, which is what a page reload looks like.
const load = async ({ keepStorage = false } = {}) => {
  if (!keepStorage) mem.clear();
  return import(`./firstSession.js?bust=${Math.random()}`);
};

const freshUniverse = (over = {}) => ({
  _id: "u1", discoveries: [], civilizations: [], metrics: {}, chosenCivId: null, ...over,
});

const snap = (fs) => {
  let s;
  fs.onGenesis((x) => { s = x; })();
  return s;
};

test("the spine teaches the hunt: tear, scan, sweep, Wonder - and no longer descend", async () => {
  const fs = await load();
  assert.deepEqual(fs.GENESIS_BEATS.map((b) => b.id), ["move", "seal", "scan", "sweep", "wonder", "contact", "champion"]);
  for (const b of fs.GENESIS_BEATS) assert.ok(b.label && b.hint && b.instruction.length > 30, b.id);
});

test("a brand-new warden in a fresh universe gets the arc; a veteran does not", async () => {
  let fs = await load();
  assert.equal(fs.considerStart(freshUniverse()), true);
  assert.equal(fs.currentBeat().id, "move");

  fs = await load();
  assert.equal(fs.considerStart(freshUniverse({ discoveries: [{ id: "obj:0:0:1" }] })), false);
  assert.equal(fs.isGenesisActive(), false);
});

test("state beats are derived from the universe, and a Wonder also covers the sweep", async () => {
  const fs = await load();
  fs.considerStart(freshUniverse());
  fs.markBeat("move");
  fs.syncUniverse(freshUniverse({ metrics: { anomaliesResolved: 1 } }));
  assert.equal(fs.currentBeat().id, "scan");
  fs.syncUniverse(freshUniverse({ discoveries: [{ id: "won:0:0", category: "wonder", objectClass: "pulsar" }] }));
  // Stumbled on the Wonder without sweeping: "Listen" must not linger.
  assert.equal(fs.currentBeat().id, "contact");
  fs.syncUniverse(freshUniverse({ chosenCivId: "c1" }));
  assert.equal(fs.currentBeat(), null);
  assert.equal(snap(fs).finished, true);
});

// The Life Comet: a seeded people is born worshipping (relationship 0.6), but
// the beat is first CONTACT - it waits for the hail.
const toContact = (fs) => {
  fs.considerStart(freshUniverse());
  for (const b of ["move", "seal", "scan", "sweep", "wonder"]) fs.markBeat(b);
  assert.equal(fs.currentBeat().id, "contact");
};

test("a seeded people does not complete contact until hailed", async () => {
  const fs = await load();
  toContact(fs);
  const seeded = { id: "a", seeded: { planetClass: "ocean" }, relationship: 0.6 };
  fs.syncUniverse(freshUniverse({ civilizations: [{ ...seeded, observed: false }] }));
  assert.equal(fs.currentBeat().id, "contact");
  fs.syncUniverse(freshUniverse({ civilizations: [{ ...seeded, observed: true }] }));
  assert.equal(fs.currentBeat().id, "champion");
});

test("a natural people with a relationship still counts as contact", async () => {
  const fs = await load();
  toContact(fs);
  fs.syncUniverse(freshUniverse({ civilizations: [{ id: "b", relationship: 0.1, observed: false }] }));
  assert.equal(fs.currentBeat().id, "champion");
});

test("the contact step teaches the life comet", async () => {
  const fs = await load();
  const contact = fs.GENESIS_BEATS.find((b) => b.id === "contact");
  assert.ok(contact.instruction.includes("life comet"), contact.instruction);
  assert.ok(contact.instruction.includes("[F]") && contact.instruction.includes("[G]"));
});

test("a reload mid-arc resumes it, even though the universe is no longer fresh", async () => {
  let fs = await load();
  fs.considerStart(freshUniverse());
  fs.markBeat("move");
  fs.markBeat("seal");
  fs.syncUniverse(freshUniverse({ discoveries: [{ id: "obj:0:0:1" }] }));

  fs = await load({ keepStorage: true });
  // Scanned (not fresh) - previously this ended the induction on refresh.
  assert.equal(fs.considerStart(freshUniverse({ discoveries: [{ id: "obj:0:0:1" }] })), true);
  assert.equal(fs.currentBeat().id, "sweep");
});

test("once dismissed, the arc never returns for that universe or account", async () => {
  let fs = await load();
  fs.considerStart(freshUniverse());
  fs.dismissGenesis();
  assert.equal(fs.isGenesisActive(), false);

  fs = await load({ keepStorage: true });
  assert.equal(fs.considerStart(freshUniverse()), false);
  // A new fresh universe on the same account is skipped too (tutorial gate).
  fs = await load({ keepStorage: true });
  assert.equal(fs.considerStart(freshUniverse({ _id: "u2" })), false);
});

test("genesisHolds: true only while the arc hasn't reached that beat", async () => {
  const fs = await load();
  assert.equal(fs.genesisHolds("sweep"), false); // no arc at all
  fs.considerStart(freshUniverse());
  assert.equal(fs.genesisHolds("sweep"), true);
  fs.markBeat("move");
  fs.markBeat("seal");
  fs.markBeat("scan");
  assert.equal(fs.genesisHolds("sweep"), false); // the arc is ON sweep now
  assert.equal(fs.genesisHolds("contact"), true);
});

test("controls appear as the arc reaches the beat that needs them", async () => {
  const { visibleControls, CONTROL_IDS } = await load();
  assert.equal(visibleControls({ active: false }), null);
  assert.equal(visibleControls({ active: true, finished: true, done: new Set() }), null);

  const at = (done) => [...visibleControls({ active: true, finished: false, done: new Set(done) })].sort();
  assert.deepEqual(at([]), ["menu", "move"]);
  assert.deepEqual(at(["move"]), ["menu", "move", "resolve"]);
  assert.deepEqual(at(["move", "seal", "scan"]), ["boost", "menu", "move", "resolve", "scan", "sweep"]);
  const late = at(["move", "seal", "scan", "sweep", "wonder"]);
  assert.ok(late.includes("contact"));
  // Never anything that isn't a real control.
  for (const c of late) assert.ok(CONTROL_IDS.includes(c), c);
  // Combat and crafting wait until the induction is over.
  assert.ok(!late.includes("fire") && !late.includes("crafting"));
});
