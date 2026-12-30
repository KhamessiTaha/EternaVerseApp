// src/components/game/world/travelConfig.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  UNITS_PER_STEP, SECTORS_PER_STEP, MIN_REPORT_GAP_MS, HEARTBEAT_MS,
  stepsFor, petitionStepsLeft, stepCaption, yearsPerStep,
} from "./travelConfig.js";

test("yearsPerStep mirrors the server's step length per difficulty", () => {
  assert.equal(yearsPerStep("Beginner"), 6e7);
  assert.equal(yearsPerStep("Intermediate"), 4e7);
  assert.equal(yearsPerStep("Advanced"), 3e7);
  assert.equal(yearsPerStep("Nightmare"), 4e7);
  assert.equal(yearsPerStep(undefined), 4e7);
});

test("one step is three sectors of flight, the same as the server", () => {
  assert.equal(UNITS_PER_STEP, 3000);
  assert.equal(SECTORS_PER_STEP, 3);
  assert.equal(MIN_REPORT_GAP_MS, 5000);
  assert.equal(HEARTBEAT_MS, 30000);
});

test("stepsFor rounds distance up to whole steps", () => {
  assert.equal(stepsFor(0), 0);
  assert.equal(stepsFor(1), 1);
  assert.equal(stepsFor(3000), 1);
  assert.equal(stepsFor(3001), 2);
  assert.equal(stepsFor(-5), 0);
});

test("petitionStepsLeft counts down from the petition's deadline", () => {
  assert.equal(petitionStepsLeft({ createdStep: 10, deadline: 24 }, 25), 9);
  assert.equal(petitionStepsLeft({ createdStep: 0 }, 30), 0);
});

test("stepCaption names what one step of flight buys", () => {
  assert.equal(stepCaption(4e7), "3 sectors = 40 Myr");
  assert.equal(stepCaption(6e7), "3 sectors = 60 Myr");
  assert.equal(stepCaption(1.5e9), "3 sectors = 1.5 Gyr");
});
