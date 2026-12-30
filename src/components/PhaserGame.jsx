import { useEffect, useRef, useState, useContext } from "react";
import Phaser from "phaser";
import { AuthContext } from "../context/AuthContext";
import { getSettings, onSettingsChange } from "./game/settings.js";
import { useToast } from "./ui/ToastProvider";
import { UniverseSceneFactory } from "./game/scenes/UniverseScene";
import { QuantumStabilizerScene } from "./game/scenes/QuantumStabilizerScene";
import { GravityWellScene } from "./game/scenes/GravityWellScene";
import { CascadeReactionScene } from "./game/scenes/CascadeReactionScene";
import { WaveformCollapseScene } from "./game/scenes/WaveformCollapseScene";
import { ExpansionContainmentScene } from "./game/scenes/ExpansionContainmentScene";
import { StructuralRealignmentScene } from "./game/scenes/StructuralRealignmentScene";
import { PolarityBalanceScene } from "./game/scenes/PolarityBalanceScene";
import { PrimaryInstrument, Console, ControlsHint } from "./game/ui/Panels";
import { PurposePanel } from "./game/ui/PurposePanel";
import { ResearchCounter } from "./game/ui/ResearchCounter";
import { HUDPanel } from "./game/ui/HUDPanel";
import { SurveyStreakOverlay } from "./game/ui/SurveyStreakOverlay";
import SpeedLinesOverlay from "./game/ui/SpeedLinesOverlay";
import SurgeAlarmOverlay from "./game/ui/SurgeAlarmOverlay";
import SituationBanner from "./game/ui/SituationBanner";
import { MinimapPanel } from "./game/ui/MinimapPanel";
import { FullMapPanel } from "./game/ui/FullMapPanel";
import { CodexPanel } from "./game/ui/CodexPanel";
import { SelfPanel } from "./game/ui/SelfPanel";
import { MaterialsPanel } from "./game/ui/MaterialsPanel";
import { DiscoveryToast } from "./game/ui/DiscoveryToast";
import { SignalOverlay } from "./game/ui/SignalOverlay";
import { LifeCometOverlay } from "./game/ui/LifeCometOverlay";
import { WonderReveal, SetCompleteBanner } from "./game/ui/WonderReveal";
import { EchoReveal } from "./game/ui/EchoReveal";
import { ECHO_REVEAL_MS } from "./game/world/echoes";
import { DailySurveyCard, DailyCompleteBanner } from "./game/ui/DailySurveyCard";
import { WONDER_COUNT, isWonderClass } from "./game/world/wonders";
import { setOfKind } from "./game/world/wonderSets";
import { OutfittingPanel } from "./game/ui/OutfittingPanel";
import { SettingsPanel } from "./game/ui/SettingsPanel";
import { ChroniclePanel } from "./game/ui/ChroniclePanel";
import { FirstContactPanel } from "./game/ui/FirstContactPanel";
import { DevPanel } from "./game/ui/DevPanel";
import { MissionsPanel } from "./game/ui/MissionsPanel";
import { AchievementsPanel } from "./ui/AchievementsPanel";
import { HangarPanel } from "./ui/HangarPanel";
import { GameMenu } from "./game/ui/GameMenu";
import { NarratorOverlay } from "./game/ui/NarratorOverlay";
import { CuratorLogPanel } from "./game/ui/CuratorLogPanel";
import { GenesisDirective } from "./game/ui/GenesisDirective";
import { useGenesis } from "./game/ui/useGenesis";
import { CivilizationLocatorPanel } from "./game/ui/CivilizationLocatorPanel";
import { narrate, narrateOnce, pick, CURATOR, setNarratorPaused } from "./game/narrator";
import { resetTutorial } from "./game/tutorialGate";
import { resetBests } from "./game/bestScores";
import { resetClassifyRecord, certifyAllClassify, syncDirectives, resetDirectives } from "./game/wardenProgress";
import { directiveById } from "./game/content/directives";
import { getLoadout } from "../api/userApi";
import { setLoadoutLocal } from "./game/loadoutStore";
import { playSfx, stopEngine, stopAmbient } from "./game/audio";
import { stopMusic } from "./game/music";

