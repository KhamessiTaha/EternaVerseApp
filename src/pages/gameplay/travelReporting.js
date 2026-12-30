// src/pages/gameplay/travelReporting.js
//
// When the client tells the server how far it has flown. A report goes out as
// soon as a whole step is owed (never closer than MIN_REPORT_GAP_MS), plus a
// heartbeat while moving so the server's anchor stays fresh. A ship that is
// standing still - or a universe that has ended - sends nothing at all.
import { MIN_REPORT_GAP_MS, HEARTBEAT_MS } from "../../components/game/world/travelConfig.js";
import { owedSteps } from "../../components/game/world/travelOdometer.js";

export function shouldReport({ total, accounted, lastReportedTotal, lastReportAt, now, ended, inFlight }) {
  if (ended || inFlight) return false;
  const since = now - lastReportAt;
  if (owedSteps(total, accounted) >= 1 && since >= MIN_REPORT_GAP_MS) return true;
  return total > lastReportedTotal && since >= HEARTBEAT_MS;
}
