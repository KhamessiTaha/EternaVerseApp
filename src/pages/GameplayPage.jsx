import { useParams, useLocation } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import PhaserGame from "../components/PhaserGame";
import { dlog } from "../devLog";
import { flushPending, queued } from "../components/game/discoveryRetry";
import { getUniverse, resolveAnomaly, cleanupAnomalies, submitDiscoveries, resolveMinorAnomaly } from "../api/universeApi";
import { Button } from "../components/ui/primitives";
import { FadeFromColor } from "../components/ui/ScreenFlash";
import { useToast } from "../components/ui/ToastProvider";
import { PetitionPanel } from "../components/game/ui/PetitionPanel";
import { LegacyPanel } from "../components/game/ui/LegacyPanel";
import { recordAxis } from "../components/game/wardenProgress";
import { comprehensionForDiscovery, MASTERY_RESOLVE, endingAxis } from "../components/game/self/selfModel";
import { RevelationOverlay } from "../components/game/ui/RevelationOverlay";
import { UniverseEndPanel } from "../components/game/ui/UniverseEndPanel";
import { CinematicBoundary } from "../components/game/ui/CinematicBoundary";
import { hasSeenEnding, markEndingSeen } from "../components/game/content/universeEnds";
// UniverseEnding picks a prerendered film or the procedural three.js version
// per death, and keeps the latter lazily loaded so a ~1MB renderer is only
// ever fetched when a death without a film actually happens.
import { UniverseEnding } from "../components/game/ui/UniverseEnding";
import { useResponseCelebrations } from "./gameplay/useResponseCelebrations";
import { useDailySurvey } from "./gameplay/useDailySurvey";
import { useUniverseAnnouncements } from "./gameplay/useUniverseAnnouncements";
import { useSelf } from "./gameplay/useSelf";
import { usePetitions } from "./gameplay/usePetitions";
import { useCombatReports } from "./gameplay/useCombatReports";
import { universeActions } from "./gameplay/universeActions";
import { useTravelClock } from "./gameplay/useTravelClock";

// The discoveries response carries the universe's legacy echoes and materials
// (a found remnant pays materials and stamps its echo found). Only the fields
// actually present, so an older backend's response changes nothing.
const echoFields = (data) => ({
  ...(Array.isArray(data?.echoes) && { echoes: data.echoes }),
  ...(data?.materials && typeof data.materials === "object" && { materials: data.materials }),
});

