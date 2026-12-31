// src/intro/sound.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { startIntroSound } from "./sound.js";

test("silent, never throwing, without WebAudio or at zero volume", () => {
  assert.equal(startIntroSound({ gain: 1 }), null);   // node has no AudioContext
  globalThis.window = { AudioContext: class { constructor() { throw new Error("no device"); } } };
  try {
    assert.equal(startIntroSound({ gain: 1 }), null);
    assert.equal(startIntroSound({ gain: 0 }), null);
  } finally {
    delete globalThis.window;
  }
});
