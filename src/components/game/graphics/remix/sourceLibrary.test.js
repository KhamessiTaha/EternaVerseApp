import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PLANET_MAPS, GALAXY_PHOTOS, PLANET_POOLS, GALAXY_POOLS, CLOUD_MAP, RING_MAP, CREDITS, creditGroups,
} from "./sourceLibrary.js";
import { PLANET_CLASSES } from "../../world/worldScales.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, "../../../../../public");
const sourceDir = path.join(publicDir, "assets/source");
const allEntries = () => [...Object.values(PLANET_MAPS), ...Object.values(GALAXY_PHOTOS)];

test("every source file the library names exists under public/", () => {
  for (const { path: p } of allEntries()) {
    assert.ok(!p.startsWith("/"), `${p} must be relative to public/`);
    assert.ok(fs.existsSync(path.join(publicDir, p)), `missing ${p}`);
  }
});

test("the cloud and ring layers are planet maps", () => {
  assert.ok(PLANET_MAPS[CLOUD_MAP]);
  assert.ok(PLANET_MAPS[RING_MAP]);
});

test("every planet class has a pool of known maps", () => {
  for (const cls of Object.keys(PLANET_CLASSES)) {
    const pool = PLANET_POOLS[cls];
    assert.ok(Array.isArray(pool) && pool.length > 0, `empty pool for ${cls}`);
    for (const id of pool) assert.ok(PLANET_MAPS[id], `${cls}: unknown map ${id}`);
  }
});

test("every galaxy morphology has a pool of known photos of that morphology", () => {
  for (const morph of ["spiral", "barred", "elliptical", "irregular"]) {
    const pool = GALAXY_POOLS[morph];
    assert.ok(Array.isArray(pool) && pool.length > 0, `empty pool for ${morph}`);
    for (const id of pool) {
      assert.ok(GALAXY_PHOTOS[id], `${morph}: unknown photo ${id}`);
      assert.equal(GALAXY_PHOTOS[id].morph, morph);
    }
  }
});

test("every file is credited, with a commercial-safe licence, in the code and in CREDITS.md", () => {
  const md = fs.readFileSync(path.join(sourceDir, "CREDITS.md"), "utf8");
  const credited = new Map(CREDITS.map((c) => [c.file, c]));
  for (const { path: p } of allEntries()) {
    const c = credited.get(p);
    assert.ok(c, `no credit for ${p}`);
    assert.ok(["Public domain", "CC BY 4.0"].includes(c.licence), `${p}: licence ${c.licence}`);
    assert.ok(c.author && c.url && c.title, `${p}: incomplete credit`);
    assert.ok(md.includes(path.basename(p)), `CREDITS.md does not mention ${p}`);
  }
});

test("the in-game credits group every source by author and licence", () => {
  const groups = creditGroups(CREDITS);
  const seen = groups.flatMap((g) => g.subjects);
  assert.equal(seen.length, CREDITS.length, "every credit listed exactly once");
  for (const c of CREDITS) {
    const g = groups.find((x) => x.author === c.author && x.licence === c.licence);
    assert.ok(g?.subjects.includes(c.title), `${c.file} missing from ${c.author}`);
  }
  const keys = groups.map((g) => `${g.author}|${g.licence}`);
  assert.equal(new Set(keys).size, keys.length, "one group per author and licence");
  assert.ok(groups.some((g) => g.licence === "CC BY 4.0"));
});

test("the source library stays within its download budget", () => {
  let bytes = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else bytes += fs.statSync(f).size;
    }
  };
  walk(sourceDir);
  assert.ok(bytes <= 4 * 1024 * 1024, `${(bytes / 1048576).toFixed(2)} MB`);
});
