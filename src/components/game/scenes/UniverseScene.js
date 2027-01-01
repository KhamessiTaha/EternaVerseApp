import Phaser from "phaser";
import seedrandom from "seedrandom";
import { getChunkCoords, lerpFactorByDelta } from "../utils";
import { STABILITY_CRITICAL_THRESHOLD } from "../constants";
import { worldSeed } from "../world/worldScales.js";
import { getSettings, onSettingsChange } from "../settings.js";
import { startAmbient, stopAmbient, updateEngine, stopEngine } from "../audio.js";
import { startMusic, stopMusic } from "../music.js";
import { ChunkSystem } from "../systems/ChunkSystem";
import { TextureFactory } from "../graphics/TextureFactory.js";
import { ObjectBaker } from "../graphics/bake/ObjectBaker.js";
import { createGlBaker } from "../graphics/bake/glBaker.js";
import { BackgroundSystem } from "../systems/BackgroundSystem.js";
import { ScanSystem } from "../systems/ScanSystem.js";
import { AnomalySystem } from "../systems/AnomalySystem";
import { MinimapSystem } from "../systems/MinimapSystem";
import { FullMapSystem } from "../systems/FullMapSystem";
import { InputSystem } from "../systems/InputSystem";
import { HUD } from "../systems/HUD";
import { PlayerObject } from "../systems/PlayerObject";
import { CivilizationSystem } from "../systems/CivilizationSystem";
import { CombatSystem } from "../systems/CombatSystem";
import { RiftSpawnSystem } from "../systems/RiftSpawnSystem";
import { CivFleetSystem } from "../systems/CivFleetSystem";
import { WaypointSystem } from "../systems/WaypointSystem";
import { CuratorMarks } from "../systems/CuratorMarks";
import { GravitySlingSystem } from "../systems/GravitySlingSystem";
import { SurgeSystem } from "../systems/SurgeSystem";
import { SituationDirector } from "../systems/SituationDirector";
import { ArtifactSystem } from "../systems/ArtifactSystem";
import { HazardSystem } from "../systems/HazardSystem";
import { SalvageSystem } from "../systems/SalvageSystem";
import { AbilitySystem } from "../systems/AbilitySystem";
import { CosmicEventSystem } from "../systems/CosmicEventSystem";
import { LifeCometSystem } from "../systems/LifeCometSystem.js";
import { SignalSystem } from "../systems/SignalSystem";
import { createChartedStore } from "../world/chartedStore.js";
import { curatorBusy } from "../world/curatorBusy.js";
import { createTravelStore } from "../world/travelStore.js";
import {
  createOdometer, feedOdometer, startTotal, stepFraction, galacticPosition, resumePosition,
} from "../world/travelOdometer.js";
import { RumourSystem } from "../systems/RumourSystem.js";
import { EchoSystem } from "../systems/EchoSystem.js";
import { getLoadoutLocal } from "../loadoutStore.js";
import { narrateOnce, pick, muse, CURATOR, startPromptCadence, stopPromptCadence } from "../narrator.js";
import { scaleNavigationMethods } from "./universe/scaleNavigation.js";
import { shipLossMethods } from "./universe/shipLoss.js";
import { minigameFlowMethods } from "./universe/minigameFlow.js";
import { shipFeelMethods } from "./universe/shipFeel.js";
import { firstLightMethods } from "./universe/firstLight.js";
import { mapLayersMethods } from "./universe/mapLayers.js";
import { graphicsMethods } from "./universe/graphics.js";
import { devActionsMethods } from "./universe/devActions.js";
import { musicMethods } from "./universe/music.js";

// The universe scene. This file keeps its lifecycle - construction, systems,
// the per-frame update, pause, resize, sync from React, shutdown - and the
// concerns that grew large are in scenes/universe/, mixed onto the prototype
// at the bottom: scale navigation, ship loss, minigame flow, ship feel, First
// Light, the map layers, graphics settings, dev actions and the soundtrack.

// Module-level, not per-scene: survives remounts (leaving and re-entering a
// universe within the same tab) so the full orientation toast only ever
// shows once per browser session, same lifetime as narrator.js's `said` set.
let welcomeHintShown = false;
let canvasHintShown = false;

// How often the scene feeds the React UI (see _pushUi).
const UI_PUSH_MS = 33;

