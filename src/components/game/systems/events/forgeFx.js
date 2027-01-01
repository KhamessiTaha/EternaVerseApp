// src/components/game/systems/events/forgeFx.js
//
// The supernova's visuals beyond the blast itself (CosmicEventSystem):
//   makeShells   the dying star's onion layers, hydrogen outside to the iron
//                core, fading in as you come close (content/forge.js)
//   RemnantField what's left afterwards: an expanding shell of filaments in
//                the colours of oxygen, hydrogen and sulphur, with a spinning
//                neutron star at its heart. Lasts the session at this scale.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
import Phaser from "phaser";
import { SHELLS, REMNANT_MAX, REMNANT_LINES } from "../../content/forge.js";
import { FONTS, PALETTE } from "../../ui/theme.js";
import { narrate } from "../../narrator.js";
import { visitRemnant } from "../../lore/loreStore.js";

const STAR_R = 150;
const hexNum = (css) => parseInt(css.slice(1), 16);

/** The shells, as one container at (x, y), invisible until shown. */
export function makeShells(scene, x, y) {
  const gfx = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
  for (const s of SHELLS) {
    const c = hexNum(s.color);
    gfx.fillStyle(c, 0.09);
    gfx.fillCircle(0, 0, STAR_R * s.r);
    gfx.lineStyle(1.5, c, 0.7);
    gfx.strokeCircle(0, 0, STAR_R * s.r);
  }
  // Labels climb up and to the right, one per shell, in that shell's colour.
  const labels = SHELLS.map((s, i) => {
    const inner = SHELLS[i + 1]?.r ?? 0;
    const rr = STAR_R * (s.r + inner) / 2;
    return scene.add.text(Math.cos(-0.75) * rr, Math.sin(-0.75) * rr, s.symbol, {
      fontFamily: FONTS.cond, fontSize: "13px", color: s.color,
    }).setOrigin(0.5);
  });
  const box = scene.add.container(x, y, [gfx, ...labels]).setDepth(7).setAlpha(0);
  return { box, gfx, labels };
}

/** vis: 0-1 from shellsVisible(); panic: 0-1 countdown progress. */
export function updateShells(shells, vis, panic, time) {
  if (!shells) return;
  shells.box.setAlpha(vis);
  // The star swells as the core nears the limit, and shivers at the end.
  const shiver = panic > 0.85 ? Math.sin(time / 40) * 0.02 * (panic - 0.85) / 0.15 : 0;
  shells.box.setScale(1 + panic * 0.15 + shiver);
}

/** The core gives way: every shell falls inward. Calls done() when it has. */
export function collapseShells(scene, shells, ms, done) {
  if (!shells) { done(); return; }
  scene.tweens.add({
    targets: shells.box, scale: 0.05, alpha: 1, duration: ms, ease: "Cubic.easeIn",
    onComplete: () => { destroyShells(shells); done(); },
  });
}

export function destroyShells(shells) {
  if (!shells) return;
  shells.box.destroy(true);
}

const R_FINAL = 520;
const GROW_MS = 180000;
const FILAMENT_COLORS = [PALETTE.oiii, PALETTE.halpha, "#ff8a6a", PALETTE.hbeta];

export class RemnantField {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
  }

  add(x, y) {
    if (this.list.length >= REMNANT_MAX) this._remove(this.list[0]);
    const scene = this.scene;
    const low = !!scene.graphicsQualityLow;

    const shell = scene.add.graphics({ x, y }).setDepth(5).setBlendMode(Phaser.BlendModes.ADD);
    shell.fillStyle(hexNum(PALETTE.halpha), 0.05);
    shell.fillCircle(0, 0, R_FINAL);
    const count = low ? 22 : 46;
    for (let i = 0; i < count; i++) {
      // Filaments: ragged strands near the shell's edge, pointing outward.
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      const r0 = R_FINAL * (0.78 + Math.random() * 0.18);
      const len = 30 + Math.random() * 70;
      shell.lineStyle(2, hexNum(FILAMENT_COLORS[i % FILAMENT_COLORS.length]), 0.75);
      shell.beginPath();
      shell.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      const steps = 4;
      for (let k = 1; k <= steps; k++) {
        const rr = r0 + (len * k) / steps;
        const aa = a + (Math.random() - 0.5) * 0.05;
        shell.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
      }
      shell.strokePath();
    }
    shell.setScale(0.25).setAlpha(0.9);
    scene.tweens.add({ targets: shell, scale: 1, alpha: 0.45, duration: GROW_MS, ease: "Cubic.easeOut" });

    // The neutron star and its sweeping beams: a pulsar.
    const star = scene.add.circle(x, y, 4, 0xffffff, 1).setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    const beam = scene.add.graphics({ x, y }).setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    beam.lineStyle(1.5, hexNum(PALETTE.hbeta), 0.6);
    beam.lineBetween(-70, 0, 70, 0);
    scene.tweens.add({ targets: beam, angle: 360, duration: 1400, repeat: -1 });
    scene.tweens.add({ targets: star, alpha: 0.4, duration: 350, yoyo: true, repeat: -1 });

    this.list.push({ x, y, shell, star, beam, visited: false });
  }

  /** Fly into one for the first time: a line from the Curator, and it's kept. */
  update(player) {
    if (!player) return;
    for (const r of this.list) {
      if (r.visited) continue;
      const radius = R_FINAL * r.shell.scaleX;
      if (Phaser.Math.Distance.Between(player.x, player.y, r.x, r.y) < radius * 0.85) {
        r.visited = true;
        visitRemnant();
        narrate(REMNANT_LINES[Math.floor(Math.random() * REMNANT_LINES.length)], "awe");
      }
    }
  }

  _remove(r) {
    this.scene.tweens.killTweensOf([r.shell, r.star, r.beam]);
    r.shell.destroy();
    r.star.destroy();
    r.beam.destroy();
    this.list = this.list.filter((x) => x !== r);
  }

  clear() {
    for (const r of [...this.list]) this._remove(r);
  }
}
