import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { catalogScripts, catalogChunks, dynNumber, DOMAINS } from "./voiceCatalog.js";
import { chunkLine } from "./chunks.js";
import { parseLine } from "./script.js";
import { DYN, spellsOut } from "./spoken.js";
import { CURATOR } from "../narrator.js";

test("every catalog line fits in a breath", () => {
  const long = catalogScripts().filter((s) => parseLine(s.script).plain.replaceAll(DYN, "xxxxxxxx").length > (s.story ? 320 : 220));
  assert.deepEqual(long.map((s) => s.id), []);
});

test("every catalog line's chunks rebuild its plain text", () => {
  for (const s of catalogScripts()) assert.equal(chunkLine(s.script).map((c) => c.raw).join(""), parseLine(s.script).plain, s.id);
});

test("no catalog chunk would be spelled out", () => {
  const bad = catalogChunks().filter((c) => c.pieces?.some((p) => p.text && spellsOut(p.text)));
  assert.deepEqual(bad.map((c) => `${c.id}: ${c.pieces.map((p) => p.text).join(" ")}`), []);
});

test("content pools return every variant, not a random one", () => {
  assert.ok(Array.isArray(CURATOR.events.supernova("north-east")));
  assert.ok(Array.isArray(CURATOR.achievement("First Light")));
});

test("inline lines now live in the content", () => {
  for (const k of ["docked", "blackBox", "emptyDerelict", "recoveryLate", "recoveryBack", "declined", "directiveDone"])
    assert.ok(CURATOR.lines?.[k] ?? CURATOR[k], k);
});

test("a generated number reads as the sentinel", () => {
  const n = dynNumber(2);
  assert.equal(`${n}`, DYN);
  assert.ok(n > 1);
});

test("a generated name makes only its own chunk dynamic", () => {
  const civ = catalogChunks().filter((c) => c.id.startsWith("WHATS_THAT.civ"));
  assert.ok(civ.length >= 3);
  assert.equal(civ[0].dynamic, true);
  assert.equal(civ[0].key, null);
  assert.ok(civ.slice(1).every((c) => !c.dynamic && typeof c.key === "string"));
});

test("domains fill the templates they name", () => {
  assert.ok(DOMAINS["CURATOR.events.supernova"].length >= 8);
  const ids = new Set(catalogScripts().map((s) => s.id));
  assert.ok([...ids].some((id) => id.startsWith("CURATOR.achievement")));
  assert.ok(catalogScripts().some((s) => s.script.includes("First Light")));
});

test("teaching moments and dark-line riddles are in the catalog", () => {
  const all = catalogScripts().map((s) => s.script).join("\n");
  assert.ok(all.includes("That star is dying."));
  assert.ok(all.includes("That dark line?"));
  assert.ok(all.includes("Gold isn't made in stars."));
});

test("every fixed chunk has its voice file", async () => {
  const manifest = JSON.parse(await readFile(new URL("../../../../public/voice/manifest.json", import.meta.url), "utf8"));
  const missing = catalogChunks().filter((c) => !c.dynamic && !(c.key in manifest));
  assert.equal(missing.length, 0, `run npm run bake:voice (missing ${missing.length}: ${missing.slice(0, 5).map((c) => c.id).join(", ")})`);
});