// How fast the Curator talks, and how long a line stays once it's said.
import test from "node:test";
import assert from "node:assert/strict";
import { PACE, paceOf, estimateSpeechMs, readHoldMs } from "./pace.js";

test("the pace table is the spec's", () => {
  assert.deepEqual(PACE.slow, { char: 1.6, beat: 1.4, hold: 1.4, instant: false });
  assert.deepEqual(PACE.normal, { char: 1, beat: 1, hold: 1, instant: false });
  assert.deepEqual(PACE.fast, { char: 0.5, beat: 0.6, hold: 0.7, instant: false });
  assert.equal(PACE.instant.instant, true);
  assert.equal(paceOf("fast"), PACE.fast);
  assert.equal(paceOf("nonsense"), PACE.normal);
});

test("speech estimate: anticipation + chars at mood speed + beats", () => {
  // "hello": dry 30 ms/char, no punctuation: 550 + 150
  assert.equal(estimateSpeechMs("hello", PACE.normal), 700);
  assert.equal(estimateSpeechMs("hello", PACE.slow), 550 + 5 * 30 * 1.6);
  assert.equal(estimateSpeechMs("hello", PACE.instant), 550);
  // plain "Hi. Yes, no" is 11 chars; a {pp} counts 950, a sentence end 200, a comma 100
  assert.equal(estimateSpeechMs("{dry}Hi.{pp} Yes, no", PACE.normal), 550 + 11 * 30 + 950 + 200 + 100);
  assert.equal(estimateSpeechMs("hello", PACE.normal, { quick: true }), 250 + 150);
});

test("speech estimate types each part at its own mood's speed", () => {
  // warning types at 22 ms/char; a mid-line mood change costs 100 ms like speech.js
  assert.equal(estimateSpeechMs("{warning}Go{dry}ok", PACE.normal), 550 + 2 * 22 + 100 + 2 * 30);
});

test("read hold: clamp, pace, waiting, skipped, instant", () => {
  assert.equal(readHoldMs(5, PACE.normal), 2000);
  assert.equal(readHoldMs(100, PACE.normal), 4500);
  assert.equal(readHoldMs(500, PACE.normal), 6000);
  assert.equal(readHoldMs(100, PACE.slow), 4500 * 1.4);
  assert.equal(readHoldMs(100, PACE.normal, { waiting: true }), 2250);
  assert.equal(readHoldMs(5, PACE.normal, { waiting: true }), 1200);
  assert.equal(readHoldMs(100, PACE.normal, { skipped: true }), 1500);
  assert.equal(readHoldMs(100, PACE.instant), 900 + 5500);
  assert.equal(readHoldMs(10, PACE.instant), 2500);
});
