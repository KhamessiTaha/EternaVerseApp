// Device settings: the defaults the game starts with.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "./settings.js";

test("the Curator settings default as the spec says", () => {
  assert.equal(DEFAULT_SETTINGS.curatorVoice, "spoken");
  assert.equal(DEFAULT_SETTINGS.curatorVoiceVolume, 0.9);
  assert.equal(DEFAULT_SETTINGS.curatorTextSpeed, "normal");
  assert.equal(DEFAULT_SETTINGS.curatorChatter, "talkative");
});
