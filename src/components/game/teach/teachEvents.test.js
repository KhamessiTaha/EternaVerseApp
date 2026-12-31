// The teaching bus: harvests and Self-moving choices, told to whoever listens.
import test from "node:test";
import assert from "node:assert/strict";
import { emitTeach, onTeach } from "./teachEvents.js";

test("listeners hear what happened", () => {
  const got = [];
  const off = onTeach((e) => got.push(e));
  emitTeach("harvest", { source: "supernova" });
  off();
  emitTeach("harvest", { source: "merger" });
  assert.deepEqual(got, [{ kind: "harvest", source: "supernova" }]);
});

test("a listener that throws never breaks the emitter or the next listener", () => {
  const got = [];
  const off1 = onTeach(() => { throw new Error("boom"); });
  const off2 = onTeach((e) => got.push(e.kind));
  assert.doesNotThrow(() => emitTeach("self", { why: "siege" }));
  off1(); off2();
  assert.deepEqual(got, ["self"]);
});