const GameplayPage = () => {
  const { id } = useParams();
  const location = useLocation();
  const toast = useToast();
  const fromBigBang = location.state?.fromBigBang;
  const [universe, setUniverse] = useState(null);
  const [error, setError] = useState(null);
  // Whether the death cinematic still owes this player a showing. Armed when
  // an ending is first observed (live or on load) and disarmed once seen.
  const [playEnding, setPlayEnding] = useState(false);
  // Dev-console preview: an endCondition to play over the LIVING game, purely
  // to look at. Never marks the ending seen and never touches the universe.
  const [previewEnd, setPreviewEnd] = useState(null);
  // The scene's mileage counter (HUD `travel`), read by useTravelClock.
  const travelRef = useRef(null);
  const pendingDiscoveriesRef = useRef([]);

  // Concerns split out of this page (pages/gameplay/*).
  const { announceAchievements, applyWonderSets, setCelebration } = useResponseCelebrations(toast);
  const { daily, dailyCelebration, applyDaily } = useDailySurvey({ universe, toast });
  useUniverseAnnouncements({ universe, id, toast });
  const { applySelfResult, pendingRevelation, setPendingRevelation, legacy, setLegacy } = useSelf({ universe });
  const { petition, setPetition, dismissedPetitionsRef } = usePetitions({ universe, toast });
  const { handleWarStrike, handleBombardment } = useCombatReports({ id, setUniverse, toast, applySelfResult });
  const {
    handlePurchaseUpgrade, handleContactAction, handlePetitionResponse, handleClaimMission, handleEventReward, handleSeedLife, handleSetDoctrine, handleVesselLost, handleHarvest, handleBuildArtifact, handleDevAction,
  } = universeActions({ id, setUniverse, toast, announceAchievements });

  // Rumours earned by resolving anomalies. A critical tear always earns a
  // lead; a minor one sometimes - they're common, and leads should stay worth
  // something. The scene (RumourSystem) decides whether it can give one.
  const [leadGrant, setLeadGrant] = useState(null);

  const handleTravelUpdate = (travel) => {
    travelRef.current = travel;
  };

  // Initial universe fetch, once per id (React StrictMode double-runs
  // effects in dev).
  const fetchedRef = useRef(null);
  useEffect(() => {
    if (fetchedRef.current === id) return;
    fetchedRef.current = id;

    const fetchUniverse = async () => {
      try {
        const uni = await getUniverse(id);
        setUniverse(uni);
        dlog(`🌌 Universe loaded: ${uni.name}`);
        dlog(`   Galaxies: ${uni.currentState.galaxyCount}`);
        dlog(`   Stars: ${uni.currentState.starCount}`);
        dlog(`   Backend Anomalies: ${uni.anomalies.length}`);
      } catch (err) {
        console.error("Failed to fetch universe:", err);
        setError(err.response?.data?.error || "Failed to load universe");
      }
    };

    fetchUniverse();
  }, [id]);

  // Track anomalies being resolved to prevent duplicates
  const resolvingAnomaliesRef = useRef(new Set());
  const resolvedAnomaliesRef = useRef(new Set());

  // Handle anomaly resolution from minigame
  const handleAnomalyResolved = async (anomaly) => {
    try {
      // Validate anomaly object has required fields
      if (!anomaly || !anomaly.id) {
        console.error('❌ Invalid anomaly object:', anomaly);
        return;
      }

      // Check if we've already resolved this anomaly
      if (resolvedAnomaliesRef.current.has(anomaly.id)) {
        dlog(`✓ Anomaly ${anomaly.id} already resolved in this session`);
        return;
      }

      // Check if we're already resolving this anomaly
      if (resolvingAnomaliesRef.current.has(anomaly.id)) {
        dlog(`⏳ Anomaly ${anomaly.id} is already being resolved, skipping duplicate request`);
        return;
      }

      // Mark this anomaly as being resolved
      resolvingAnomaliesRef.current.add(anomaly.id);

      // The Self: containing an anomaly (the minigame was won to reach here) is
      // an act of Mastery, whichever tier of anomaly it was.
      applySelfResult(recordAxis('mastery', MASTERY_RESOLVE));

      // Check if it's a backend anomaly (has proper UUID format from backend)
      // Backend anomaly IDs look like: "673ab123_1234567890_123456"
      // Procedural anomaly IDs look like: "chunkX:chunkY:index" (e.g., "0:0:0")
      const isBackendAnomaly = anomaly.id && !anomaly.id.includes(":");

      dlog(`🎯 Resolving ${isBackendAnomaly ? 'BACKEND' : 'procedural'} anomaly`);
      dlog(`   ID: ${anomaly.id}`);
      dlog(`   Type: ${anomaly.type}`);
      dlog(`   Severity: ${anomaly.severity}`);
      dlog(`   Game result: ${anomaly.gameResult?.status}, Score: ${anomaly.gameResult?.score}`);

      if (isBackendAnomaly) {
        // Sync with backend for physics-based anomalies
        try {
          const data = await resolveAnomaly(id, anomaly.id, anomaly.gameResult?.accuracy);

          if (data.ok) {
            // Mark as resolved in this session to prevent double-resolution
            resolvedAnomaliesRef.current.add(anomaly.id);

            setUniverse(data.universe);
            applyDaily(data.daily);
            setLeadGrant({ source: 'anomaly', key: Date.now() });
            dlog(`✅ Backend anomaly resolved!`);
            dlog(`   Stability boost: +${(data.stabilityBoost * 100).toFixed(2)}%`);
            dlog(`   New stability: ${(data.universe.currentState.stabilityIndex * 100).toFixed(1)}%`);
          } else {
            console.error("❌ Backend returned not ok:", data);
          }
        } catch (apiErr) {
          const errorMsg = apiErr.response?.data?.error || apiErr.message;

          // If anomaly is already resolved, mark it as such locally
          if (errorMsg && errorMsg.includes('already resolved')) {
            dlog(`✓ Anomaly was already resolved on backend`);
            resolvedAnomaliesRef.current.add(anomaly.id);
          } else {
            console.error("❌ Failed to resolve backend anomaly:", errorMsg);
            throw apiErr;
          }
        }
      } else {
        // MINOR anomaly (chunk-seeded). Server-validated like discoveries:
        // real RP, real stability, real mission credit, persistent dedup -
        // no longer a client-side illusion that respawned on reload.
        resolvedAnomaliesRef.current.add(anomaly.id);
        try {
          const data = await resolveMinorAnomaly(
            id, anomaly.id, anomaly.severity, anomaly.gameResult?.accuracy ?? 70
          );
          if (data.ok && data.universe) {
            setUniverse(data.universe);
            announceAchievements(data.newAchievements);
            applyDaily(data.daily);
            if (Math.random() < 0.25) setLeadGrant({ source: 'anomaly', key: Date.now() });
            dlog(`✅ Minor anomaly resolved (+${data.reward} RP)`);
          }
        } catch (apiErr) {
          const errorMsg = apiErr.response?.data?.error || apiErr.message;
          if (!errorMsg?.includes('already resolved')) {
            console.error("❌ Failed to resolve minor anomaly:", errorMsg);
          }
        }
      }
    } catch (err) {
      console.error("❌ Unhandled error in anomaly resolution:", err);
    } finally {
      // Only remove from currently-resolving set, not from resolved set
      resolvingAnomaliesRef.current.delete(anomaly.id);
    }
  };

  // Handle scan discoveries from the Phaser scene. The client-side
  // `research` value is display-only; the server recomputes the award.
  const handleDiscovery = async (discovery) => {
    // Optimistic: codex + RP update immediately; server ack reconciles.
    setUniverse((prev) => {
      if (!prev) return prev;
      if ((prev.discoveries || []).some((d) => d.id === discovery.id)) return prev;
      return {
        ...prev,
        // A legacy echo is marked found right away so its lead leaves the map;
        // the server's copy (with the real foundAt) replaces this on ack.
        ...(discovery.category === 'echo' && {
          echoes: (prev.echoes || []).map((e) => (e?.id === discovery.id && !e.foundAt ? { ...e, foundAt: new Date().toISOString() } : e)),
        }),
        discoveries: [
          ...(prev.discoveries || []),
          { ...discovery, researchValue: discovery.research, discoveredAt: new Date().toISOString() },
        ],
        research: {
          ...(prev.research || {}),
          // Optimistically include the survey-streak bonus; the server clamps
          // and reconciles on ack.
          points: (prev.research?.points || 0) + Math.round((discovery.research || 0) * (discovery.surveyMult || 1)),
        },
      };
    });

    // The Self: cataloging the cosmos is the core act of Comprehension. Deep
    // finds - things you had to DESCEND the scales to reach, or the exceptional
    // rarities - carry the "hidden" tag, which also feeds the Wanderer.
    const hidden = discovery.rarity === 'exceptional' || discovery.rarity === 'legendary'
      || discovery.category === 'star' || discovery.category === 'planet';
    applySelfResult(recordAxis('comprehension', comprehensionForDiscovery(discovery.rarity), { hidden }));

    try {
      const data = await submitDiscoveries(id, [discovery]);
      if (data.ok && data.research) {
        setUniverse((prev) => (prev ? { ...prev, research: data.research, ...echoFields(data) } : prev));
      }
      announceAchievements(data.newAchievements);
      applyWonderSets(data.wonderSets);
      applyDaily(data.daily);
    } catch {
      // Server dedup makes retries safe; flush on the next simulate tick.
      pendingDiscoveriesRef.current.push(queued(discovery));
    }
  };

  // Arm the death cinematic the moment an ending appears - whether it happened
  // in front of the player (a live tick flipping status to "ended") or before
  // they opened this universe at all. Once seen, it never plays again.
  //
  // The same moment marks the warden. A universe's death is the largest event
  // in the game and used to move the self by nothing at all; letting one
  // unravel pulls toward the Unmaker, and seeing one through to its natural
  // end is an act of witness. Keyed to the same "seen" flag so re-opening a
  // dead universe can't bank the ending twice.
  useEffect(() => {
    if (universe?.status !== 'ended') return;
    if (hasSeenEnding(id)) return;

    const axis = endingAxis(universe.endCondition);
    if (axis) applySelfResult(recordAxis(axis.kind, axis.weight));

    setPlayEnding(true);
  }, [universe?.status, universe?.endCondition, id]);

  // Travel is the clock: the universe advances by distance flown, reported
  // by useTravelClock. Before each report, re-send any discoveries that
  // failed to submit earlier (offline, transient 5xx) - server-side dedup
  // makes re-sends harmless, and a failing batch is split so one bad entry
  // can't block the rest (see discoveryRetry.js).
  const flushPendingDiscoveries = async () => {
    if (pendingDiscoveriesRef.current.length === 0) return;
    const { results, dropped } = await flushPending(
      pendingDiscoveriesRef.current,
      (list) => submitDiscoveries(id, list),
    );
    const latest = [...results].reverse().find((r) => r?.ok && r.research);
    if (latest) setUniverse((prev) => (prev ? { ...prev, research: latest.research, ...echoFields(latest) } : prev));
    for (const r of results) {
      announceAchievements(r?.newAchievements);
      applyWonderSets(r?.wonderSets);
      applyDaily(r?.daily);
    }
    if (dropped.length) dlog(`⚠️ Gave up on ${dropped.length} discovery submission(s)`, dropped);
  };

  const handleSimulated = (data) => {
    announceAchievements(data.newAchievements);
    if (data.steps > 0) {
      const stats = data.stats;
      dlog(`✅ Travelled ${data.steps} step(s): ${stats.ageGyr} Gyr (${stats.cosmicPhase}), stability ${stats.stability}`);
      if (data.createdAnomalies?.length > 0) {
        dlog(`⚠️  Generated ${data.createdAnomalies.length} new backend anomalies`);
      }
    }
    if (data.hasEnded) {
      console.warn(`🌑 Universe ended: ${data.endCondition} - ${data.endReason}`);
    }
  };

  useTravelClock({
    id,
    universe,
    setUniverse,
    travelRef,
    onSimulated: handleSimulated,
    beforeReport: flushPendingDiscoveries,
  });

  // Cleanup resolved anomalies (every 5 minutes)
  useEffect(() => {
    if (!universe || universe.status === 'ended') return;

    const runCleanup = async () => {
      try {
        const resolvedCount = universe.anomalies?.filter(a => a.resolved).length || 0;

        // Only cleanup if we have more than 100 resolved anomalies
        if (resolvedCount > 100) {
          dlog(`🧹 Cleaning up ${resolvedCount} resolved anomalies...`);

          const data = await cleanupAnomalies(id, 10); // Keep last 10 minutes

          if (data.ok) {
            dlog(`✅ Cleaned ${data.removed} old anomalies (${data.remaining} remaining)`);

            // Refresh universe data
            const uni = await getUniverse(id);
            setUniverse(uni);
          }
        }
      } catch (err) {
        console.warn("⚠️  Cleanup failed:", err.message);
      }
    };

    const cleanupInterval = setInterval(runCleanup, 300000); // Every 5 minutes

    return () => clearInterval(cleanupInterval);
  }, [universe, id]);

  if (error) {
    return (
      <div className="w-full h-full bg-void flex items-center justify-center">
        <div className="text-center max-w-md px-4">
          <div className="text-critical text-lg font-mono mb-6">{error}</div>
          <div className="flex justify-center gap-3">
            <Button onClick={() => window.location.reload()}>Retry</Button>
            <Button variant="secondary" onClick={() => window.location.href = '/dashboard'}>
              Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!universe) {
    return (
      <div className="w-full h-full bg-void flex items-center justify-center">
        <div className="text-center">
          <div className="text-accent text-lg font-mono tracking-wide mb-3 animate-pulse">
            LOADING UNIVERSE
          </div>
          <div className="text-ink-faint text-sm font-mono">
            Initializing cosmic simulation...
          </div>
        </div>
      </div>
    );
  }

  // A universe's death is a sequence, not a screen: the cinematic plays, fades
  // to its own resolve colour, and the epitaph card resolves out of that. It
  // plays ONCE per universe - an ended universe is permanent and the player may
  // reopen it many times; a 7-second animation every visit would be a tax.
  if (universe.status === 'ended') {
    if (playEnding) {
      const endSequence = () => {
        markEndingSeen(id);
        setPlayEnding(false);
      };
      return (
        // If the cinematic can't load or throws, go straight to the summary -
        // never strand the player on a black screen (CinematicBoundary).
        <CinematicBoundary
          fallback={null}
          onFail={(err) => {
            toast(`Cinematic failed: ${err?.message || err}`, 'critical', 10000);
            endSequence();
          }}
        >
          <UniverseEnding universe={universe} onComplete={endSequence} />
        </CinematicBoundary>
      );
    }
    return (
      <UniverseEndPanel
        universe={universe}
        onReturn={() => { window.location.href = '/dashboard'; }}
      />
    );
  }

  return (
    <>
      <PhaserGame
        universe={universe}
        onAnomalyResolved={handleAnomalyResolved}
        onTravelUpdate={handleTravelUpdate}
        onDiscovery={handleDiscovery}
        onPurchaseUpgrade={handlePurchaseUpgrade}
        onContactAction={handleContactAction}
        onDevAction={handleDevAction}
        onClaimMission={handleClaimMission}
        onEventReward={handleEventReward}
        onSeedLife={handleSeedLife}
        onVesselLost={handleVesselLost}
        onSetDoctrine={handleSetDoctrine}
        onWarStrike={handleWarStrike}
        onBombardment={handleBombardment}
        onPreviewEnding={setPreviewEnd}
        onHarvest={handleHarvest}
        onBuildArtifact={handleBuildArtifact}
        daily={daily}
        dailyCelebration={dailyCelebration}
        setCelebration={setCelebration}
        leadGrant={leadGrant}
      />
      {previewEnd && (
        <CinematicBoundary
          fallback={null}
          onFail={(err) => {
            setPreviewEnd(null);
            // A dev tool that fails silently is worse than no dev tool: say
            // exactly what broke, on screen, where it can be reported.
            toast(`Cinematic failed: ${err?.message || err}`, 'critical', 12000);
          }}
        >
          <UniverseEnding
            universe={{ ...universe, endCondition: previewEnd }}
            onComplete={() => setPreviewEnd(null)}
          />
        </CinematicBoundary>
      )}
      <RevelationOverlay selfId={pendingRevelation} onDone={() => setPendingRevelation(null)} />
      {petition && !legacy && (
        <PetitionPanel
          petition={petition}
          simStep={universe.simStep}
          onRespond={handlePetitionResponse}
          onClose={() => {
            dismissedPetitionsRef.current.add(petition.id);
            setPetition(null);
          }}
        />
      )}
      {legacy && (
        <LegacyPanel legacy={legacy} onClose={() => setLegacy(null)} />
      )}
      {fromBigBang && <FadeFromColor color="#ffffff" duration={0.9} />}
    </>
  );
};

export default GameplayPage;