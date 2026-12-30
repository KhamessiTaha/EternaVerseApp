// src/components/game/world/travelOdometer.js
//
// The mileage counter, as pure functions. The scene feeds it the ship's
// position every frame; only galactic-scale flight counts, and a teleport
// (respawn, warp to a rumour, scale change) adds nothing. The server checks
// the total it is sent against straight-line distance and a speed ceiling.
import { UNITS_PER_STEP } from "./travelConfig.js";

export const createOdometer = (total = 0) => ({ total: Math.max(0, Number(total) || 0), last: null });

export function feedOdometer(state, { x, y, galactic, teleport }) {
  if (!galactic) return { total: state.total, last: null };
  const add = !teleport && state.last ? Math.hypot(x - state.last.x, y - state.last.y) : 0;
  return { total: state.total + add, last: { x, y } };
}

// Resume from whichever remembers more travel: the server's anchor, or the
// local record (which outlives a tab closed before its last report landed).
export const startTotal = (serverTravel, localRecord) =>
  Math.max(serverTravel?.odometer ?? 0, localRecord?.total ?? 0);

// Progress toward the next step, for the clock bar.
export const stepFraction = (total, accounted) =>
  Math.min(1, Math.max(0, (total - accounted) / UNITS_PER_STEP));

export const owedSteps = (total, accounted) =>
  Math.floor(Math.max(0, total - accounted) / UNITS_PER_STEP);

// Where the ship is on the galactic map: its own position at galactic scale,
// otherwise the spot it descended from (the bottom of the descent stack).
export function galacticPosition(world, descentStack, player) {
  if (world?.scale === "galactic" || !descentStack?.length) return { x: player.x, y: player.y };
  return { x: descentStack[0].playerX, y: descentStack[0].playerY };
}

// Where a session starts: the newest of the local record, the server's
// travel anchor and the last reported position, else the origin.
export function resumePosition(universe, localRecord) {
  if (localRecord?.position && localRecord.total > (universe?.travel?.odometer ?? 0)) {
    return { x: localRecord.position.x, y: localRecord.position.y };
  }
  const p = universe?.travel?.position ?? universe?.lastPlayerPosition;
  return p ? { x: p.x, y: p.y } : { x: 0, y: 0 };
}
