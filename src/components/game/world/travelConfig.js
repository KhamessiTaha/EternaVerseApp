// src/components/game/world/travelConfig.js
//
// Travel is the clock: the universe advances one simulation step for every
// 3,000 units (3 sectors) of galactic-scale flight. UNITS_PER_STEP must match
// the backend's utils/travelConfig.js - the server is the one that credits.

export const UNITS_PER_STEP = 3000;
export const SECTORS_PER_STEP = 3;

// Reporting cadence: a report goes out as soon as a step is owed (but never
// closer together than MIN_REPORT_GAP_MS), plus a heartbeat while moving so
// the server's anchor stays fresh. A stationary ship sends nothing.
export const MIN_REPORT_GAP_MS = 5000;
export const HEARTBEAT_MS = 30000;

// Cosmic years one step is worth, per difficulty. Mirrors the backend's
// TIME_STEP_YEARS (utils/cosmologyConfig.js); unknown → Intermediate.
export const YEARS_PER_STEP = { Beginner: 6e7, Intermediate: 4e7, Advanced: 3e7 };
export const yearsPerStep = (difficulty) => YEARS_PER_STEP[difficulty] ?? YEARS_PER_STEP.Intermediate;

// How many steps a trip of `units` would cost, rounded up - any part of a
// step counts as the step it starts.
export const stepsFor = (units) => Math.ceil(Math.max(0, units) / UNITS_PER_STEP);

// Steps a civilization petition has left before it lapses (deadline defaults
// to 24 steps, as on the server).
export const petitionStepsLeft = (petition, simStep) =>
  Math.max(0, (petition?.createdStep ?? 0) + (petition?.deadline ?? 24) - (simStep ?? 0));

// "3 sectors = 40 Myr" - what one step of flight is worth in cosmic time.
export const stepCaption = (yearsPerStep) => {
  const span = yearsPerStep >= 1e9
    ? `${parseFloat((yearsPerStep / 1e9).toFixed(1))} Gyr`
    : `${Math.round(yearsPerStep / 1e6)} Myr`;
  return `${SECTORS_PER_STEP} sectors = ${span}`;
};
