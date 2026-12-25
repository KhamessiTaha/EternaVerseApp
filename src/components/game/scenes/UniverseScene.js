import Phaser from "phaser";
import seedrandom from "seedrandom";
import { getChunkCoords, lerpFactorByDelta } from "../utils";
import { STABILITY_CRITICAL_THRESHOLD } from "../constants";
import { worldSeed, childScale, canDescend, DESCEND_CATEGORY, SCALE_LABEL, generateSystem } from "../world/worldScales.js";
import { dropSalvage } from "../world/salvageDrop.js";
import { getSettings, onSettingsChange } from "../settings.js";
import { startAmbient, stopAmbient, updateEngine, stopEngine, playSfx } from "../audio.js";
import { ChunkSystem } from "../systems/ChunkSystem";
import { TextureFactory } from "../graphics/TextureFactory.js";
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
import { GravitySlingSystem } from "../systems/GravitySlingSystem";
import { SurgeSystem } from "../systems/SurgeSystem";
import { SituationDirector } from "../systems/SituationDirector";
import { ArtifactSystem } from "../systems/ArtifactSystem";
import { HazardSystem } from "../systems/HazardSystem";
import { SalvageSystem } from "../systems/SalvageSystem";
import { AbilitySystem } from "../systems/AbilitySystem";
import { CosmicEventSystem } from "../systems/CosmicEventSystem";
import { SignalSystem } from "../systems/SignalSystem";
import { createChartedStore } from "../world/chartedStore.js";
import { WONDER_COUNT, isWonderClass } from "../world/wonders.js";
import { RumourSystem } from "../systems/RumourSystem.js";
import { EchoSystem } from "../systems/EchoSystem.js";

// The full map's reach in chunks from the player (was 5 before The Hunt: too
// small to show a sweep's wedge or much of where you'd been).
const MAP_VIEW_RADIUS = 9;
import { getLoadoutLocal, setLoadoutLocal } from "../loadoutStore.js";
import { HULL_CATALOG } from "../content/hullCatalog.js";
import { narrate, narrateOnce, pick, muse, CURATOR } from "../narrator.js";
import { markBeat } from "../firstSession.js";
import { isTutorialDone, markTutorialDone } from "../tutorialGate.js";
import { dlog } from "../../../devLog.js";

// Module-level, not per-scene: survives remounts (leaving and re-entering a
// universe within the same tab) so the full orientation toast only ever
// shows once per browser session, same lifetime as narrator.js's `said` set.
let welcomeHintShown = false;

