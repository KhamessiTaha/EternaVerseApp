import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestName } from "./names.js";

test("suggested names are two words and never repeat a word", () => {
  for (let i = 0; i < 300; i++) {
    const [a, b, extra] = suggestName().split(" ");
    assert.ok(a && b && !extra && a !== b);
  }
});

test("a taken name is skipped", () => {
  let n = 0;
  const rng = () => [0, 0, 0, 0.99][n++ % 4]; // Kestrel Reach first, then Kestrel Crossing
  assert.equal(suggestName(rng, ["Kestrel Reach"]), "Kestrel Crossing");
});