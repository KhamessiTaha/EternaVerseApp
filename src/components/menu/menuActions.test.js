import { test } from "node:test";
import assert from "node:assert/strict";
import { beginUniverse } from "./menuActions.js";

const fail = (status, error) => { const e = new Error("x"); e.response = { status, data: { error } }; return e; };

test("begin creates the universe", async () => {
  const out = await beginUniverse({ create: async (p) => ({ _id: "u1", ...p }), reload: async () => {}, payload: { name: "Ashfall Drift" } });
  assert.deepEqual(out, { ok: true, universe: { _id: "u1", name: "Ashfall Drift" } });
});

test("a second tab's universe turns Begin into a reload, not an error", async () => {
  let reloaded = 0;
  const out = await beginUniverse({ create: async () => { throw fail(409); }, reload: async () => { reloaded++; }, payload: {} });
  assert.deepEqual(out, { ok: false, reason: "exists" });
  assert.equal(reloaded, 1);
});

test("a bad code says why; anything else is an error", async () => {
  assert.deepEqual(
    await beginUniverse({ create: async () => { throw fail(400, "That doesn't look like a universe code"); }, reload: async () => {}, payload: {} }),
    { ok: false, reason: "invalid", message: "That doesn't look like a universe code" },
  );
  assert.equal((await beginUniverse({ create: async () => { throw new Error("net"); }, reload: async () => {}, payload: {} })).reason, "error");
});