export const UniverseSceneFactory = (props) => {
  const { onHUDUpdate, onMinimapUpdate, onFullMapUpdate, onDiscovery, onCivContact, onSceneReady, onEventReward, onSeedLife, onVesselLost, onWaypointArrive, onHint, onWarStrike, onBombardment, onHarvest, onRequestSurge, onLore } = props;

  class UniverseScene extends Phaser.Scene {
    constructor() {
      super({ key: "UniverseScene" });
      this.currentChunk = null;
      this.lastChunkCheck = 0;
      this.CHUNK_CHECK_INTERVAL = 150; // ms (update chunk every 150ms) !!!up for testing!!!
      this.onHUDUpdate = onHUDUpdate;
      this.onMinimapUpdate = onMinimapUpdate;
      this.onFullMapUpdate = onFullMapUpdate;
      this.onDiscovery = onDiscovery;
      this.onCivContact = onCivContact;
      this.onSceneReady = onSceneReady;
      this.onEventReward = onEventReward;
      // The Life Comet struck a world: ask the server whether life takes hold
      // (resolves { ok, reason?, people?, civId?, worldsSeeded? }; never throws).
      this.onSeedLife = onSeedLife;
      this.onVesselLost = onVesselLost;
      this.onWaypointArrive = onWaypointArrive;
      this.onHint = onHint;
      this.onWarStrike = onWarStrike;
      this.onBombardment = onBombardment;
      // Matter harvested from a cosmic source (materials.js). The server owns
      // the era gate, so this only reports WHERE the harvest happened.
      this.onHarvest = onHarvest;
      // Ask the server to open a surge (SurgeSystem): resolves to its response
      // or { ok: false }; never throws.
      this.onRequestSurge = onRequestSurge;
      // Something was learned from a lore object (CosmicEventSystem): a comet
      // sample, a forged star, a boarded derelict. React shows the card.
      this.onLore = onLore;
    }

    init({ universe, onAnomalyResolved, setStats }) {
      this.universe = universe;
      this.onAnomalyResolved = onAnomalyResolved;
      this.setStats = setStats;
      this.rng = seedrandom(universe.seed ?? "default");
    }

    preload() {
      // Ship hulls and default object textures are procedurally drawn. Any
      // optional custom PNG art (customAssets.js) is loaded here and overrides
      // the matching procedural texture; missing files fall back automatically.
      TextureFactory.queueCustomAssets(this);
    }

    create() {
      // Cosmic Scales: which nested scale we're flying (galactic by default)
      // and the id/label chain of structures descended into. Must exist before
      // the first chunk load, since ChunkSystem seeds off worldSeed().
      this.world = { scale: "galactic", path: [], labels: [] };
      this.descentStack = [];

      // Textures must exist before any chunk renders its objects.
      this.textureFactory = new TextureFactory(this, this.universe.seed ?? "default");
      this.textureFactory.generateAll();

      // The map that remembers (The Hunt): galactic chunks you've flown through.
      this.charted = createChartedStore(this.universe?._id ?? this.universe?.id);
      // Writes are throttled, and closing the tab never runs scene shutdown -
      // save whenever the page is hidden so the last sectors aren't lost.
      // Travel is the clock: the mileage counter (galactic flight only) and
      // its local record, which outlives a tab closed before the last report.
      // The session resumes from whichever of server and record knows more.
      this.travelStore = createTravelStore(this.universe?._id ?? this.universe?.id);
      this._travelRecord = this.travelStore.load();
      this.odometer = createOdometer(startTotal(this.universe?.travel, this._travelRecord));
      // Owned by the scene, not copied from the server on every sync: it
      // moves when the ship actually respawns (shipLoss.js), so a report sent
      // between the death and the respawn can't pair the new epoch with the
      // old position. Server values are adopted in updateFromUniverse.
      this._travelEpoch = Math.max(this.universe?.travel?.epoch ?? 0, this._travelRecord?.epoch ?? 0);
      this._travelTeleport = true;
      this._travelChangedAt = -Infinity;

      this._flushCharted = () => {
        if (document.visibilityState !== "hidden") return;
        this.charted?.flush();
        this.travelStore?.flush();
      };
      document.addEventListener("visibilitychange", this._flushCharted);
      window.addEventListener("pagehide", this._flushCharted);

      this.backgroundSystem = new BackgroundSystem(this);
      this.backgroundSystem.create(getSettings().graphicsQuality);

      this.initSystems();
      // Every star, galaxy and planet gets its own baked look (graphics/bake).
      // Null baker without WebGL2: everything keeps its static texture.
      this.objectBaker = new ObjectBaker(this, createGlBaker());
      // Phaser.AUTO quietly falls back to Canvas when the browser has no
      // WebGL. Everything still works, drawn by the CPU, at a fraction of the
      // frame rate: say so instead of leaving the player to guess why.
      const canvasMode = this.game.renderer.type === Phaser.CANVAS;
      console.info(
        `[graphics] renderer: ${canvasMode ? "Canvas (no WebGL)" : "WebGL"}, object bakes: ${this.objectBaker.baker ? "on" : "off"}`,
      );
      if (canvasMode && this.onHint && !canvasHintShown) {
        canvasHintShown = true;
        this.onHint(
          "This browser has graphics acceleration turned off, so the universe is drawn without the GPU and will run slowly. In Chrome: Settings → System → turn on \"Use graphics acceleration when available\", then relaunch. The desktop app is not affected.",
          "warn",
          15000,
        );
      }
      this.createPlayer();
      this.initLighting();
      this.applyGraphicsQuality(); // also sets the baker's quality

      // Arm the scripted opening BEFORE the first chunk load, so the spawn
      // chunk is generated with the First Light anomaly already in it.
      this._armFirstLight();

      this.currentChunk = getChunkCoords(this.player.x, this.player.y);
      this.chunkSystem.loadNearbyChunks(
        this.currentChunk.chunkX,
        this.currentChunk.chunkY,
      );
      this._chartAround(this.currentChunk.chunkX, this.currentChunk.chunkY);

      this.updateUIPositions();
      this.registerEvents();

      this.renderFullMap();
      this.anomalySystem.renderStored(this.chunkSystem.loadedChunks);
      this.civilizationSystem.renderVisible(this.chunkSystem.loadedChunks);
      this.artifactSystem.sync();

      this.initScaleNavigation();

      if (this.onHint && !welcomeHintShown) {
        welcomeHintShown = true;
        this.onHint(
          'Your movement keys fly you (see the hint, bottom-right). Fly toward a glowing reticle and press F to resolve an anomaly, V to scan, G for first contact. ESC opens objectives and everything else.',
          'info',
          10000,
        );
      }

      // Relativity overlay: the universe visibly darkens as v approaches
      // the Lorentz factor computed in update().
      this.gamma = 1;
      this.relativityOverlay = this.add
        .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(900);

      // Cosmic-instability klaxon: a red vignette that pulses while the
      // universe's stability reservoir sits in the critical band. Alpha is
      // driven each frame in update() from the live universe state.
      this.crisisOverlay = this.add
        .rectangle(0, 0, this.scale.width, this.scale.height, 0xe0524a, 0)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(901)
        .setBlendMode(Phaser.BlendModes.SCREEN);

      // Cinematic post-processing (WebGL only): bloom makes every additive
      // glow in the game - engine trails, anomaly reticles, explosions,
      // beacons, the starfield - halo like film; vignette pulls the eye to
      // center. Respects the settings toggle live.
      this.applyPostFX();
      this.applyGraphicsQuality();
      this.unsubscribePostFX = onSettingsChange(() => this.applyPostFX());
      this.unsubscribeQuality = onSettingsChange(() => this.applyGraphicsQuality());

      // Space drone and the adaptive score, in the era's key (both fade in on
      // the first user gesture if audio is locked)
      const phase = this.universe.currentState?.cosmicPhase;
      startAmbient();
      startMusic(phase);

      // The Curator greets you, once per session, by cosmic era
      this.time.delayedCall(2500, () => {
        narrateOnce(`greet:${phase}`, CURATOR.greetings[phase] || CURATOR.greetings.fallback);
      });

      // THE main goal, stated once the world has opened - so a new player is
      // never left asking "what am I working toward?" (The Ascension).
      this.time.delayedCall(9500, () => narrateOnce('the-purpose', pick(CURATOR.purpose), 'awe'));
      // A one-time nudge if they still have no people to shepherd.
      this.time.delayedCall(48000, () => {
        if (!this.universe?.chosenCivId) narrateOnce('need-people', pick(CURATOR.needPeople), 'curious');
      });

      // Idle chatter: every ~2 minutes there's a decent chance the Curator
      // simply says something (shuffle-bag, no repeats until exhausted) -
      // the Solar 2 touch that makes the entity feel present, not scripted
      this.time.addEvent({
        delay: 115000,
        loop: true,
        callback: () => {
          if (Math.random() < 0.65) muse();
        },
      });
      // Its own questions, every four to six minutes - never mid-fight, mid
      // situation or mid surge (narrator.js waits and tries again).
      startPromptCadence(() => this.isCuratorBusy());

      // Phaser fires 'shutdown' as an EVENT - a method merely named
      // shutdown() is never auto-called, so without this line none of the
      // scene's cleanup ever ran.
      this.events.once('shutdown', this.shutdown, this);

      // Any focus loss (alt-tab, context menus, OS dialogs) can swallow
      // keyup events and leave keys latched down - clear them whenever
      // focus leaves the game
      this._onBlur = () => this.input?.keyboard?.resetKeys();
      this.game.events.on(Phaser.Core.Events.BLUR, this._onBlur);
      this.events.once('shutdown', () => this.game.events.off(Phaser.Core.Events.BLUR, this._onBlur));

      // Hand React a reference to the LIVE scene. Phaser boots async, so
      // getScene() right after `new Phaser.Game()` returns null - this
      // callback is the only reliable way for sceneRef to be real.
      this.onSceneReady?.(this);
    }

    initSystems() {
      this.anomalySystem = new AnomalySystem(this);
      // ScanSystem must exist before ChunkSystem loads chunks: renderObject
      // consults it to re-attach cataloged markers on chunk regeneration.
      this.scanSystem = new ScanSystem(this);
      this.scanSystem.seedScanned(this._scannedIds(this.universe));
      // The Hunt's Deep Sweep [E]. Reads scanSystem to know what's been found.
      this.signalSystem = new SignalSystem(this);
      // Leads on Wonders beyond sweep range (world/rumours.js).
      this.rumourSystem = new RumourSystem(this);
      // Legacy echoes: sites your past universes left in this one.
      this.echoSystem = new EchoSystem(this);
      this.chunkSystem = new ChunkSystem(this, this.anomalySystem);
      this.civilizationSystem = new CivilizationSystem(this);
      this.waypointSystem = new WaypointSystem(this);
      this.curatorMarks = new CuratorMarks(this);
      this.hazardSystem = new HazardSystem(this);
      this.gravitySlingSystem = new GravitySlingSystem(this);
      this.surgeSystem = new SurgeSystem(this);
      // The large beat: one real, timed, located event every 15-20 minutes, so
      // a session that never reaches Ascension still had things HAPPEN in it.
      // Constructed after the systems it stages (surge, cosmic events).
      this.situationDirector = new SituationDirector(this);
      // The only world objects that exist because a person chose them.
      this.artifactSystem = new ArtifactSystem(this);
      this.salvageSystem = new SalvageSystem(this);
      this.abilitySystem = new AbilitySystem(this);
      this.cosmicEventSystem = new CosmicEventSystem(this);
      // Not a cosmic event: it must survive scale changes (see its header).
      this.lifeCometSystem = new LifeCometSystem(this);
      this.minimapSystem = new MinimapSystem(this);
      this.fullMapSystem = new FullMapSystem(this);
      this.inputSystem = new InputSystem(this);
      this.hud = new HUD(this);

      // Combat pillar: the player's gun + the rift-spawn that defend
      // severity-4+ anomalies. The gun shoots whatever registers as a target.
      this.combatSystem = new CombatSystem(this);
      this.riftSpawnSystem = new RiftSpawnSystem(this);
      this.riftSpawnSystem.registerWith(this.combatSystem);

      // Civilization vessels: patrols, hostile raiders, and the fleets that
      // besiege a world at war. Kills are reported up to React, which lets the
      // server decide the diplomatic and war-score consequences - and so are
      // the bombardment runs the player fails to stop, which the server can
      // turn into an extinction.
      this.civFleetSystem = new CivFleetSystem(this);
      this.civFleetSystem.registerWith(this.combatSystem);
      this.civFleetSystem.onStrike = (civId, kills, context) =>
        this.onWarStrike?.(civId, kills, context);
      this.civFleetSystem.onBombard = (civId, runs, attackerCivId) =>
        this.onBombardment?.(civId, runs, attackerCivId);

      this.anomalySystem.syncStored();
      this.riftSpawnSystem.sync();
      // Server-side dedup history: field anomalies sealed in past sessions
      // must not re-render when their chunk regenerates
      (this.universe.sealedField || []).forEach((id) =>
        this.anomalySystem.resolvedAnomalies.add(id)
      );
      this.civilizationSystem.sync();
    }

    createPlayer() {
      const { hull, shipColor } = getLoadoutLocal();
      // A session resumes where the last one stopped flying (galactic scale),
      // not at the origin - the universe only moved as far as you did.
      const spawn = resumePosition(this.universe, this._travelRecord);
      this.player = new PlayerObject(this, spawn.x, spawn.y, TextureFactory.hullKey(hull));
      this._travelTeleport = true;
      this.player.applyLoadout(hull, shipColor);
      // Spawn grace: no anomaly forces or damage for the first few seconds,
      // so arriving in a hostile neighborhood never means instant pinball
      this.player.invulnerableUntil = this.time.now + 4000;

      this.playerState = {
        boosting: false,
        drifting: false,
        velocity: { x: 0, y: 0 },
        boostGlow: 0,
      };

      this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
      this.cameras.main.setZoom(1.5);
      
      this.cameraShakeIntensity = 0;
    }

    initLighting() {
      this.lights.enable().setAmbientColor(0x0a0a0a);
      this.playerLight = this.lights.addLight(0, 0, 250).setIntensity(2.5);
      
      this.boostLight = this.lights.addLight(0, 0, 180)
        .setIntensity(0)
        .setColor(0x4fb8d4);
    }

    registerEvents() {
      this.scale.on("resize", this.handleResize, this);

      // Listen for minigame completion
      this.events.on('minigame:complete', (data) => {
        this.handleMinigameComplete(data);
      });

      // Listen for minigame abort
      this.events.on('minigame:abort', (data) => {
        this.handleMinigameAbort(data);
      });

      // Scan completions flow out to React (toast + backend submission)
      this.events.on('scan:complete', ({ discovery }) => {
        this.onDiscovery?.(discovery);
      });

      // Provide in-game hints and onboarding feedback for interactions
      this.events.on('hint', ({ message, variant, duration }) => {
        this.onHint?.(message, variant, duration);
      });
    }

    update(time, delta) {
      // Paused (a blocking menu/panel is open): freeze everything.
      if (this.paused) return;

      // Poll the loadout store: Hangar saves (from any panel, any tab
      // state) apply on the next frame with no cross-boundary wiring
      const lo = getLoadoutLocal();
      if (this.player.hullId !== lo.hull || this.player.loadoutColor !== lo.shipColor) {
        this.player.applyLoadout(lo.hull, lo.shipColor);
      }

      // --- SPECIAL RELATIVITY (game-c = 1900 u/s) ---
      // beta/gamma from last frame's velocity, consumed everywhere this
      // frame: InputSystem divides thrust by gamma (relativistic mass -
      // acceleration falls toward zero as v->c, a natural soft light-speed
      // wall), the ship length-contracts, and the universe darkens.
      const C_GAME = 1900;
      const beta = Math.min(0.99, this.player.body.velocity.length() / C_GAME);
      this.gamma = 1 / Math.sqrt(1 - beta * beta);
      this.relativityOverlay.setAlpha(
        Phaser.Math.Linear(this.relativityOverlay.alpha,
          Phaser.Math.Clamp((this.gamma - 1) * 0.9, 0, 0.55),
          lerpFactorByDelta(0.08, delta))
      );

      // --- COSMIC INSTABILITY OVERLAY ---
      // Pulse a red vignette while stability is critical; fade out otherwise.
      const stability = this.universe?.currentState?.stabilityIndex ?? 1;
      const inCrisis = (this.universe?.status === "running") && stability < STABILITY_CRITICAL_THRESHOLD;
      const crisisTarget = inCrisis
        ? 0.12 + 0.10 * (0.5 + 0.5 * Math.sin(time / 260))
        : 0;
      this.crisisOverlay.setAlpha(
        Phaser.Math.Linear(this.crisisOverlay.alpha, crisisTarget, lerpFactorByDelta(0.06, delta))
      );

      this.inputSystem.handlePlayerMovement(this.player, delta);
      // Anomaly forces stack on top of the acceleration input just set
      this.hazardSystem.update(time);
      // Usable gravity from stars/galaxies: curves the path + slingshots
      this.gravitySlingSystem.update(time, delta);
      this.salvageSystem.update();
      this.applyBanking(delta);

      // Update player visuals and animations
      this.player.updateVisuals({
        boosting: this.player.isBoosting || false,
      });
      this.player.updateGraphics();

      this.updatePlayerThrusters(delta);
      this.updateBoostEffects(delta);

      this.playerLight.setPosition(this.player.x, this.player.y);
      this.boostLight.setPosition(this.player.x, this.player.y);

      // Cinematic lookahead: the camera drifts toward where you're GOING,
      // opening up screen space in the direction of travel (negative
      // followOffset shifts the view ahead of the ship). Slow lerp so it
      // reads as a cameraman anticipating, not a jitter.
      const cam = this.cameras.main;
      const v = this.player.body.velocity;
      cam.followOffset.x = Phaser.Math.Linear(
        cam.followOffset.x,
        Phaser.Math.Clamp(-v.x * 0.14, -110, 110),
        lerpFactorByDelta(0.035, delta)
      );
      cam.followOffset.y = Phaser.Math.Linear(
        cam.followOffset.y,
        Phaser.Math.Clamp(-v.y * 0.14, -110, 110),
        lerpFactorByDelta(0.035, delta)
      );

      this.hud.update(this.player);
      this.backgroundSystem.update();
      this.scanSystem.update(delta);
      this.signalSystem.update(time, delta);
      this.rumourSystem.update(time, delta);
      this.echoSystem.update(time, delta);

      // Velocity-reactive engine hum
      updateEngine(this.player.body.velocity.length() / 600, this.player.isBoosting || false);
      // The score follows the era, the hunt, combat and tearing space
      this._updateMusic(time);

      this.checkChunkChange(time);
      this._feedTravel(time);
      // The outer ring of chunks is built a little per frame (ChunkSystem.pump);
      // anything anchored in a chunk that just arrived is drawn now.
      if (this.chunkSystem.pump(1) > 0) {
        if (this.world.scale === "galactic") {
          this.anomalySystem.renderStored(this.chunkSystem.loadedChunks);
        }
        this.civilizationSystem.renderVisible(this.chunkSystem.loadedChunks);
      }
      // Stored tears change on the clock too: a surge's reserve tears reveal
      // and unsealed tears expire between server fetches (world/surgeModel.js).
      if (this.world.scale === "galactic" && time - (this._storedSyncAt ?? -Infinity) >= 1000) {
        this._storedSyncAt = time;
        if (this.anomalySystem.syncStored()) {
          this.anomalySystem.renderStored(this.chunkSystem.loadedChunks);
          this.riftSpawnSystem.sync();
        }
      }
      this.objectBaker.update(); // a couple of ms of baking, nearest first
      this._updateScalePrompt(delta);

      this.anomalySystem.handleInteraction(
        this.player,
        this.chunkSystem.loadedChunks
      );
      // Contact works at any scale (civs are placed per scale); hostile-civ
      // missiles and cosmic events remain galactic-scale gameplay for now.
      this.civilizationSystem.handleInteraction(this.player);
      if (this.world.scale === "galactic") {
        this.civilizationSystem.update(time, delta); // hostile-civ missiles
        this.cosmicEventSystem.update(time, delta);
        this.riftSpawnSystem.update(time, delta);    // siege AI + enemy bolts
      }
      // Civ fleets exist at every scale a civilization can be met at
      this.civFleetSystem.update(time, delta);
      this.combatSystem.update(time, delta);         // the gun cools at any scale
      // The Life Comet: spawns galactic, but rides with you to every scale
      this.lifeCometSystem.update(time, delta);
      // Cross-scale civ waypoint (Locator): re-derives its next hop every frame
      // from the live world, so it advances on its own as the player descends.
      this.waypointSystem.update();
      // Anomaly surges (the loop's tension spikes) - self-gates to the galactic
      // scale and manages its own calm/spike cadence.
      this.surgeSystem.update(time);
      this.situationDirector.update(time);

      this._pushUi(time);
      this.updateCameraShake();
    }

    /**
     * Feed the React UI (HUD, radar, full map). Every push is a re-render of
     * the whole game UI, and all three used to be pushed every frame - the
     * full map even while closed - which cost more frame time than most of the
     * game. Now: the HUD at ~30 Hz, the radar at half that on the same tick
     * (so React renders once for both), and the full map only while it's open.
     */
    _pushUi(time) {
      if (time - (this._uiPushedAt ?? -Infinity) < UI_PUSH_MS) return;
      this._uiPushedAt = time;
      this._uiTicks = (this._uiTicks ?? 0) + 1;

      this.onHUDUpdate?.(this.hud.getData());
      if (this._uiTicks % 2 === 0) {
        this.minimapSystem.update(
          this.player,
          this.currentChunk,
          this.chunkSystem.loadedChunks,
          this.anomalySystem,
          this.civilizationSystem.getMapMarkers(),
          // Works go on the map too - a beacon you raised an hour ago is only
          // permanent if you can still find it.
          [
            ...this.cosmicEventSystem.getMapMarkers(),
            ...this.lifeCometSystem.getMapMarkers(),
            ...this.artifactSystem.getMapMarkers(),
          ],
        );
      }
      // Opening the map pauses the game, so this is for the rare unpaused
      // case (a minigame); setFullMapOpen sends the data the moment it opens.
      if (this.fullMapOpen) this.renderFullMap();
    }

    /**
     * A situation, a surge, or a hit in the last 10 s: the Curator's questions
     * wait, and so do teaching moments (HUD.getData's curatorBusy).
     */
    isCuratorBusy() {
      return curatorBusy({
        situationActive: this.situationDirector?.active,
        surge: this.surgeSystem?.getSurge(),
        now: this.time.now,
        lastHitAt: this._lastHitAt,
      });
    }

    /** Called from React when the full map opens or closes. */
    setFullMapOpen(open) {
      this.fullMapOpen = !!open;
      if (this.fullMapOpen) this.renderFullMap();
    }

    checkChunkChange(time) {
      if (time - this.lastChunkCheck < this.CHUNK_CHECK_INTERVAL) return;
      this.lastChunkCheck = time;

      const nextChunk = getChunkCoords(this.player.x, this.player.y);
      if (
        nextChunk.chunkX !== this.currentChunk.chunkX ||
        nextChunk.chunkY !== this.currentChunk.chunkY
      ) {
        this.currentChunk = nextChunk;
        this.chunkSystem.loadNearbyChunks(nextChunk.chunkX, nextChunk.chunkY);
        this._chartAround(nextChunk.chunkX, nextChunk.chunkY);
        // Anomalies stay at the galactic scale; civilizations are
        // placed per-scale and render at whatever scale they inhabit.
        if (this.world.scale === "galactic") {
          this.anomalySystem.renderStored(this.chunkSystem.loadedChunks);
        }
        this.civilizationSystem.renderVisible(this.chunkSystem.loadedChunks);
      }
    }

    /**
     * Travel is the clock: add this frame's galactic flight to the mileage
     * counter (nothing at deeper scales, nothing across a teleport) and keep
     * the local record current. Reporting it is GameplayPage's job
     * (useTravelClock), from getTravel() via the HUD.
     */
    _feedTravel(time) {
      const before = this.odometer.total;
      this.odometer = feedOdometer(this.odometer, {
        x: this.player.x,
        y: this.player.y,
        galactic: this.world.scale === "galactic",
        teleport: this._travelTeleport,
      });
      this._travelTeleport = false;
      if (this.odometer.total !== before) this._travelChangedAt = time;
      this.travelStore.save({
        total: this.odometer.total,
        position: galacticPosition(this.world, this.descentStack, this.player),
        epoch: this._travelEpoch,
      });
    }

    /** The clock as the UI and the reporter see it (HUD `travel` field). */
    getTravel() {
      if (!this.odometer || !this.player) return null;
      const total = this.odometer.total;
      const accounted = this.universe?.travel?.accounted ?? 0;
      return {
        total,
        accounted,
        fraction: stepFraction(total, accounted),
        position: galacticPosition(this.world, this.descentStack, this.player),
        epoch: this._travelEpoch,
        moving: this.time.now - this._travelChangedAt < 1000,
      };
    }

    /**
     * Chart the chunk you're in and its neighbours (roughly what you've had in
     * view). Galactic scale only - a star system's chunks are a different
     * coordinate space and would scribble nonsense over the galactic map.
     */
    _chartAround(chunkX, chunkY) {
      if (!this.charted || this.world?.scale !== "galactic") return;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) this.charted.add(chunkX + dx, chunkY + dy);
      }
    }

    // ---- Cosmic Scales: drill-down navigation ----------------------------

    /**
     * Where an artifact would stand if raised now: the player's position plus
     * the cosmic scale and descent path they're at. Both halves matter - a
     * beacon planted inside a star system must not render out at the galactic
     * scale marking empty space.
     */
    getBuildSite() {
      if (!this.player) return null;
      return {
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
        scale: this.world?.scale ?? "galactic",
        path: [...(this.world?.path ?? [])],
      };
    }

    worldSeed() {
      return worldSeed(this.universe.seed ?? "seed", this.world.scale, this.world.path);
    }

    // Real pause (called from React when a blocking menu/panel opens): freeze
    // physics AND the update loop, so the ship, surges, hazards and timers all
    // stop while you're in a menu. Momentum is preserved across the pause.
    pauseGame() {
      if (this.paused) return;
      this.paused = true;
      this.physics.world.pause();
    }
    resumeGame() {
      if (!this.paused) return;
      this.paused = false;
      this.physics.world.resume();
    }

    // Locator bridge (called from React via sceneRef): guide the player to a
    // civilization across the cosmic scales, or stop guiding.
    setCivWaypoint(civId) { this.waypointSystem?.setTarget(civId); }
    clearCivWaypoint() { this.waypointSystem?.clear(); }
    getWaypointCivId() { return this.waypointSystem?.civId ?? null; }

    /**
     * Position every screen-anchored element for the current canvas size.
     *
     * This is one method rather than three because the bug it fixes came from
     * exactly that split: the breadcrumb and the [ENTER] descend prompt were
     * placed once in initScaleNavigation() from `this.scale.height`, and no
     * resize path ever moved them again. When the container hadn't finished
     * laying out at boot, `h - 96` put the prompt below the visible viewport -
     * so it was invisible until the player resized the window and the camera
     * grew enough to reveal it. Anything anchored to the screen belongs here.
     */
    layoutUI() {
      const w = this.scale.width;
      const h = this.scale.height;

      this.breadcrumbText?.setPosition(w / 2, 12);
      this.scalePrompt?.setPosition(w / 2, h - 96);
      this.inputSystem?.updateArrowPositions?.(w, h);
      this.relativityOverlay?.setSize(w, h);
      this.crisisOverlay?.setSize(w, h);
    }

    handleResize() {
      this.layoutUI();
    }

    updateUIPositions() {
      this.layoutUI();
    }

    updateFromUniverse(newUniverse) {
      this.universe = newUniverse;
      // Adopt a newer epoch from the server (another tab's respawn) - but not
      // mid-respawn, where the scene bumps its own once the ship is back.
      if (!this.respawning) {
        this._travelEpoch = Math.max(this._travelEpoch ?? 0, newUniverse?.travel?.epoch ?? 0);
      }
      (newUniverse.sealedField || []).forEach((id) =>
        this.anomalySystem.resolvedAnomalies.add(id)
      );
      this.anomalySystem.syncStored();
      if (this.world.scale === "galactic") {
        this.anomalySystem.renderStored(this.chunkSystem.loadedChunks);
      }
      this.scanSystem.seedScanned(this._scannedIds(newUniverse));
      this.civilizationSystem.sync();
      this.civilizationSystem.renderVisible(this.chunkSystem.loadedChunks);
      // New/escalated anomalies may have grown (or lost) their siege escort
      this.riftSpawnSystem.sync();
      // Wars start and end server-side: re-derive who is besieging whom
      this.civFleetSystem.sync();
      // Artifacts live on the universe document, so a refresh is when new ones
      // (or ones raised in another tab) become visible.
      this.artifactSystem.sync();
    }

    shutdown() {
      stopPromptCadence();
      // Stop all tweens
      this.tweens.killAll();
      
      // Clean up chunk system and anomalies
      if (this.chunkSystem) {
        this.chunkSystem.loadedChunks.forEach((chunk) => {
          this.chunkSystem.cleanupChunk(chunk);
        });
        this.chunkSystem.loadedChunks.clear();
      }
      this.objectBaker?.destroy(); // after the chunks released their images
      this.objectBaker = null;

      // Clean up stored anomalies
      if (this.anomalySystem?.stored) {
        this.anomalySystem.clearStoredVisuals();
        this.anomalySystem.stored.clear();
      }
      
      this.backgroundSystem?.destroy();
      this.surgeSystem?.destroy(); // drops a surge request still in flight
      this.scanSystem?.destroy();
      this.signalSystem?.destroy();
      this.rumourSystem?.destroy();
      this.echoSystem?.destroy();
      this.charted?.flush(); // don't lose the last few seconds of charting
      this.travelStore?.flush(); // ...or of mileage
      document.removeEventListener("visibilitychange", this._flushCharted);
      window.removeEventListener("pagehide", this._flushCharted);
      this.combatSystem?.destroy();
      this.riftSpawnSystem?.destroy();
      this.civFleetSystem?.destroy();
      this.inputSystem?.destroy();
      this.civilizationSystem?.destroy();
      this.cosmicEventSystem?.destroy();
      this.lifeCometSystem?.destroy();
      this.curatorMarks?.destroy();
      this.unsubscribePostFX?.();
      this.unsubscribeQuality?.();
      // Ability effects that alter global timescales must not outlive the scene
      this.worldTimeScale = 1;
      this.tweens.timeScale = 1;
      stopEngine();
      stopAmbient();
      stopMusic();

      // Remove lights
      if (this.playerLight) this.lights.removeLight(this.playerLight);
      if (this.boostLight) this.lights.removeLight(this.boostLight);
      
      // Off event listeners
      this.scale.off('resize', this.handleResize, this);
      this.events.off('minigame:complete');
      this.events.off('minigame:abort');
      this.events.off('scan:complete');
    }
  }

  // Concerns split out of this file (scenes/universe/*), mixed onto the
  // prototype so every method keeps `this` as the scene.
  Object.assign(UniverseScene.prototype, scaleNavigationMethods, shipLossMethods, minigameFlowMethods, shipFeelMethods, firstLightMethods, mapLayersMethods, graphicsMethods, devActionsMethods, musicMethods);
  return UniverseScene;
};
