import { test } from "node:test";
import assert from "node:assert/strict";
import { createHold } from "./holdModel.js";

test("hold to confirm needs two unbroken seconds", () => {
  const h = createHold({ durationMs: 2000 });
  h.press(0, {});
  assert.equal(h.progress(1000), 0.5);
  assert.equal(h.done(1999), false);
  assert.equal(h.done(2000), true);
  assert.equal(h.done(2100), false, "done fires once");
});

test("key repeat never restarts or shortens a hold", () => {
  const h = createHold({ durationMs: 2000 });
  h.press(0, {});
  h.press(100, { repeat: true });
  h.press(1500, { repeat: true });
  assert.equal(h.done(1999), false);
  assert.equal(h.done(2000), true);
  const r = createHold({});
  r.press(0, { repeat: true });
  assert.equal(r.progress(5000), 0, "a repeat alone is not a press");
});

test("letting go early cancels", () => {
  const g = createHold({});
  g.press(0, {});
  g.release(1500);
  assert.equal(g.progress(1600), 0);
  assert.equal(g.done(2100), false);
});