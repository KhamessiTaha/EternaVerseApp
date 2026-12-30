// src/pages/gameplay/useTravelClock.js
//
// Travel is the clock: report the mileage counter to the server, which turns
// every 3,000 u of galactic flight into one simulation step. Polls once a
// second; shouldReport decides when a call is worth making (a step owed, or a
// heartbeat while moving - never while standing still). The last report of a
// session goes out as a keepalive fetch when the page goes away.
import { useEffect, useRef } from "react";
import { simulateUniverse, reportTravelKeepalive } from "../../api/universeApi";
import { narrateOnce, CURATOR } from "../../components/game/narrator";
import { shouldReport } from "./travelReporting.js";

const POLL_MS = 1000;

const toReport = (t) => ({ odometer: t.total, position: t.position, epoch: t.epoch });

/**
 * travelRef.current is the scene's HUD `travel` field (UniverseScene.getTravel).
 * beforeReport (optional, async) runs ahead of each report - the page flushes
 * queued discoveries there. onSimulated receives every successful response.
 */
export function useTravelClock({ id, universe, setUniverse, travelRef, onSimulated, beforeReport }) {
  const ended = universe?.status === "ended";
  const loaded = !!universe;
  const latest = useRef({});
  latest.current = { ended, onSimulated, beforeReport, setUniverse };
  // What the server last acknowledged knowing about; seeded from the loaded
  // universe so a tab reopened with unreported local mileage still sends it.
  const serverOdometer = universe?.travel?.odometer ?? 0;
  const seedRef = useRef(serverOdometer);
  seedRef.current = serverOdometer;

  useEffect(() => {
    if (!id || !loaded) return undefined;
    const s = { inFlight: false, lastReportAt: Date.now(), lastReportedTotal: seedRef.current };

    const tick = async () => {
      const t = travelRef.current;
      if (!t) return;
      const now = Date.now();
      if (!shouldReport({
        total: t.total,
        accounted: t.accounted,
        lastReportedTotal: s.lastReportedTotal,
        lastReportAt: s.lastReportAt,
        now,
        ended: latest.current.ended,
        inFlight: s.inFlight,
      })) return;

      s.inFlight = true;
      s.lastReportAt = now; // a failure retries after the usual gap, not every poll
      try {
        await latest.current.beforeReport?.();
        const report = toReport(travelRef.current ?? t);
        const data = await simulateUniverse(id, report.position, report);
        s.lastReportedTotal = report.odometer;
        if (data?.ok && data.universe) {
          latest.current.setUniverse(data.universe);
          latest.current.onSimulated?.(data);
          if (data.steps > 0) narrateOnce("travel-clock", CURATOR.travelClock);
        }
      } catch (err) {
        // The total is cumulative: the next report claims this distance again.
        console.warn("⚠️  Travel report failed:", err.response?.data?.error || err.message);
      } finally {
        s.inFlight = false;
      }
    };

    // The page is going away: one last report, if there's anything new.
    const flushOnHide = () => {
      const t = travelRef.current;
      if (!t || latest.current.ended || t.total <= s.lastReportedTotal) return;
      const report = toReport(t);
      reportTravelKeepalive(id, report.position, report);
      s.lastReportedTotal = report.odometer;
    };

    const interval = setInterval(tick, POLL_MS);
    window.addEventListener("pagehide", flushOnHide);
    return () => {
      clearInterval(interval);
      window.removeEventListener("pagehide", flushOnHide);
      flushOnHide(); // leaving the universe inside the app (no pagehide)
    };
  }, [id, loaded, travelRef]);
}
