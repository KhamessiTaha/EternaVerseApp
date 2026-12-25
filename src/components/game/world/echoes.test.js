// src/components/game/world/echoes.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ECHO_KIND_IDS, echoList, unfoundEchoes, echoName, echoDescriptor, echoesInChunk,
  nearestEcho, echoTitle, echoSubtitle, echoLore, materialsText,
} from "./echoes.js";
import { CHUNK_SIZE } from "../constants.js";

// The shape the backend stores (utils/echoes.js buildEchoes).
const echo = (over = {}) => ({
  id: "echo:aaaaaaaaaaaa",
  kind: "remnant",
  key: "rem:w1",
  x: 6500,
  y: -2200,
  lead: { x: 6000, y: -2000, r: 3000 },
  rotation: 1.2,
  research: 100,
  materials: { carbon: 5, oxygen: 4, uranium: 1 },
  source: { universeId: "u1", universeName: "Old Light", artifact: "beacon", label: "Beacon", note: "we were here" },
  foundAt: null,
  ...over,
});

test("the client knows the same three kinds as the server", () => {
  assert.deepEqual(ECHO_KIND_IDS.sort(), ["ascendant", "elegy", "remnant"]);
});

test("echoList drops junk: unknown kinds, missing positions, non-arrays", () => {
  const good = echo();
  const list = echoList({ echoes: [good, null, echo({ id: "x", kind: "nope" }), echo({ id: "y", x: NaN }), { kind: "elegy" }] });
  assert.deepEqual(list, [good]);
  assert.deepEqual(echoList({}), []);
  assert.deepEqual(echoList({ echoes: "nope" }), []);
});

test("unfound excludes both server-found and locally scanned echoes", () => {
  const u = { echoes: [echo(), echo({ id: "echo:b", foundAt: "2026-12-01" }), echo({ id: "echo:c" })] };
  assert.deepEqual(unfoundEchoes(u).map((e) => e.id), ["echo:aaaaaaaaaaaa", "echo:c"]);
  assert.deepEqual(unfoundEchoes(u, (id) => id === "echo:c").map((e) => e.id), ["echo:aaaaaaaaaaaa"]);
});

test("echoName mirrors the server's 32-char names", () => {
  assert.equal(echoName(echo()), "Remnant Beacon");
  assert.equal(echoName(echo({ kind: "ascendant", source: { designation: "Vel-7" } })), "Signal of Vel-7");
  assert.equal(echoName(echo({ kind: "elegy", source: {} })), "Last light of a universe");
  assert.ok(echoName(echo({ kind: "elegy", source: { universeName: "x".repeat(80) } })).length <= 32);
});

test("descriptor carries what the scan and the server claim need", () => {
  const d = echoDescriptor(echo());
  assert.equal(d.id, "echo:aaaaaaaaaaaa");
  assert.equal(d.category, "echo");
  assert.equal(d.objectClass, "remnant");
  assert.equal(d.rarity, "legendary");
  assert.equal(d.research, 100);
  assert.equal(d.x, 6500);
  assert.equal(d.y, -2200);
});

test("echoesInChunk places each echo in exactly one chunk, found or not", () => {
  const e = echo({ foundAt: "2026-12-01" });
  const cx = Math.floor(e.x / CHUNK_SIZE);
  const cy = Math.floor(e.y / CHUNK_SIZE);
  assert.equal(echoesInChunk([e], cx, cy).length, 1);
  assert.equal(echoesInChunk([e], cx + 1, cy).length, 0);
  assert.equal(echoesInChunk([e], cx, cy + 1).length, 0);
  assert.deepEqual(echoesInChunk(undefined, cx, cy), []);
});

test("nearestEcho respects range and skips found ones", () => {
  const near = echo({ id: "echo:near", x: 1000, y: 0 });
  const far = echo({ id: "echo:far", x: 9000, y: 0 });
  assert.equal(nearestEcho([far, near], 0, 0, 16000).echo.id, "echo:near");
  assert.equal(nearestEcho([far, near], 0, 0, 500), null);
  assert.equal(nearestEcho([far, near], 0, 0, 16000, (id) => id === "echo:near").echo.id, "echo:far");
  assert.equal(nearestEcho([{ ...near, foundAt: "x" }], 0, 0, 16000), null);
});

test("words: every kind gets a title, a subtitle and a story", () => {
  const asc = echo({ kind: "ascendant", source: { universeName: "Ember", designation: "Vel-7", ageGyr: "9.2", rescues: 2, uplifts: 1 } });
  assert.equal(echoTitle(asc), "Vel-7");
  assert.equal(echoSubtitle(asc), "From Ember");
  assert.match(echoLore(asc), /came down for them 2 times/);
  assert.match(echoLore(asc), /lifted them 1 time\b/);

  const ele = echo({ kind: "elegy", source: { universeName: "Ember", endCondition: "heat-death", finalAgeGyr: 14.23, civilizationsMet: 3, civilizationsLost: 1, ascended: 0 } });
  assert.equal(echoTitle(ele), "Ember");
  assert.equal(echoSubtitle(ele), "Heat Death · 14.2 Gyr");
  assert.match(echoLore(ele), /heat death at 14\.2 Gyr/);
  assert.match(echoLore(ele), /3 civilizations met, 1 lost\./);

  const unknown = echo({ kind: "elegy", source: { endCondition: "something-new" } });
  assert.equal(echoSubtitle(unknown), "Ended");

  assert.equal(echoTitle(echo()), "Beacon");
  assert.match(echoLore(echo()), /Old Light/);
});

test("materialsText lists only what's actually given", () => {
  assert.equal(materialsText({ carbon: 5, oxygen: 0, uranium: 1 }), "5 carbon · 1 uranium");
  assert.equal(materialsText(null), "");
});
