// src/intro/shouldPlay.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldPlayIntro, introGain } from "./shouldPlay.js";
import { DEFAULT_SETTINGS } from "../components/game/settings.js";

const desktop = { offline: true };

test("plays on desktop by default, never in a browser or a smoke run", () => {
  assert.equal(DEFAULT_SETTINGS.launchIntro, true);
  assert.equal(shouldPlayIntro({ desktop, settings: DEFAULT_SETTINGS }), true);
  assert.equal(shouldPlayIntro({ desktop: null, settings: DEFAULT_SETTINGS }), false);
  assert.equal(shouldPlayIntro({ desktop: { offline: true, smoke: true }, settings: DEFAULT_SETTINGS }), false);
});

test("the player can turn it off", () => {
  assert.equal(shouldPlayIntro({ desktop, settings: { ...DEFAULT_SETTINGS, launchIntro: false } }), false);
});

test("volume follows master and music, normalised to the defaults", () => {
  assert.equal(introGain(DEFAULT_SETTINGS), 1);
  assert.equal(introGain({ masterVolume: 0, musicVolume: 0.6 }), 0);
  assert.equal(introGain({ masterVolume: 0.8, musicVolume: 0 }), 0);
  assert.equal(introGain({ masterVolume: 1, musicVolume: 1 }), 1.5);
  assert.equal(introGain(undefined), 1);
});
