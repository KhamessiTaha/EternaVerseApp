// src/components/game/graphics/wonderArt.js
//
// Procedural portraits of the twelve Wonders (world/wonders.js). Each one is
// drawn from what the real object actually looks like, because the shape is
// part of the payoff: a player who has read the Codex should recognise a
// magnetar's dipole loops or a ring galaxy's empty gap on sight.
//
// Canvas-only and deterministic per kind (seeded), painted with additive
// "lighter" compositing so overlapping light builds up like real emission.
// The sprites render with ADD blend, so nothing here draws dark: darkness is
// simply the absence of light (the black hole binary's shadows are holes).
import seedrandom from "seedrandom";

const rgba = (hex, a) => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;

function glow(ctx, x, y, r, hex, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hex, a));
  g.addColorStop(0.4, rgba(hex, a * 0.45));
  g.addColorStop(1, rgba(hex, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx, x, y, r, width, hex, a, from = 0, to = Math.PI * 2) {
  ctx.strokeStyle = rgba(hex, a);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.stroke();
}

/** A ring with a soft halo: several widths stacked, faint to sharp. */
function softRing(ctx, x, y, r, hex, peak = 0.7) {
  [[18, 0.06], [10, 0.12], [5, 0.3], [2, peak]].forEach(([w, a]) => ring(ctx, x, y, r, w, hex, a));
}

const dot = (ctx, x, y, r, hex, a) => {
  ctx.fillStyle = rgba(hex, a);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const PAINTERS = {
  // A foreground galaxy, and behind it a background galaxy smeared into a
  // complete ring, brightest in a few lensed knots.
  einsteinRing(ctx, c, rng) {
    glow(ctx, c, c, 38, 0xffd9a8, 0.85);
    glow(ctx, c, c, 14, 0xffffff, 0.8);
    softRing(ctx, c, c, 72, 0x9fc4ff, 0.75);
    for (const a of [0.35, 1.95, 3.4, 5.05]) {
      const r = 72 + (rng() - 0.5) * 3;
      glow(ctx, c + Math.cos(a) * r, c + Math.sin(a) * r, 11, 0xd6e6ff, 0.85);
    }
  },

  // Two clusters of galaxies flying apart; their gas (pink, X-ray) stalled
  // between them with a bow shock on the "bullet"; their MASS (blue, from
  // lensing) sailed on with the galaxies. The offset is the whole point.
  bulletCluster(ctx, c, rng) {
    glow(ctx, c - 66, c, 62, 0x5b8dd9, 0.34);
    glow(ctx, c + 68, c, 54, 0x5b8dd9, 0.34);
    glow(ctx, c - 20, c, 42, 0xe58bd6, 0.55);
    glow(ctx, c + 30, c + 2, 25, 0xff9ad6, 0.7);
    ring(ctx, c + 22, c + 2, 30, 3, 0xffc6ea, 0.6, -1.1, 1.1);
    for (const [gx, n] of [[c - 66, 16], [c + 68, 13]]) {
      for (let i = 0; i < n; i++) {
        const x = gx + (rng() - 0.5) * 70;
        const y = c + (rng() - 0.5) * 70;
        glow(ctx, x, y, 4 + rng() * 4, 0xffe2b0, 0.75);
      }
    }
  },

  // Gravitational-wave ripples spreading out, and at the centre two photon
  // rings around two shadows - left unpainted, because a black hole is a hole.
  bhBinary(ctx, c) {
    for (let r = 34, i = 0; r < 124; r += 15, i++) ring(ctx, c, c, r, 1.5, 0xffb46b, 0.2 - i * 0.025);
    for (const [x, y] of [[c - 17, c - 6], [c + 17, c + 6]]) {
      glow(ctx, x, y, 26, 0xffb46b, 0.55);
      ring(ctx, x, y, 7, 3, 0xfff0d0, 0.95);
      ring(ctx, x, y, 11, 2, 0xffb46b, 0.4);
    }
  },

  // A jet pointed straight at you: blinding core, starburst spikes.
  blazar(ctx, c) {
    glow(ctx, c, c, 64, 0xa7f0ff, 0.5);
    glow(ctx, c, c, 22, 0xffffff, 1);
    ctx.save();
    ctx.translate(c, c);
    for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      ctx.rotate(a);
      const g = ctx.createLinearGradient(0, -118, 0, 118);
      g.addColorStop(0, rgba(0xa7f0ff, 0));
      g.addColorStop(0.5, rgba(0xffffff, a === 0 || a === Math.PI / 2 ? 0.8 : 0.35));
      g.addColorStop(1, rgba(0xa7f0ff, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.2, 118, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(-a);
    }
    ctx.restore();
  },

  // A faint source and the sharp shells of a burst that already happened.
  frb(ctx, c) {
    glow(ctx, c, c, 12, 0xff7a9a, 0.95);
    glow(ctx, c, c, 4, 0xffffff, 1);
    [[24, 0.65], [46, 0.42], [72, 0.26], [102, 0.13]].forEach(([r, a]) => ring(ctx, c, c, r, 1.6, 0xff9ab0, a));
  },

  // A tiny white-hot core inside a dipole field: real field lines, r = L sin^2(theta).
  magnetar(ctx, c) {
    glow(ctx, c, c, 32, 0xb99cff, 0.6);
    glow(ctx, c, c, 11, 0xffffff, 1);
    for (const [L, a] of [[42, 0.7], [66, 0.5], [92, 0.32], [118, 0.18]]) {
      for (const side of [1, -1]) {
        ctx.strokeStyle = rgba(0xb99cff, a);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const th = 0.12 + (i / 60) * (Math.PI - 0.24);
          const r = L * Math.sin(th) ** 2;
          const x = c + side * r * Math.sin(th);
          const y = c - r * Math.cos(th);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  },

  // A lighthouse: two opposed beams. The sprite spins (ChunkSystem), so the
  // beams actually sweep.
  pulsar(ctx, c) {
    for (const dir of [-1, 1]) {
      const g = ctx.createLinearGradient(c, c, c, c + dir * 122);
      g.addColorStop(0, rgba(0xcff6ff, 0.75));
      g.addColorStop(1, rgba(0x7fe3ff, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(c - 3, c);
      ctx.lineTo(c - 15, c + dir * 122);
      ctx.lineTo(c + 15, c + dir * 122);
      ctx.lineTo(c + 3, c);
      ctx.closePath();
      ctx.fill();
    }
    glow(ctx, c, c, 28, 0x7fe3ff, 0.6);
    glow(ctx, c, c, 9, 0xffffff, 1);
  },

  // A long arc of old stars sharing one orbit, thickest where the progenitor's
  // remnant still holds together.
  stellarStream(ctx, c, rng) {
    const cx = c;
    const cy = c + 160;
    const R = 175;
    for (let i = 0; i < 170; i++) {
      const t = rng();
      const ang = -2.45 + t * 1.75;
      const spread = (rng() - 0.5) * (6 + 14 * (1 - Math.abs(t - 0.82)));
      const x = cx + Math.cos(ang) * (R + spread);
      const y = cy + Math.sin(ang) * (R + spread);
      dot(ctx, x, y, 0.7 + rng() * 1.6, rng() < 0.7 ? 0xffe2b0 : 0xfff4dc, 0.35 + rng() * 0.55);
    }
    for (let t = 0; t <= 1; t += 0.04) {
      const ang = -2.45 + t * 1.75;
      glow(ctx, cx + Math.cos(ang) * R, cy + Math.sin(ang) * R, 10, 0xffe2b0, 0.07);
    }
    const rem = -2.45 + 0.82 * 1.75;
    glow(ctx, cx + Math.cos(rem) * R, cy + Math.sin(rem) * R, 13, 0xfff0d0, 0.6);
  },

  // A huge, soft hydrogen cloud with filaments feeding it, a few young
  // galaxies glowing inside.
  lymanBlob(ctx, c, rng) {
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * 62;
      glow(ctx, c + Math.cos(a) * d, c + Math.sin(a) * d, 26 + rng() * 30, 0x6ff0c8, 0.07 + rng() * 0.07);
    }
    for (let k = 0; k < 3; k++) {
      const a = rng() * Math.PI * 2;
      for (let d = 60; d < 122; d += 6) {
        const w = (rng() - 0.5) * 10;
        glow(ctx, c + Math.cos(a) * d - Math.sin(a) * w, c + Math.sin(a) * d + Math.cos(a) * w, 9, 0x6ff0c8, 0.08);
      }
    }
    for (let i = 0; i < 4; i++) {
      glow(ctx, c + (rng() - 0.5) * 60, c + (rng() - 0.5) * 60, 5 + rng() * 3, 0xffffff, 0.8);
    }
  },

  // A small, perfectly ordinary spiral - and around it, nothing. The faint
  // circle is the edge of the emptiness it lives in.
  voidGalaxy(ctx, c, rng) {
    ring(ctx, c, c, 112, 1, 0x8fb4ff, 0.06);
    glow(ctx, c, c, 44, 0x8fb4ff, 0.25);
    for (const arm of [0, Math.PI]) {
      for (let t = 0; t < 1; t += 0.015) {
        const a = arm + t * 3.6;
        const r = 6 + t * 36;
        dot(ctx, c + Math.cos(a) * r + (rng() - 0.5) * 3, c + Math.sin(a) * r + (rng() - 0.5) * 3, 1 + rng(), 0xcfe0ff, 0.25 + (1 - t) * 0.4);
      }
    }
    glow(ctx, c, c, 11, 0xffe9c9, 0.95);
  },

  // A yellow heart, a clean empty gap, and a ring of blue star-forming knots.
  ringGalaxy(ctx, c, rng) {
    glow(ctx, c, c, 28, 0xffd9a0, 0.35);
    glow(ctx, c, c, 15, 0xffe9c9, 0.95);
    ring(ctx, c, c, 84, 9, 0x9ad0ff, 0.12);
    for (let i = 0; i < 52; i++) {
      const a = (i / 52) * Math.PI * 2 + rng() * 0.08;
      const r = 84 + (rng() - 0.5) * 9;
      glow(ctx, c + Math.cos(a) * r, c + Math.sin(a) * r, 4 + rng() * 5, 0x9ad0ff, 0.35 + rng() * 0.45);
    }
  },

  // Small and blindingly bright, green from doubly-ionised oxygen.
  greenPea(ctx, c) {
    glow(ctx, c, c, 54, 0x7dff8a, 0.25);
    glow(ctx, c, c, 26, 0x7dff8a, 0.65);
    glow(ctx, c, c, 10, 0xe2ffe2, 1);
  },
};

/** Paint a Wonder onto an empty `size` x `size` canvas context. */
export function paintWonder(ctx, size, kindId) {
  const painter = PAINTERS[kindId];
  if (!painter) return false;
  ctx.globalCompositeOperation = "lighter";
  painter(ctx, size / 2, seedrandom(`wonder-art#${kindId}`));
  ctx.globalCompositeOperation = "source-over";
  return true;
}

export const WONDER_ART_IDS = Object.keys(PAINTERS);

// Shared with graphics/echoArt.js, which paints in the same additive style.
export { rgba, glow, ring, softRing, dot };