const PhaserGame = ({ universe, onAnomalyResolved, onTravelUpdate, onDiscovery, onPurchaseUpgrade, onContactAction, onDevAction, onClaimMission, onEventReward, onSeedLife, onVesselLost, onSetDoctrine, onWarStrike, onBombardment, onPreviewEnding, onHarvest, onBuildArtifact, daily, dailyCelebration, setCelebration, leadGrant }) => {
  const { user } = useContext(AuthContext);
  const toast = useToast();

  const showHint = (message, variant = 'info', duration = 6000) => {
    if (!toast) return;
    toast(message, variant, duration);
  };
  const isAdmin = !!user?.isAdmin;
  const gameRef = useRef(null);
  const sceneRef = useRef(null);
  const [stats, setStats] = useState({ resolved: 0, discovered: 0 });
  const [hudData, setHudData] = useState(null);
  const [minimapData, setMinimapData] = useState(null);
  const [fullMapData, setFullMapData] = useState(null);
  const [isFullMapOpen, setIsFullMapOpen] = useState(false);
  const [discoveryToast, setDiscoveryToast] = useState(null);
  const [wonderReveal, setWonderReveal] = useState(null);
  const [echoReveal, setEchoReveal] = useState(null);
  const [isCodexOpen, setIsCodexOpen] = useState(false);
  const [isSelfOpen, setIsSelfOpen] = useState(false);
  const [isMaterialsOpen, setIsMaterialsOpen] = useState(false);
  const [isOutfittingOpen, setIsOutfittingOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isChronicleOpen, setIsChronicleOpen] = useState(false);
  const [contactCivId, setContactCivId] = useState(null);
  const [isDevOpen, setIsDevOpen] = useState(false);
  const [isMissionsOpen, setIsMissionsOpen] = useState(false);
  const [isAchievementsOpen, setIsAchievementsOpen] = useState(false);
  const [isHangarOpen, setIsHangarOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLocatorOpen, setIsLocatorOpen] = useState(false);
  const [waypointCivId, setWaypointCivId] = useState(null);
  const [isCuratorLogOpen, setIsCuratorLogOpen] = useState(false);
  const [showPerformanceTelemetry, setShowPerformanceTelemetry] = useState(getSettings().performanceTelemetry);
  const [performanceMetrics, setPerformanceMetrics] = useState({ fps: 0, delta: 0 });
  const [performanceHistory, setPerformanceHistory] = useState([]);
  const [loadout, setLoadout] = useState(null); // { hull, shipColor } - fetched once, applied at scene creation

  // Fetch the player's saved hull/color before the scene mounts: seed the
  // module store the scene reads at spawn (and polls each frame for live
  // Hangar swaps), then unblock scene creation via the state gate.
  useEffect(() => {
    let cancelled = false;
    getLoadout()
      .then((data) => {
        if (cancelled) return;
        setLoadoutLocal(data.hull, data.shipColor);
        setLoadout({ hull: data.hull, shipColor: data.shipColor });
      })
      .catch(() => { if (!cancelled) setLoadout({ hull: 'interceptor', shipColor: '#dfa73f' }); });
    return () => { cancelled = true; };
  }, []);

  // Scan completions: show the toast locally, then hand the discovery up to
  // GameplayPage for the backend submission / optimistic universe update.
  //
  // classesSeenRef: every objectClass this universe has catalogued. A ref, not
  // state, because the scene holds on to this handler from game creation - it
  // must not read a stale `universe` from that first render's closure.
  const classesSeenRef = useRef({ ready: false, set: new Set() });
  useEffect(() => {
    if (!universe) return;
    const seen = classesSeenRef.current;
    for (const d of universe.discoveries || []) if (d.objectClass) seen.set.add(d.objectClass);
    seen.ready = true;
  }, [universe]);

  const handleDiscoveryFromScene = (discovery) => {
    const seen = classesSeenRef.current;
    // "First of its kind" only means something once we know what's been seen.
    const isNewClass = seen.ready && !!discovery.objectClass && !seen.set.has(discovery.objectClass);
    if (discovery.objectClass) seen.set.add(discovery.objectClass);

    if (discovery.category === 'echo') {
      // A legacy echo: EchoSystem played the in-world beat; this is the card.
      // The scene holds the live universe (this handler's closure doesn't).
      const echo = (sceneRef.current?.universe?.echoes || []).find((e) => e?.id === discovery.id) ?? null;
      setEchoReveal({ discovery, echo, key: Date.now() });
      onDiscovery?.(discovery);
      return;
    }

    if (discovery.category === 'wonder' || isWonderClass(discovery.objectClass)) {
      // The Hunt's payoff: SignalSystem already played the fanfare in-world;
      // this is the card. No corner toast - one celebration, not two.
      const found = [...seen.set].filter(isWonderClass).length;
      const set = setOfKind(discovery.objectClass);
      setWonderReveal({
        discovery, found, total: WONDER_COUNT, isNewKind: isNewClass, key: Date.now(),
        set: set && { label: set.label, got: set.members.filter((m) => seen.set.has(m)).length, total: set.members.length },
      });
      onDiscovery?.(discovery);
      return;
    }

    playSfx('discovery', discovery.rarity);
    narrateOnce('first-scan', pick(CURATOR.firstScan));
    if (discovery.rarity === 'exceptional') narrate(pick(CURATOR.exceptional));
    setDiscoveryToast({ discovery, isNewClass, key: Date.now() });
    onDiscovery?.(discovery);
  };

  // Rumours (systems/RumourSystem.js) earned outside the scene: a sealed
  // critical tear (leadGrant, from GameplayPage) and a finished Daily Survey.
  // The scene queues a grant itself if you're inside a galaxy right now.
  useEffect(() => {
    if (leadGrant) sceneRef.current?.grantRumour?.(leadGrant.source);
  }, [leadGrant]);

  // The Genesis Directive ended (finished or skipped): hand the new warden
  // their first lead, so the hunt picks up where the induction stops.
  // RumourSystem holds the usual Wonder-found lead back during the arc.
  const genesis = useGenesis();
  const handleGenesisComplete = () => {
    setTimeout(() => sceneRef.current?.grantRumour?.('genesis'), 2500);
  };
  useEffect(() => {
    if (!dailyCelebration) return;
    // After the survey banner has had its moment.
    const t = setTimeout(() => sceneRef.current?.grantRumour?.('daily'), 7000);
    return () => clearTimeout(t);
  }, [dailyCelebration]);

  // Open/close blips for the overlay panels. Compared against previous state
  // so the mount itself (all closed) never fires a sound.
  const prevPanelsRef = useRef({ map: false, codex: false, outfitting: false, settings: false, chronicle: false, contact: false });
  // The Long Directive advances by DERIVATION - each beat is a pure predicate
  // over the universe and The Self - so the whole arc needs exactly one hook
  // instead of a completion call in every reward path it touches.
  useEffect(() => {
    if (!universe) return;
    const earned = syncDirectives(universe);
    for (const id of earned) {
      const beat = directiveById(id);
      if (!beat) continue;
      playSfx('surveyMilestone');
      narrate(`${beat.label} — done. ${beat.reward}`, 'proud');
    }
  }, [universe]);

  useEffect(() => {
    const prev = prevPanelsRef.current;
    const next = { map: isFullMapOpen, codex: isCodexOpen, outfitting: isOutfittingOpen, settings: isSettingsOpen, chronicle: isChronicleOpen, contact: !!contactCivId, missions: isMissionsOpen, achievements: isAchievementsOpen, hangar: isHangarOpen, menu: isMenuOpen };
    Object.keys(next).forEach((k) => {
      if (next[k] !== prev[k]) playSfx(next[k] ? 'uiOpen' : 'uiClose');
    });
    prevPanelsRef.current = next;
  }, [isFullMapOpen, isCodexOpen, isOutfittingOpen, isSettingsOpen, isChronicleOpen, contactCivId, isMissionsOpen, isAchievementsOpen, isHangarOpen, isMenuOpen]);

  // HUD update callback
  const handleHUDUpdate = (data) => {
    setHudData(data);
    if (data?.hull !== undefined && data.hull <= 30 && data.hull > 0) {
      narrateOnce('hull-critical', pick(CURATOR.hullCritical));
    }
    // Travel is the clock: the mileage counter feeds GameplayPage's reporter
    if (data?.travel) {
      onTravelUpdate?.(data.travel);
    }
  };

  // Minimap update callback
  const handleMinimapUpdate = (data) => {
    setMinimapData(data);
  };

  // Full map update callback
  const handleFullMapUpdate = (data) => {
    setFullMapData(data);
  };

  useEffect(() => {
    const unsubscribe = onSettingsChange((settings) => {
      setShowPerformanceTelemetry(settings.performanceTelemetry);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!showPerformanceTelemetry) return;

    let timeoutId;
    const updateMetrics = () => {
      const game = gameRef.current;
      if (game?.loop) {
        const fps = Math.round(game.loop.actualFps || 0);
        const delta = Number((game.loop.delta || 0).toFixed(1));
        setPerformanceMetrics({ fps, delta });
        setPerformanceHistory((prev) => {
          const next = [...prev, delta];
          return next.length > 16 ? next.slice(next.length - 16) : next;
        });
      }
      timeoutId = window.setTimeout(updateMetrics, 250);
    };

    updateMetrics();
    return () => window.clearTimeout(timeoutId);
  }, [showPerformanceTelemetry]);

  // Real pause: freeze the game whenever a blocking menu/panel is open (but
  // never during a minigame, which drives its own scene). Fixes "pausing
  // doesn't pause the game" - opening the ESC menu now actually stops the ship,
  // surges, hazards and timers.
  const anyPanelOpen = isMenuOpen || isCodexOpen || isSelfOpen || isOutfittingOpen || isSettingsOpen
    || isChronicleOpen || !!contactCivId || isMissionsOpen || isAchievementsOpen
    || isHangarOpen || isDevOpen || isFullMapOpen || isLocatorOpen || isCuratorLogOpen
    || isMaterialsOpen;
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene?.pauseGame) return;
    if (anyPanelOpen && !scene.inputSystem?.isMinigameActive) scene.pauseGame();
    else scene.resumeGame();
    // The Curator pauses with the game: no lines typing behind a menu.
    setNarratorPaused(!!scene.paused);
  }, [anyPanelOpen]);
  // Leaving the game with a menu open must not leave the Curator frozen.
  useEffect(() => () => setNarratorPaused(false), []);

  // The scene only sends full-map data while the map is open - it's the
  // heaviest UI feed, and it used to be sent every frame, unseen.
  useEffect(() => {
    sceneRef.current?.setFullMapOpen?.(isFullMapOpen);
  }, [isFullMapOpen]);

  // Map toggle handler
  const handleMapToggle = () => {
    setIsFullMapOpen(prev => !prev);
  };

  // Overlay hotkeys. ESC behaves like a real game: closes whatever overlay
  // is open first, otherwise toggles Settings - and does nothing while a
  // minigame is running, where ESC already means "abort minigame".
  useEffect(() => {
    const handleKeyPress = (e) => {
      // A minigame owns the keyboard while it runs. ESC was already guarded
      // for exactly this reason, but the twelve letter hotkeys were not - so
      // pressing C mid-containment threw the Codex over a running minigame
      // that kept playing underneath it. One guard, applied consistently.
      if (sceneRef.current?.inputSystem?.isMinigameActive) return;

      if (e.key === 'm' || e.key === 'M') {
        handleMapToggle();
      }
      if (e.key === 'c' || e.key === 'C') {
        setIsCodexOpen(prev => !prev);
      }
      if (e.key === 'j' || e.key === 'J') {
        setIsSelfOpen(prev => !prev);
      }
      // I for inventory, NOT G: the scene already binds keydown-G to First
      // Contact (InputSystem), so binding Materials there fired both - the
      // panel opened and you hailed a civilization at the same time.
      if (e.key === 'i' || e.key === 'I') {
        setIsMaterialsOpen(prev => !prev);
      }
      if (e.key === 'u' || e.key === 'U') {
        setIsOutfittingOpen(prev => !prev);
      }
      if (e.key === 'l' || e.key === 'L') {
        setIsChronicleOpen(prev => !prev);
      }
      if ((e.key === 'k' || e.key === 'K') && isAdmin) {
        setIsDevOpen(prev => !prev);
      }
      if (e.key === 'o' || e.key === 'O') {
        setIsMissionsOpen(prev => !prev);
      }
      if (e.key === 'p' || e.key === 'P') {
        setIsAchievementsOpen(prev => !prev);
      }
      if (e.key === 'h' || e.key === 'H') {
        setIsHangarOpen(prev => !prev);
      }
      if (e.key === 'b' || e.key === 'B') {
        setIsLocatorOpen(prev => !prev);
      }
      if (e.key === 't' || e.key === 'T') {
        setIsCuratorLogOpen(prev => !prev);
      }
      if (e.key === 'Escape') {
        if (sceneRef.current?.inputSystem?.isMinigameActive) return;
        if (isCuratorLogOpen) { setIsCuratorLogOpen(false); return; }
        if (isLocatorOpen) { setIsLocatorOpen(false); return; }
        if (isDevOpen) { setIsDevOpen(false); return; }
        if (contactCivId) { setContactCivId(null); return; }
        if (isMissionsOpen) { setIsMissionsOpen(false); return; }
        if (isAchievementsOpen) { setIsAchievementsOpen(false); return; }
        if (isHangarOpen) { setIsHangarOpen(false); return; }
        if (isFullMapOpen) { setIsFullMapOpen(false); return; }
        if (isCodexOpen) { setIsCodexOpen(false); return; }
        if (isSelfOpen) { setIsSelfOpen(false); return; }
        if (isMaterialsOpen) { setIsMaterialsOpen(false); return; }
        if (isOutfittingOpen) { setIsOutfittingOpen(false); return; }
        if (isChronicleOpen) { setIsChronicleOpen(false); return; }
        if (isSettingsOpen) { setIsSettingsOpen(false); return; }
        // Nothing open: ESC is the game menu hub
        setIsMenuOpen(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [isFullMapOpen, isCodexOpen, isSelfOpen, isOutfittingOpen, isChronicleOpen, contactCivId, isDevOpen, isAdmin, isMissionsOpen, isAchievementsOpen, isHangarOpen, isSettingsOpen, isLocatorOpen, isCuratorLogOpen, isMaterialsOpen]);

  useEffect(() => {
    // Wait for the saved loadout so the ship never spawns/pops from a
    // default hull into the player's actual one.
    if (!loadout) return;

    const SceneClass = UniverseSceneFactory({
      universe,
      onAnomalyResolved,
      setStats,
      onHUDUpdate: handleHUDUpdate,
      onMinimapUpdate: handleMinimapUpdate,
      onFullMapUpdate: handleFullMapUpdate,
      onDiscovery: handleDiscoveryFromScene,
      onCivContact: (civId) => {
        // A people you seeded with a life comet already has a word for you.
        const civ = (sceneRef.current?.universe?.civilizations || []).find((c) => c.id === civId);
        if (civ?.seeded) narrateOnce(`seeded-hail:${civId}`, pick(CURATOR.lifeComet.hail), 'awe');
        else narrateOnce('first-contact', pick(CURATOR.firstContact));
        setContactCivId(civId);
        // Reaching a civ you were guided to ends the guidance.
        setWaypointCivId((cur) => {
          if (cur === civId) sceneRef.current?.clearCivWaypoint?.();
          return cur === civId ? null : cur;
        });
      },
      // Phaser boots async - getScene() right after construction returns
      // null, which left sceneRef dead for every consumer. The scene calls
      // this from create(), when it actually exists.
      onSceneReady: (scene) => { sceneRef.current = scene; },
      onEventReward,
      onSeedLife,
      onVesselLost,
      onWaypointArrive: () => setWaypointCivId(null),
      onHint: showHint,
      onWarStrike,
      onBombardment,
      onHarvest,
    });

    const container = document.getElementById("phaser-container");
    if (!container) return;

    const config = {
      type: Phaser.AUTO,
      backgroundColor: "#000000",
      parent: "phaser-container",
      // Right-click context menu on the canvas steals keyup events and
      // leaves movement keys stuck down - kill it entirely
      disableContextMenu: true,
      physics: {
        default: "arcade",
        arcade: { gravity: { y: 0 }, debug: false },
      },
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: "100%",
        height: "100%",
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [
        SceneClass,
        QuantumStabilizerScene,
        GravityWellScene,
        CascadeReactionScene,
        WaveformCollapseScene,
        ExpansionContainmentScene,
        StructuralRealignmentScene,
        PolarityBalanceScene,
      ]
    };

    if (!gameRef.current) {
      gameRef.current = new Phaser.Game(config);
      gameRef.current.scene.start("UniverseScene", { universe, onAnomalyResolved, setStats });
      // NOTE: no getScene() here - it returns null before Phaser's async
      // boot completes. sceneRef is set by the scene itself via onSceneReady.
    }

    const resizeHandler = () => {
      if (gameRef.current && container) {
        gameRef.current.scale.resize(container.clientWidth, container.clientHeight);
      }
    };

    const resizeObserver = new ResizeObserver(resizeHandler);
    resizeObserver.observe(container);
    window.addEventListener("resize", resizeHandler);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", resizeHandler);
      if (gameRef.current) {
        try {
          gameRef.current.destroy(true);
        } catch (e) {
          console.error("Cleanup error:", e);
        }
      }
      gameRef.current = null;
      sceneRef.current = null;
      // The audio engine lives outside Phaser - destroying the game does not
      // silence it, so the drone/hum must be stopped here or it would keep
      // playing on the dashboard after leaving the universe.
      stopEngine();
      stopAmbient();
      stopMusic();
    };
  }, [universe?.seed, universe?.name, loadout]);

  useEffect(() => {
    if (sceneRef.current && universe) {
      sceneRef.current.updateFromUniverse(universe);
    }
    // upgrades must be a dep: InputSystem/ScanSystem read stat modifiers off
    // the scene's universe reference, which only refreshes through this effect
  }, [universe?.anomalies, universe?.currentState, universe?.discoveries, universe?.upgrades, universe?.civilizations]);

  return (
    <div className="w-full h-full bg-void relative overflow-hidden">
      {/* Speed lines - traversal juice, behind all the UI */}
      <SpeedLinesOverlay velocity={hudData?.velocity} slip={hudData?.traversal?.slip} />

      {/* Currency, primary instrument, and the main-goal tracker - top left.
          Reading order: what you have -> where you are -> what you're for. */}
      <div className="absolute top-5 left-5 z-10 flex flex-col gap-3">
        <ResearchCounter universe={universe} />
        <PrimaryInstrument universe={universe} travel={hudData?.travel} />
        <PurposePanel universe={universe} inducting={genesis.active} />
        {/* A new warden's induction (firstSession.js) takes the last slot;
            the Daily Survey waits until it's over - one list at a time. */}
        <GenesisDirective universe={universe} onComplete={handleGenesisComplete} />
        {/* Today's survey: last in reading order - a nudge, not a headline. */}
        {!genesis.active && <DailySurveyCard daily={daily} />}
      </div>

      {/* Right column: radar, console, controls hint - stacked in normal
          flow (not independently-positioned absolute blocks) so a taller
          Console or a resized radar (settings) can never overlap the hint
          pinned below it. Scrolls internally if the viewport is short. */}
      <div className="absolute top-5 right-5 bottom-5 z-10 flex flex-col items-end gap-3 pointer-events-none">
        <div className="pointer-events-auto shrink-0">
          <MinimapPanel minimapData={minimapData} onMapToggle={handleMapToggle} />
        </div>
        <div className="pointer-events-auto min-h-0 overflow-y-auto">
          <Console universe={universe} stats={stats} />
        </div>
        <div className="pointer-events-auto shrink-0 mt-auto">
          <ControlsHint />
        </div>
      </div>

      {/* Bottom center: the Curator, the Hunt's readout and the telemetry
          bar, top to bottom, in one column. The Curator used to be pinned at
          a fixed height above the bar and covered the Hunt readout whenever
          that grew - in flow, nothing here can sit on anything else. */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
        <NarratorOverlay />
        <LifeCometOverlay comet={hudData?.lifeComet} />
        {/* The Hunt's readout rides on top of the telemetry bar, in flow, so
            the two can never overlap however tall the reading gets. */}
        <SignalOverlay signal={hudData?.signal} lead={hudData?.lead} echo={hudData?.echo} />
        <HUDPanel hudData={hudData} />
      </div>

      {/* Top center: one column, in flow, so these stack instead of landing
          on the same spot (they used to be three separately-pinned boxes).
          Rank order: a SITUATION outranks the surge it's made of, and both
          outrank the scanning streak. */}
      <div className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2">
        <SituationBanner situation={hudData?.situation} />
        <SurgeAlarmOverlay surge={hudData?.surge} />
        <SurveyStreakOverlay survey={hudData?.survey} />
      </div>

      {/* Full Map Overlay */}
      <FullMapPanel
        isOpen={isFullMapOpen}
        onClose={handleMapToggle}
        fullMapData={fullMapData}
        difficulty={universe?.difficulty}
      />

      {showPerformanceTelemetry && (
        <div className="pointer-events-none absolute bottom-5 left-5 z-20 w-[170px] rounded border border-ink/20 bg-black/70 px-3 py-2 text-left text-[11px] font-mono text-ink">
          <div className="font-semibold text-[12px] text-white/90 mb-1">Performance</div>
          <div className="grid gap-0.5">
            <div>FPS: {performanceMetrics.fps}</div>
            <div>Frame: {performanceMetrics.delta} ms</div>
          </div>
          <div className="mt-2 h-10 w-full overflow-hidden rounded border border-white/10 bg-white/5">
            <div className="relative h-full w-full">
              <div className="absolute bottom-0 left-0 flex h-full items-end gap-0.5 px-0.5">
                {performanceHistory.map((dt, index) => {
                  const height = Math.min(100, Math.max(8, 100 - dt));
                  const shade = dt > 30 ? 'bg-red-400' : dt > 18 ? 'bg-amber-400' : 'bg-emerald-400';
                  return (
                    <div
                      key={index}
                      className={`${shade} inline-block h-[calc(${height}%)] w-1 rounded-sm`}
                      style={{ height: `${height}%` }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
          <div className="text-ink-faint text-[10px] mt-1">Toggle in Settings</div>
        </div>
      )}

      {/* Discovery toast + Codex + Outfitting overlays */}
      <DiscoveryToast toast={discoveryToast} />
      <WonderReveal reveal={wonderReveal} />
      {/* Celebrations queue rather than stack: Wonder card, then set, then survey. */}
      <SetCompleteBanner
        celebration={setCelebration}
        delayMs={wonderReveal ? Math.max(0, wonderReveal.key + 6800 - Date.now()) : 0}
      />
      <EchoReveal reveal={echoReveal} />
      <DailyCompleteBanner
        celebration={dailyCelebration}
        delayMs={Math.max(
          wonderReveal ? wonderReveal.key + 6800 - Date.now() : 0,
          echoReveal ? echoReveal.key + ECHO_REVEAL_MS + 300 - Date.now() : 0,
          setCelebration && Date.now() - setCelebration.key < 7000 ? setCelebration.key + 13800 - Date.now() : 0,
          0,
        )}
      />
      <CodexPanel
        isOpen={isCodexOpen}
        onClose={() => setIsCodexOpen(false)}
        universe={universe}
        getLeads={() => sceneRef.current?.listRumours?.() ?? []}
      />
      <SelfPanel isOpen={isSelfOpen} onClose={() => setIsSelfOpen(false)} />
      <MaterialsPanel
        isOpen={isMaterialsOpen}
        onClose={() => setIsMaterialsOpen(false)}
        universe={universe}
        onBuild={async (kind) => {
          // The scene supplies WHERE - position plus the cosmic scale and
          // descent path, so an artifact never renders at a scale it wasn't
          // planted at.
          const res = await onBuildArtifact?.(kind, sceneRef.current?.getBuildSite?.());
          sceneRef.current?.artifactSystem?.sync?.();
          return res;
        }}
      />
      <OutfittingPanel
        isOpen={isOutfittingOpen}
        onClose={() => setIsOutfittingOpen(false)}
        universe={universe}
        onPurchase={onPurchaseUpgrade}
        onSetDoctrine={onSetDoctrine}
      />
      <SettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
      <ChroniclePanel
        isOpen={isChronicleOpen}
        onClose={() => setIsChronicleOpen(false)}
        universe={universe}
      />
      <FirstContactPanel
        civId={contactCivId}
        onClose={() => setContactCivId(null)}
        universe={universe}
        onAction={onContactAction}
      />
      {isAdmin && (
        <DevPanel
          isOpen={isDevOpen}
          onClose={() => setIsDevOpen(false)}
          onDevAction={onDevAction}
          onClientAction={(action) => {
            // The end cinematic is a React overlay, not a Phaser scene, so it
            // never reaches sceneRef - bubble it up to the page that owns it.
            if (action.startsWith('preview-ending:')) {
              onPreviewEnding?.(action.slice('preview-ending:'.length));
              return true;
            }
            // Personal bests live in a module, not on the scene.
            if (action === 'reset-bests') {
              resetBests();
              showHint('Minigame personal bests cleared.', 'info', 4000);
              return true;
            }
            // Certification also lives in a module (The Self), not the scene.
            if (action === 'reset-classify') {
              resetClassifyRecord();
              showHint('Classify certification cleared — the prompt is back on every galaxy.', 'info', 5000);
              return true;
            }
            if (action === 'reset-directives') {
              resetDirectives();
              showHint('The Long Directive reset — reopen Objectives [O] to see it from the top.', 'info', 5000);
              return true;
            }
            if (action === 'certify-classify') {
              certifyAllClassify();
              showHint('Certified in every morphology — the prompt should now stay quiet, and still pay.', 'info', 6000);
              return true;
            }
            // Logic lives on the scene (devAction) - if this warns, the
            // running Phaser scene predates the current code: hard-refresh.
            const ok = sceneRef.current?.devAction?.(action);
            if (!ok) console.warn(`[DevPanel] client action '${action}' failed - scene missing or stale (reload the tab)`);
            return !!ok;
          }}
        />
      )}
      <MissionsPanel
        isOpen={isMissionsOpen}
        onClose={() => setIsMissionsOpen(false)}
        universe={universe}
        onClaim={onClaimMission}
      />
      <AchievementsPanel
        isOpen={isAchievementsOpen}
        onClose={() => setIsAchievementsOpen(false)}
      />
      {/* Live swap needs no wiring: HangarPanel writes the loadout store on
          save, and the running scene polls it every frame */}
      <HangarPanel
        isOpen={isHangarOpen}
        onClose={() => setIsHangarOpen(false)}
      />
      <GameMenu
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        universeName={universe?.name}
        onOpenPanel={(id) => {
          const open = {
            missions: setIsMissionsOpen,
            codex: setIsCodexOpen,
            self: setIsSelfOpen,
            materials: setIsMaterialsOpen,
            outfitting: setIsOutfittingOpen,
            hangar: setIsHangarOpen,
            chronicle: setIsChronicleOpen,
            achievements: setIsAchievementsOpen,
            map: setIsFullMapOpen,
            locator: setIsLocatorOpen,
            transmissions: setIsCuratorLogOpen,
            settings: setIsSettingsOpen,
            'replay-tutorial': () => {
              resetTutorial();
              showHint('Tutorial re-enabled â€” start a new universe to replay the guided opening.', 'info', 7000);
            },
          }[id];
          open?.(true);
        }}
      />
      <CivilizationLocatorPanel
        isOpen={isLocatorOpen}
        onClose={() => setIsLocatorOpen(false)}
        universe={universe}
        activeCivId={waypointCivId}
        onGuide={(civId) => {
          // If the running scene predates this code (Vite HMR keeps the old
          // Phaser scene alive), setCivWaypoint won't exist - tell the player
          // to reload rather than fail silently.
          if (typeof sceneRef.current?.setCivWaypoint !== 'function') {
            showHint('Reload the page to enable the Locator (Ctrl+Shift+R).', 'warn', 8000);
            return;
          }
          setWaypointCivId(civId);
          sceneRef.current.setCivWaypoint(civId);
          setIsLocatorOpen(false);
          showHint('Locator engaged â€” follow the green arrow. ENTER to descend into a marked structure.', 'info', 7000);
        }}
        onStop={() => {
          setWaypointCivId(null);
          sceneRef.current?.clearCivWaypoint?.();
        }}
      />
      <CuratorLogPanel isOpen={isCuratorLogOpen} onClose={() => setIsCuratorLogOpen(false)} />

      <div id="phaser-container" className="w-full h-full" />
    </div>
  );
};

export default PhaserGame;
