// src/components/game/scenes/universe/scaleNavigation.js
//
// UniverseScene, split by concern: Cosmic Scales: descending into a galaxy or star and climbing back out -
// the scale prompt, the breadcrumb, and re-entering a scale's world.
//
// Methods, not functions: UniverseScene mixes these onto its prototype, so
// `this` is the scene exactly as it was when they lived in the class body.
import Phaser from "phaser";
import { getChunkCoords } from "../../utils";
import { childScale, canDescend, DESCEND_CATEGORY, SCALE_LABEL, generateSystem } from "../../world/worldScales.js";
import { narrate } from "../../narrator.js";


import { FONTS, PALETTE } from '../../ui/theme.js';
export const scaleNavigationMethods = {
  initScaleNavigation() {
    const w = this.scale.width;
    const h = this.scale.height;
    // Breadcrumb (top-center) + descend/ascend prompt (lower-center)
    this.breadcrumbText = this.add.text(w / 2, 12, "", {
      fontFamily: FONTS.cond, fontSize: "13px", color: PALETTE.star2,
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(950);
    this.scalePrompt = this.add.text(w / 2, h - 96, "", {
      fontFamily: FONTS.cond, fontSize: "13px", color: PALETTE.sodium,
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
  },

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
  },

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
  },

  ascend() {
    const prev = this.descentStack.pop();
    if (!prev) return;
    const leaving = this.world.labels[this.world.labels.length - 1];
    this.world = { scale: prev.scale, path: prev.path, labels: prev.labels };
    this._enterScale(prev.playerX, prev.playerY);
    narrate(`Rising back out of ${leaving} to the ${SCALE_LABEL[this.world.scale].toLowerCase()} scale.`);
  },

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
    this._travelTeleport = true; // a scale change is not flight (travel clock)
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
    // A towed life comet follows you to the new scale (carrying it down is the
    // point); a free or thrown one is left behind. After the player is placed.
    this.lifeCometSystem?.onScaleChanged();
    this.renderFullMap();
    this._updateBreadcrumb();
    this.cameras.main.flash(220, 12, 15, 28);
  },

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
  },

  _updateBreadcrumb() {
    if (!this.breadcrumbText) return;
    const scaleLabel = (SCALE_LABEL[this.world.scale] || "");
    this.breadcrumbText.setText(
      this.world.labels.length ? `${this.world.labels.join("  ▸  ")},  ${scaleLabel.toLowerCase()}` : scaleLabel
    );
  },

  _updateScalePrompt(delta) {
    this._promptTimer -= delta;
    if (this._promptTimer > 0) return;
    this._promptTimer = 160;
    if (!this.scalePrompt) return;
    const target = this.nearestDescendable();
    if (target) {
      this.scalePrompt.setText(`Enter to descend into ${target.name}`).setVisible(true);
    } else if (this.descentStack.length) {
      this.scalePrompt.setText("Backspace to rise").setVisible(true);
    } else {
      this.scalePrompt.setVisible(false);
    }
  },
};