export const UniverseSceneFactory = (props) => {
  const { onHUDUpdate, onMinimapUpdate, onFullMapUpdate, onDiscovery, onCivContact, onSceneReady, onEventReward, onVesselLost, onWaypointArrive, onHint, onWarStrike, onBombardment, onHarvest } = props;

  return class UniverseScene extends Phaser.Scene {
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
      this.onVesselLost = onVesselLost;
      this.onWaypointArrive = onWaypointArrive;
      this.onHint = onHint;
      this.onWarStrike = onWarStrike;
      this.onBombardment = onBombardment;
      // Matter harvested from a cosmic source (materials.js). The server owns
      // the era gate, so this only reports WHERE the harvest happened.
      this.onHarvest = onHarvest;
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
      this._flushCharted = () => { if (document.visibilityState === "hidden") this.charted?.flush(); };
      document.addEventListener("visibilitychange", this._flushCharted);
      window.addEventListener("pagehide", this._flushCharted);

      this.backgroundSystem = new BackgroundSystem(this);
      this.backgroundSystem.create(getSettings().graphicsQuality);

      this.initSystems();
      this.createPlayer();
      this.initLighting();
      this.applyGraphicsQuality();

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
      this.anomalySystem.renderBackendAnomalies(this.chunkSystem.loadedChunks);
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

      // Space drone (fades in on the first user gesture if audio is locked)
      startAmbient();

      // The Curator greets you, once per session, by cosmic era
      const phase = this.universe.currentState?.cosmicPhase;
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

      this.anomalySystem.syncBackendAnomalies();
      this.riftSpawnSystem.sync();
      // Server-side dedup history: minor anomalies resolved in past sessions
      // must not re-render when their chunk regenerates
      (this.universe.resolvedMinorAnomalies || []).forEach((id) =>
        this.anomalySystem.resolvedAnomalies.add(id)
      );
      this.civilizationSystem.sync();
    }

    createPlayer() {
      const { hull, shipColor } = getLoadoutLocal();
      this.player = new PlayerObject(this, 0, 0, TextureFactory.hullKey(hull));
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

    handleMinigameComplete(data) {
      const { anomaly, result } = data;

      dlog(`✅ Minigame completed: ${result.status}`);
      dlog(`   Score: ${result.score}`);
      dlog(`   Accuracy: ${result.accuracy}%`);
      dlog(`   Anomaly object:`, anomaly);
      dlog(`   Impact: ${JSON.stringify(result.impact)}`);

      // Validate anomaly object has required fields
      if (!anomaly || typeof anomaly !== 'object') {
        console.error('❌ Invalid anomaly object - not an object:', anomaly);
        return;
      }

      if (!anomaly.id) {
        console.error('❌ Invalid anomaly object - missing id field:', anomaly);
        return;
      }

      // First Light cannot be failed: a botched first attempt is forgiven so
      // the authored opening always resolves and feels good.
      if (!result.impact.anomalyResolved && anomaly.id === this.firstLightId) {
        result.impact.anomalyResolved = true;
        narrate(pick(CURATOR.firstLight.forgive));
      }

      // Mastery pays in salvage too. Dropped into the world at the anomaly
      // rather than granted as a number, so a clean containment leaves
      // something you have to fly through to collect - the reward is also a
      // reason to stay where the action was.
      const motes = result.impact?.salvageMotes || 0;
      if (motes > 0 && Number.isFinite(anomaly.x) && Number.isFinite(anomaly.y)) {
        dropSalvage(this, anomaly.x, anomaly.y, motes);
      }

      // Only notify if the minigame was won (anomalyResolved = true)
      if (result.impact.anomalyResolved) {
        dlog(`✓ Game result was successful, calling anomaly resolution handler`);
        if (anomaly.id === this.firstLightId) this._completeFirstLight();
        else narrateOnce('first-resolve', pick(CURATOR.firstResolve));
        markBeat('seal'); // any mended tear teaches the verb

        // Trigger destruction animation and visual effects
        this.playAnomalyDestructionEffect(anomaly);
        
        if (this.onAnomalyResolved) {
          const anomalyToResolve = {
            id: anomaly.id,
            type: anomaly.type,
            location: anomaly.location,
            severity: anomaly.severity,
            gameResult: result
          };
          dlog(`✓ Passing anomaly to resolution handler:`, anomalyToResolve);
          this.onAnomalyResolved(anomalyToResolve);
        }
      } else {
        dlog(`⚠️ Game result was not successful (${result.status}) - no backend resolution attempted`);
      }
    }

    playAnomalyDestructionEffect(anomaly) {
      try {
        // Backend anomalies are wrapped ({...data, visual}) in a Map keyed
        // by id; procedural anomalies live directly inside their chunk's
        // anomalies[] array and ARE the visual object.
        const visual = anomaly.isBackend
          ? this.anomalySystem.backendAnomalies.get(anomaly.id)?.visual
          : this.anomalySystem.findProceduralAnomaly(anomaly.id, this.chunkSystem.loadedChunks);

        if (!visual) {
          console.warn('⚠️ Could not find visual anomaly for destruction effect:', anomaly.id);
          return;
        }

        // Use location coordinates (guaranteed to exist)
        const x = anomaly.location?.x || visual.x;
        const y = anomaly.location?.y || visual.y;

        if (typeof x !== 'number' || typeof y !== 'number') {
          console.warn('⚠️ Invalid anomaly coordinates:', { x, y });
          return;
        }

        dlog(`🎆 Playing anomaly destruction effect at (${x.toFixed(0)}, ${y.toFixed(0)})`);

        playSfx('explosion');
        // Cinematic containment-collapse burst (shake, shockwaves, spokes,
        // sparks, flare) - visual.color was captured at creation time, more
        // reliable than re-deriving it from anomaly.type here.
        this.anomalySystem.playResolutionEffect(x, y, visual.color, anomaly.severity ?? visual.severity);

        // Destroy the visual anomaly
        this.anomalySystem.destroyAnomalyVisual(visual);

        if (anomaly.isBackend) {
          this.anomalySystem.backendAnomalies.delete(anomaly.id);
        } else {
          visual.resolved = true;
        }
        this.anomalySystem.resolvedAnomalies.add(anomaly.id);

        // Update stats
        this.setStats?.((prev) => ({
          ...prev,
          resolved: (prev.resolved || 0) + 1,
        }));

        dlog(`✓ Anomaly destruction complete: ${anomaly.id}`);

      } catch (err) {
        console.error('❌ Error playing anomaly destruction effect:', err);
      }
    }

    handleMinigameAbort(data) {
      const { anomaly } = data;
      dlog(`⚠️ Minigame aborted for ${anomaly.type}`);
    }

    /**
     * Hull reached zero (HazardSystem). Staged detonation - white-hot core
     * flash, dual shockwave rings, spinning debris shards, light flare -
     * then emergency recovery at the origin with an invulnerability window.
     */
    /**
     * Full ship-death cinematic: a beat of compression (implosion pulse +
     * camera punch-in) before the hull ruptures into a layered eruption
     * (core flash, three staggered plasma rings, shattered hull-plate
     * debris, a hot spark burst, a secondary ember shower that lingers,
     * and a drifting wreckage core) - then a warp-in recovery. Uses the
     * shared 'evtex:spark' texture (tintable dot) throughout; the ship
     * sprite is never used as a particle, which is what made the old
     * version read as tiny ships flying apart instead of an explosion.
     */
    handleShipDestroyed() {
      if (this.respawning) return;
      this.respawning = true;

      // The fail state: death is no longer free. The server applies a stability
      // hit + time-skip (the universe drifts while you recover). Fired once,
      // here, guarded by `respawning`.
      this.onVesselLost?.();

      const x = this.player.x;
      const y = this.player.y;
      const baseZoom = this.cameras.main.zoom;

      this.player.body.moves = false;
      this.player.setVelocity(0, 0);

      // --- Stage 0: compression beat. The ship itself animates through
      // this (power-surge flicker, then collapses to nothing) instead of
      // freezing solid, and the eruption is triggered from THAT tween's
      // completion rather than an independent timer - one continuous
      // handoff instead of two animations racing to the same deadline.
      const implosion = this.add.graphics({ x, y }).setDepth(1998);
      implosion.lineStyle(2, 0xffffff, 0.85);
      implosion.strokeCircle(0, 0, 60);
      this.tweens.add({
        targets: implosion,
        scaleX: 0.08, scaleY: 0.08,
        alpha: { from: 0.85, to: 0.2 },
        duration: 190,
        ease: 'Cubic.easeIn',
        onComplete: () => implosion.destroy(),
      });
      this.tweens.add({
        targets: this.cameras.main,
        zoom: baseZoom * 0.97,
        duration: 190,
        ease: 'Cubic.easeIn',
      });

      this.tweens.add({
        targets: this.player,
        alpha: { from: 1, to: 0.2 },
        duration: 26,
        yoyo: true,
        repeat: 2,
        onComplete: () => {
          this.tweens.add({
            targets: this.player,
            alpha: 0,
            duration: 55,
            ease: 'Cubic.easeIn',
            onComplete: () => this.detonateShip(x, y, baseZoom),
          });
        },
      });
    }

    detonateShip(x, y, baseZoom) {
      playSfx('explosion');
      if (getSettings().cameraShake) {
        this.cameras.main.shake(550, 0.026);
      }
      this.cameras.main.flash(120, 255, 255, 255);
      this.time.delayedCall(80, () => this.cameras.main.flash(260, 255, 140, 70));

      // Punch the zoom back out past baseline, then settle - sells weight
      this.tweens.add({
        targets: this.cameras.main,
        zoom: baseZoom * 1.05,
        duration: 160,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.tweens.add({ targets: this.cameras.main, zoom: baseZoom, duration: 380, ease: 'Sine.easeInOut' });
        },
      });

      this.player.setVisible(false);

      // White-hot core flash
      const core = this.add.circle(x, y, 10, 0xffffff, 1)
        .setDepth(1999).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: core, scale: 9, alpha: 0,
        duration: 300, ease: 'Cubic.easeOut',
        onComplete: () => core.destroy(),
      });

      // Triple shockwave: white-hot -> amber -> deep red, staggered so the
      // burst reads as expanding rather than one flat pulse
      [{ color: 0xffffff, scale: 5, dur: 380, delay: 0, width: 3 },
       { color: 0xf5cf7a, scale: 8, dur: 560, delay: 90, width: 2.5 },
       { color: 0xe0524a, scale: 12, dur: 820, delay: 200, width: 2 }].forEach((cfg) => {
        const ring = this.add.graphics({ x, y }).setDepth(1998);
        ring.lineStyle(cfg.width, cfg.color, 0.9);
        ring.strokeCircle(0, 0, 20);
        this.tweens.add({
          targets: ring, scaleX: cfg.scale, scaleY: cfg.scale, alpha: 0,
          duration: cfg.dur, delay: cfg.delay, ease: 'Cubic.easeOut',
          onComplete: () => ring.destroy(),
        });
      });

      // Shattered hull-plate debris - irregular polygons, not rectangles,
      // tumbling outward with rotational overshoot for weight
      const shardColors = [0xf5cf7a, 0xe0824a, 0x9497ad, 0xffffff, 0x8b7bd8];
      for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 100 + Math.random() * 220;
        const s = 3 + Math.random() * 4;
        const shard = this.add.graphics({ x, y }).setDepth(1998);
        shard.fillStyle(shardColors[i % shardColors.length], 1);
        shard.fillPoints([
          { x: -s, y: -s * 0.5 }, { x: s * 0.6, y: -s }, { x: s, y: s * 0.4 }, { x: -s * 0.3, y: s },
        ], true);
        shard.rotation = Math.random() * Math.PI;
        this.tweens.add({
          targets: shard,
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          rotation: shard.rotation + (Math.random() - 0.5) * 14,
          alpha: 0,
          scale: 0.25,
          duration: 700 + Math.random() * 450,
          ease: 'Cubic.easeOut',
          onComplete: () => shard.destroy(),
        });
      }

      // Hot spark burst - tight, fast, additive
      const sparks = this.add.particles(x, y, "evtex:spark", {
        speed: { min: 200, max: 460 },
        scale: { start: 0.55, end: 0 },
        lifespan: { min: 300, max: 750 },
        quantity: 34,
        angle: { min: 0, max: 360 },
        blendMode: "ADD",
        tint: [0xffe2b0, 0xe0824a, 0xffffff],
      });
      this.time.delayedCall(850, () => sparks.destroy());

      // Secondary ember shower - slower, drifts with gravity, lingers
      // longer than the initial burst for a smoldering-wreckage feel
      this.time.delayedCall(180, () => {
        const embers = this.add.particles(x, y, "evtex:spark", {
          speed: { min: 30, max: 110 },
          scale: { start: 0.3, end: 0 },
          lifespan: { min: 900, max: 1600 },
          quantity: 16,
          angle: { min: 0, max: 360 },
          gravityY: 40,
          blendMode: "ADD",
          tint: [0xe0824a, 0xffe2b0],
        });
        this.time.delayedCall(1700, () => embers.destroy());
      });

      // Light flare that decays with the fireball
      const flare = this.lights.addLight(x, y, 560, 0xffaa55, 4);
      const flareProxy = { i: 4 };
      this.tweens.add({
        targets: flareProxy, i: 0, duration: 800, ease: 'Cubic.easeOut',
        onUpdate: () => flare.setIntensity(flareProxy.i),
        onComplete: () => this.lights.removeLight(flare),
      });

      // Drifting wreckage ember - a small dim glow that lingers and slowly
      // fades, so the moment reads as "something was destroyed here" rather
      // than an instant clean reset
      const wreckDrift = { x: 0, y: 0 };
      const wreck = this.add.circle(x, y, 4, 0xe0824a, 0.9).setDepth(1997).setBlendMode(Phaser.BlendModes.ADD);
      const wreckLight = this.lights.addLight(x, y, 90, 0xe0824a, 1.2);
      this.tweens.add({
        targets: wreckDrift,
        x: (Math.random() - 0.5) * 140,
        y: (Math.random() - 0.5) * 140,
        duration: 1600,
        ease: 'Sine.easeOut',
        onUpdate: () => {
          wreck.setPosition(x + wreckDrift.x, y + wreckDrift.y);
          wreckLight.setPosition(x + wreckDrift.x, y + wreckDrift.y);
        },
      });
      this.tweens.add({
        targets: [wreck], alpha: 0, duration: 1600, delay: 200, ease: 'Cubic.easeIn',
        onComplete: () => { wreck.destroy(); this.lights.removeLight(wreckLight); },
      });

      // Notice, then recovery
      const notice = this.add.text(x, y - 70,
        'VESSEL DESTROYED\nEMERGENCY RECOVERY INITIATED', {
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '14px',
          color: '#e0524a',
          align: 'center',
        }).setOrigin(0.5).setAlpha(0).setDepth(2000);
      this.tweens.add({ targets: notice, alpha: 1, y: y - 84, duration: 350, delay: 300 });

      narrate(pick(CURATOR.deaths));

      this.time.delayedCall(2000, () => {
        notice.destroy();
        this.player.setPosition(0, 0);
        this.player.heal(100);
        this.player.setVisible(true);
        this.player.body.moves = true;
        this.player.invulnerableUntil = this.time.now + 4000;
        this.respawning = false;

        // Recovery ring imploding onto the ship + arrival flash + blink
        const arrival = this.add.graphics({ x: 0, y: 0 }).setDepth(1998);
        arrival.lineStyle(2, 0x4fd1a5, 0.9);
        arrival.strokeCircle(0, 0, 90);
        this.tweens.add({
          targets: arrival, scaleX: 0.1, scaleY: 0.1, alpha: 0,
          duration: 450, ease: 'Cubic.easeIn',
          onComplete: () => arrival.destroy(),
        });
        const arrivalFlash = this.add.circle(0, 0, 4, 0x4fd1a5, 1).setDepth(1999).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({
          targets: arrivalFlash, scale: 12, alpha: 0, duration: 350, ease: 'Cubic.easeOut',
          onComplete: () => arrivalFlash.destroy(),
        });
        this.tweens.add({
          targets: this.player,
          alpha: { from: 0.35, to: 1 },
          duration: 250,
          yoyo: true,
          repeat: 7,
          onComplete: () => this.player.setAlpha(1),
        });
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

      // Send HUD data to React
      if (this.onHUDUpdate) {
        this.onHUDUpdate(this.hud.getData());
      }

      this.checkChunkChange(time);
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
      // Cross-scale civ waypoint (Locator): re-derives its next hop every frame
      // from the live world, so it advances on its own as the player descends.
      this.waypointSystem.update();
      // Anomaly surges (the loop's tension spikes) - self-gates to the galactic
      // scale and manages its own calm/spike cadence.
      this.surgeSystem.update(time);
      this.situationDirector.update(time);

      // Update minimap (now sends data to React)
      this.minimapSystem.update(
        this.player,
        this.currentChunk,
        this.chunkSystem.loadedChunks,
        this.anomalySystem.backendAnomalies,
        this.civilizationSystem.getMapMarkers(),
        // Works go on the map too - a beacon you raised an hour ago is only
        // permanent if you can still find it.
        [...this.cosmicEventSystem.getMapMarkers(), ...this.artifactSystem.getMapMarkers()],
      );
      
      // Update full map (send data to React)
      this.renderFullMap();
      
      this.updateCameraShake();
    }

    applyBanking(delta) {
      // Bank based on how much the ship is drifting sideways relative to its
      // OWN facing, not raw world-space X velocity - using world-space vx
      // meant flying diagonally (which naturally has a nonzero world vx even
      // with zero rotation input) produced a phantom tilt unrelated to
      // actual turning or strafing.
      const { x: vx, y: vy } = this.player.body.velocity;
      const forwardAngle = this.player.rotation - Math.PI / 2;
      const rightAngle = forwardAngle + Math.PI / 2;
      const lateralVelocity = vx * Math.cos(rightAngle) + vy * Math.sin(rightAngle);

      const velocityBank = Phaser.Math.Clamp(lateralVelocity / 500, -0.25, 0.25);
      const rotationBank = this.inputSystem.rotationVelocity * 2;
      const totalBank = velocityBank + rotationBank;

      this.player.rotation += totalBank * lerpFactorByDelta(0.015, delta);
    }

    updatePlayerThrusters(delta) {
      const speed = this.player.body.velocity.length();
      const isBoosting = this.player.isBoosting;

      // Kept in sync with PlayerObject's constructor scale (0.105) - see
      // its comment for why 256px hull canvases land here.
      const baseScale = 0.105;
      const speedScale = speed > 50 ? 0.115 : baseScale;
      const boostScale = isBoosting ? 0.13 : speedScale;

      const s = Phaser.Math.Linear(this.player.scaleX, boostScale, lerpFactorByDelta(0.15, delta));

      // Length contraction for EVERY hull: scaleY = s / gamma, the real
      // Lorentz factor (computed once per frame in update()). Subtle at
      // cruise (~2% at 600 u/s), dramatic on a boosted Tachyon (~40%).
      this.player.setScale(s, s / (this.gamma || 1));

      if (isBoosting) {
        this.cameraShakeIntensity = Phaser.Math.Linear(
          this.cameraShakeIntensity,
          0.0008,
          lerpFactorByDelta(0.2, delta)
        );
      } else {
        this.cameraShakeIntensity = Phaser.Math.Linear(
          this.cameraShakeIntensity,
          0,
          lerpFactorByDelta(0.1, delta)
        );
      }
    }

    updateBoostEffects(delta) {
      const isBoosting = this.player.isBoosting;
      const targetGlow = isBoosting ? 1.5 : 0;

      this.playerState.boostGlow = Phaser.Math.Linear(
        this.playerState.boostGlow,
        targetGlow,
        lerpFactorByDelta(0.2, delta)
      );

      this.boostLight.setIntensity(this.playerState.boostGlow);

      const mainLightIntensity = isBoosting ? 3.0 : 2.5;
      this.playerLight.setIntensity(
        Phaser.Math.Linear(
          this.playerLight.intensity,
          mainLightIntensity,
          lerpFactorByDelta(0.1, delta)
        )
      );
    }

    updateCameraShake() {
      if (this.cameraShakeIntensity > 0.0001 && getSettings().cameraShake) {
        this.cameras.main.shake(16, this.cameraShakeIntensity);
      }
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
        // Backend anomalies stay at the galactic scale; civilizations are
        // placed per-scale and render at whatever scale they inhabit.
        if (this.world.scale === "galactic") {
          this.anomalySystem.renderBackendAnomalies(this.chunkSystem.loadedChunks);
        }
        this.civilizationSystem.renderVisible(this.chunkSystem.loadedChunks);
      }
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

    // First Light (scripted opening): on a brand-new universe, plant a
    // guaranteed gentle anomaly right by spawn and cue the Curator to walk the
    // player through mending it. Runs once per universe (localStorage-gated).
    _firstLightKey() {
      return `eterna:firstlight:${this.universe?._id ?? this.universe?.id ?? "u"}`;
    }
    _armFirstLight() {
      const u = this.universe;
      if (!u) return;
      // The guided opening is a once-per-ACCOUNT tutorial, not a per-universe
      // one - a returning warden's fresh universes skip it (Replay in the menu).
      if (isTutorialDone()) return;
      const fresh = (u.discoveries?.length ?? 0) === 0 && !u.chosenCivId
        && (u.metrics?.playerInterventions ?? 0) === 0;
      let done = false;
      try { done = localStorage.getItem(this._firstLightKey()) === "done"; } catch { /* ignore */ }
      if (!fresh || done) return;

      this.firstLightId = "0:0:9990";
      this.chunkSystem.forcedAnomaly = {
        chunkX: 0, chunkY: 0, x: 380, y: 300, id: this.firstLightId, severity: 1,
      };
      // Speak after the era greeting (2.5s) has had its moment.
      this.time.delayedCall(4200, () => narrateOnce("first-light-intro", CURATOR.firstLight.intro));
    }

    _completeFirstLight() {
      this.firstLightId = null;
      if (this.chunkSystem) this.chunkSystem.forcedAnomaly = null;
      try { localStorage.setItem(this._firstLightKey(), "done"); } catch { /* ignore */ }
      markTutorialDone(); // the account has now seen the guided opening
      markBeat('seal'); // Genesis Directive: the tear by spawn is mended
      this.time.delayedCall(1200, () => narrate(pick(CURATOR.firstLight.resolve)));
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

    initScaleNavigation() {
      const w = this.scale.width;
      const h = this.scale.height;
      // Breadcrumb (top-center) + descend/ascend prompt (lower-center)
      this.breadcrumbText = this.add.text(w / 2, 12, "", {
        fontFamily: '"IBM Plex Mono", monospace', fontSize: "12px", color: "#9497ad",
      }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(950);
      this.scalePrompt = this.add.text(w / 2, h - 96, "", {
        fontFamily: '"IBM Plex Mono", monospace', fontSize: "13px", color: "#dfa73f",
        backgroundColor: "rgba(12,15,28,0.7)", padding: { x: 10, y: 5 },
      }).setOrigin(0.5).setScrollFactor(0).setDepth(950).setVisible(false);
      this._updateBreadcrumb();
      this._promptTimer = 0;

      // ENTER descends into the nearest structure; BACKSPACE ascends.
      this.descendKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
      this.ascendKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.BACKSPACE);
      this.descendKey.on("down", () => {
        if (this.inputSystem?.isMinigameActive) return;
        const target = this.nearestDescendable();
        if (target) this.descend(target);
      });
      this.ascendKey.on("down", () => {
        if (this.inputSystem?.isMinigameActive) return;
        this.ascend();
      });

      // create() calls layoutUI() BEFORE this method runs, so these two texts
      // would otherwise never be laid out at all. Lay out now, and again on
      // the next tick: with Scale.RESIZE the container's final size often
      // isn't known until after the first frame, and a prompt positioned from
      // a stale height ends up off-screen.
      this.layoutUI();
      this.time.delayedCall(0, () => this.layoutUI());
    }

    // Nearest descendable structure (galaxy at galactic, star at stellar) the
    // player is close enough to enter, or null.
    nearestDescendable() {
      if (!canDescend(this.world.scale)) return null;
      const cat = DESCEND_CATEGORY[this.world.scale];
      let best = null;
      let bestD = 300; // world units - must be near the structure
      for (const chunk of this.chunkSystem.loadedChunks.values()) {
        for (const entry of chunk.objects) {
          const d = entry.descriptor;
          if (d.category !== cat) continue;
          const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, d.x, d.y);
          if (dist < bestD) { bestD = dist; best = d; }
        }
      }
      return best;
    }

    descend(descriptor) {
      if (!descriptor || !canDescend(this.world.scale)) return;
      this.descentStack.push({
        scale: this.world.scale, path: [...this.world.path], labels: [...this.world.labels],
        playerX: this.player.x, playerY: this.player.y,
      });
      this.world = {
        scale: childScale(this.world.scale),
        path: [...this.world.path, descriptor.id],
        labels: [...this.world.labels, descriptor.name],
      };
      // At the planetary scale the system's star sits at the origin, so drop
      // the player out beyond it rather than on top of it.
      const spawn = this.world.scale === "planetary" ? { x: 0, y: -1150 } : { x: 0, y: 0 };
      this._enterScale(spawn.x, spawn.y);
      narrate(`Descending into ${descriptor.name}. A whole ${SCALE_LABEL[this.world.scale].toLowerCase()} realm, folded inside a single point of light.`);
    }

    ascend() {
      const prev = this.descentStack.pop();
      if (!prev) return;
      const leaving = this.world.labels[this.world.labels.length - 1];
      this.world = { scale: prev.scale, path: prev.path, labels: prev.labels };
      this._enterScale(prev.playerX, prev.playerY);
      narrate(`Rising back out of ${leaving} to the ${SCALE_LABEL[this.world.scale].toLowerCase()} scale.`);
    }

    // Rebuild the world at the current scale and drop the player at (x,y).
    _enterScale(x, y) {
      // Galactic-only entities must not linger at deeper scales.
      this.anomalySystem.clearBackendVisuals();
      this.civilizationSystem.clearVisuals();
      this.cosmicEventSystem.clear();
      this.riftSpawnSystem.clear();
      this.civFleetSystem.clear();
      this.combatSystem.clear();
      // Artifacts belong to the scale they were planted at - clear and re-sync
      // so a beacon raised in a star system stays in that star system.
      this.artifactSystem.clear();
      // Sweeps listen across intergalactic space; a wedge mustn't follow you in.
      this.signalSystem?.clear();
      this.rumourSystem?.clear();
      this.echoSystem?.clear();
      this.chunkSystem.reset();

      // A planetary system is small and bounded, so load a wider area (cheap -
      // few objects) to keep its planets on screen; other scales stay tight.
      this.chunkSystem.activeChunkRadius = this.world.scale === "planetary" ? 6 : 2;

      this.player.setPosition(x, y);
      this.player.body?.setVelocity?.(0, 0);
      if (this.playerState) this.playerState.velocity = { x: 0, y: 0 };

      this.currentChunk = getChunkCoords(x, y);
      this.chunkSystem.loadNearbyChunks(this.currentChunk.chunkX, this.currentChunk.chunkY);
      this._chartAround(this.currentChunk.chunkX, this.currentChunk.chunkY);
      this._drawSystemOrbits();

      // Anomalies stay galactic; civs render at every scale (they're placed by
      // Kardashev type - Cosmic Scales Phase 2).
      if (this.world.scale === "galactic") {
        this.anomalySystem.renderBackendAnomalies(this.chunkSystem.loadedChunks);
      }
      this.civilizationSystem.renderVisible(this.chunkSystem.loadedChunks);
      this.artifactSystem.sync();
      this.renderFullMap();
      this._updateBreadcrumb();
      this.cameras.main.flash(220, 12, 15, 28);
    }

    // Faint concentric orbit rings around a system's star, so the layout is
    // instantly readable and the player can follow a ring to each planet.
    _drawSystemOrbits() {
      (this._orbitRings || []).forEach((r) => r.destroy());
      this._orbitRings = [];
      if (this.world.scale !== "planetary") return;
      const system = generateSystem(this.worldSeed(), this.world.labels[this.world.labels.length - 1]);
      for (const o of system) {
        if (o.category !== "planet") continue;
        const radius = Math.hypot(o.x, o.y);
        const ring = this.add.circle(0, 0, radius, 0x000000, 0)
          .setStrokeStyle(1, 0x5a6a9a, 0.28)
          .setDepth(-4);
        this._orbitRings.push(ring);
      }
    }

    _updateBreadcrumb() {
      if (!this.breadcrumbText) return;
      const scaleLabel = (SCALE_LABEL[this.world.scale] || "").toUpperCase();
      this.breadcrumbText.setText(
        this.world.labels.length ? `${this.world.labels.join("  ▸  ")}   ·   ${scaleLabel}` : scaleLabel
      );
    }

    _updateScalePrompt(delta) {
      this._promptTimer -= delta;
      if (this._promptTimer > 0) return;
      this._promptTimer = 160;
      if (!this.scalePrompt) return;
      const target = this.nearestDescendable();
      if (target) {
        this.scalePrompt.setText(`[ ENTER ]  descend into ${target.name}`).setVisible(true);
      } else if (this.descentStack.length) {
        this.scalePrompt.setText("[ BACKSPACE ]  ascend").setVisible(true);
      } else {
        this.scalePrompt.setVisible(false);
      }
    }

    // Keep renderFullMap but it now just sends data
    renderFullMap() {
      this.fullMapSystem.render(
        this.player,
        this.currentChunk,
        this.chunkSystem.loadedChunks,
        this.anomalySystem.backendAnomalies,
        this.anomalySystem.resolvedAnomalies,
        this.civilizationSystem.getMapMarkers(),
        // Works go on the map too - a beacon you raised an hour ago is only
        // permanent if you can still find it.
        [...this.cosmicEventSystem.getMapMarkers(), ...this.artifactSystem.getMapMarkers()],
        this._huntMapData(),
      );
    }

    /**
     * The Hunt's layer of the full map: charted space, Wonders found, and the
     * last sweep. This runs every frame (renderFullMap does), so the two
     * expensive parts are cached on what actually changes them.
     */
    _huntMapData() {
      const galactic = this.world?.scale === "galactic";
      const { chunkX, chunkY } = this.currentChunk;

      const chartKey = `${chunkX}:${chunkY}:${this.charted?.size ?? 0}`;
      if (this._chartCacheKey !== chartKey) {
        this._chartCacheKey = chartKey;
        this._chartCache = galactic && this.charted ? this.charted.inRadius(chunkX, chunkY, MAP_VIEW_RADIUS) : [];
      }

      const discoveries = this.universe?.discoveries || [];
      if (this._wonderCacheLen !== discoveries.length) {
        this._wonderCacheLen = discoveries.length;
        this._wonderCache = discoveries
          .filter((d) => d.category === "wonder" || isWonderClass(d.objectClass))
          .map((d) => ({ x: d.location?.x ?? 0, y: d.location?.y ?? 0, kind: d.objectClass, name: d.name }));
        this._wonderKinds = new Set(this._wonderCache.map((w) => w.kind)).size;
      }

      return {
        viewRadius: MAP_VIEW_RADIUS,
        galactic,
        charted: this._chartCache,
        chartedCount: this.charted?.size ?? 0,
        wonders: galactic ? this._wonderCache : [],
        wonderKinds: this._wonderKinds ?? 0,
        wonderTotal: WONDER_COUNT,
        signal: this.signalSystem?.getMapSignal() ?? null,
        leads: [...(this.rumourSystem?.getMapData() ?? []), ...(this.echoSystem?.getMapData() ?? [])],
      };
    }

    /**
     * Everything already found in this universe: its discoveries, plus legacy
     * echoes the server marked found (their discovery record can be evicted
     * from the capped list; the echo's foundAt can't).
     */
    _scannedIds(universe) {
      return [
        ...(universe?.discoveries || []).map((d) => d.id),
        ...(universe?.echoes || []).filter((e) => e?.foundAt).map((e) => e.id),
      ];
    }

    /** A new rumour (source: wonder | anomaly | daily). Called from React. */
    grantRumour(source) {
      return this.rumourSystem?.grant(source) ?? false;
    }

    /** The lead log, for the Codex. */
    listRumours() {
      return this.rumourSystem?.list() ?? [];
    }


    /**
     * (Re)apply camera post-processing from settings. WebGL only - postFX
     * is undefined under Canvas, and everything must fail soft.
     */
    applyPostFX() {
      const cam = this.cameras.main;
      if (!cam.postFX) return;
      try {
        cam.postFX.clear();
        if (getSettings().postFx) {
          // color, offsetX, offsetY, blurStrength, strength, steps
          cam.postFX.addBloom(0xffffff, 1, 1, 0.9, 1.15, 6);
          // x, y, radius, strength
          cam.postFX.addVignette(0.5, 0.5, 0.92, 0.32);
        }
      } catch (err) {
        console.warn("PostFX unavailable:", err.message);
      }
    }

    applyGraphicsQuality() {
      const quality = getSettings().graphicsQuality || 'high';
      this.graphicsQuality = quality;
      this.graphicsQualityLow = quality === 'low';
      this.graphicsQualityMedium = quality === 'medium';
      this.graphicsQualityHigh = quality === 'high';

      if (this.graphicsQualityLow) {
        if (this.lights.active) {
          this.lights.disable();
        }
      } else {
        if (!this.lights.active) {
          this.lights.enable().setAmbientColor(0x0a0a0a);
        }
      }

      if (this.playerLight) {
        const intensity = this.graphicsQualityHigh ? 2.5 : 1.6;
        this.playerLight.setIntensity(intensity);
      }
      if (this.boostLight) {
        const baseBoost = this.graphicsQualityHigh ? 1 : 0.7;
        this.boostLight.setIntensity(baseBoost);
      }

      this.backgroundSystem?.configureQuality(quality);
    }

    /**
     * Session-local dev-console actions (DevPanel). Lives ON the scene so
     * the React side needs exactly one call with no per-action logic -
     * returns true/false so failures surface in the panel instead of
     * vanishing into an optional-chain.
     */
    devAction(action) {
      if (!this.player) return false;

      // Dev-only: launch any anomaly minigame directly at a chosen severity,
      // for feel/difficulty testing without hunting a matching anomaly. The
      // fake anomaly has no id, so handleMinigameComplete no-ops (no server
      // resolve, no reward) - purely a mechanic playground.
      if (action.startsWith('launch-minigame:')) {
        const [, sceneKey, sevStr] = action.split(':');
        const severity = Phaser.Math.Clamp(Number(sevStr) || 3, 1, 5);
        this.events.emit('minigame:start', { anomaly: { severity } });
        this.scene.launch(sceneKey, { anomaly: { severity, category: 'dev' } });
        return true;
      }

      // Force a scheduled SITUATION now. The real cadence is 7 minutes to the
      // first and 15-20 between, which is not a testing loop.
      if (action.startsWith('force-situation:')) {
        const kind = action.slice('force-situation:'.length);
        return this.situationDirector?.forceSituation?.(kind) ?? false;
      }

      // Force a cosmic event now. The kilonova especially is otherwise close
      // to untestable: it needs metallicity >= 0.3 AND wins a 12% roll on a
      // 70-130s timer, so a fresh universe can never show you one.
      if (action.startsWith('force-event:')) {
        const kind = action.slice('force-event:'.length);
        this.cosmicEventSystem?.clear();
        return !!this.cosmicEventSystem?.forceEvent?.(kind);
      }

      switch (action) {
        case 'damage-hull': {
          const remaining = this.player.takeDamage(50);
          if (remaining <= 0) this.handleShipDestroyed();
          return true;
        }
        case 'destroy-ship':
          this.player.takeDamage(1000);
          this.handleShipDestroyed();
          return true;
        case 'repair-hull':
          this.player.heal(100);
          return true;
        case 'cycle-hull': {
          // Session-only: writes the local store this scene polls each
          // frame - never the server, so real unlocks stay authoritative
          const { hull, shipColor } = getLoadoutLocal();
          const idx = HULL_CATALOG.findIndex((h) => h.id === hull);
          setLoadoutLocal(HULL_CATALOG[(idx + 1) % HULL_CATALOG.length].id, shipColor);
          return true;
        }
        default:
          return false;
      }
    }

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
      this.anomalySystem.syncBackendAnomalies();
      this.anomalySystem.renderBackendAnomalies(this.chunkSystem.loadedChunks);
      (newUniverse.resolvedMinorAnomalies || []).forEach((id) =>
        this.anomalySystem.resolvedAnomalies.add(id)
      );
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
      // Stop all tweens
      this.tweens.killAll();
      
      // Clean up chunk system and anomalies
      if (this.chunkSystem) {
        this.chunkSystem.loadedChunks.forEach((chunk) => {
          this.chunkSystem.cleanupChunk(chunk);
        });
        this.chunkSystem.loadedChunks.clear();
      }
      
      // Clean up backend anomalies
      if (this.anomalySystem && this.anomalySystem.backendAnomalies) {
        this.anomalySystem.backendAnomalies.forEach((anomaly) => {
          if (anomaly.visual) {
            this.anomalySystem.destroyAnomalyVisual(anomaly.visual);
          }
        });
        this.anomalySystem.backendAnomalies.clear();
      }
      
      this.backgroundSystem?.destroy();
      this.scanSystem?.destroy();
      this.signalSystem?.destroy();
      this.rumourSystem?.destroy();
      this.echoSystem?.destroy();
      this.charted?.flush(); // don't lose the last few seconds of charting
      document.removeEventListener("visibilitychange", this._flushCharted);
      window.removeEventListener("pagehide", this._flushCharted);
      this.combatSystem?.destroy();
      this.riftSpawnSystem?.destroy();
      this.civFleetSystem?.destroy();
      this.inputSystem?.destroy();
      this.civilizationSystem?.destroy();
      this.cosmicEventSystem?.destroy();
      this.unsubscribePostFX?.();
      this.unsubscribeQuality?.();
      // Ability effects that alter global timescales must not outlive the scene
      this.worldTimeScale = 1;
      this.tweens.timeScale = 1;
      stopEngine();
      stopAmbient();

      // Remove lights
      if (this.playerLight) this.lights.removeLight(this.playerLight);
      if (this.boostLight) this.lights.removeLight(this.boostLight);
      
      // Off event listeners
      this.scale.off('resize', this.handleResize, this);
      this.events.off('minigame:complete');
      this.events.off('minigame:abort');
      this.events.off('scan:complete');
    }
  };
};