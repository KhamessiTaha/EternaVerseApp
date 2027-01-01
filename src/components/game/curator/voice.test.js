import { test } from "node:test";
import assert from "node:assert/strict";

// Just enough of a browser for voice.js and audio.js: a running AudioContext
// whose nodes connect to nothing, and a fetch that fails.
const node = () => ({ connect() {}, gain: { value: 0 } });
globalThis.window = {
  AudioContext: class {
    state = "running";
    sampleRate = 48000;
    destination = {};
    currentTime = 0;
    createGain() { return node(); }
    createBuffer(_c, n) { return { getChannelData: () => new Float32Array(n) }; }
    resume() {}
  },
  addEventListener() {},
  removeEventListener() {},
};
globalThis.fetch = () => Promise.reject(new Error("offline"));
const warn = console.warn;
console.warn = () => {};

test("a manifest that won't load hands the Curator back to blips", async () => {
  const voice = await import("./voice.js");
  await voice.warmVoice();
  assert.equal(voice.voiceEnabled(), false);
  console.warn = warn;
});
