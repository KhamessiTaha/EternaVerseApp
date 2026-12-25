// src/components/game/graphics/echoArt.js
//
// Portraits of the three legacy echoes (world/echoes.js). Wonders are drawn
// from real astronomy; echoes are drawn from the player's OWN past, so they
// deliberately don't look like anything in the sky. Each one should read as
// "this is not from here" from across a screen:
//
//   ascendant - a voice: concentric broadcast arcs around a small, bright star
//   remnant   - a made thing: a broken geometric frame, ghost-blue
//   elegy     - an ending: a cooling ember inside the faint shell it threw off
//
// Same rules as wonderArt.js: additive "lighter" painting, nothing dark,
// deterministic per kind.
import seedrandom from "seedrandom";
import { glow, ring, softRing, dot } from "./wonderArt.js";

const PAINTERS = {
  ascendant(ctx, c, rng) {
    glow(ctx, c, c, 70, 0xc9a6ff, 0.28);
    // Three bands of broadcast arcs, each a different direction, like a
    // signal sent to everyone at once.
    for (let band = 0; band < 3; band++) {
      const a0 = band * ((Math.PI * 2) / 3) + rng() * 0.4;
      for (let i = 0; i < 4; i++) {
        const r = 34 + i * 18;
        ring(ctx, c, c, r, 2.5 - i * 0.4, 0xd9c2ff, 0.7 - i * 0.14, a0 - 0.55, a0 + 0.55);
      }
    }
    glow(ctx, c, c, 26, 0xe9dcff, 0.85);
    glow(ctx, c, c, 9, 0xffffff, 1);
  },

  remnant(ctx, c, rng) {
    glow(ctx, c, c, 64, 0x8fd6ff, 0.22);
    // A hexagonal frame with pieces missing - something built, not grown.
    const r = 70;
    for (let i = 0; i < 6; i++) {
      if (rng() < 0.22) continue;
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      const b = ((i + 1) * Math.PI) / 3 + Math.PI / 6;
      const cut = 0.12 + rng() * 0.2;
      const ax = c + Math.cos(a) * r, ay = c + Math.sin(a) * r;
      const bx = c + Math.cos(b) * r, by = c + Math.sin(b) * r;
      ctx.lineCap = "round";
      for (const [w, alpha] of [[8, 0.08], [4, 0.25], [1.6, 0.85]]) {
        ctx.strokeStyle = `rgba(173,226,255,${alpha})`;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (bx - ax) * (1 - cut), ay + (by - ay) * (1 - cut));
        ctx.stroke();
      }
    }
    // An inner triangle, and a core it was all built around.
    for (const [w, alpha] of [[6, 0.1], [1.4, 0.6]]) {
      ctx.strokeStyle = `rgba(143,214,255,${alpha})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
        const x = c + Math.cos(a) * 34;
        const y = c + Math.sin(a) * 34;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    glow(ctx, c, c, 18, 0xd6f0ff, 0.9);
  },

  elegy(ctx, c, rng) {
    // The shell it threw off, long since faded.
    softRing(ctx, c, c, 92, 0xff9db8, 0.35);
    glow(ctx, c, c, 100, 0xff9db8, 0.12);
    // Sparse, dying points scattered in the shell.
    for (let i = 0; i < 18; i++) {
      const a = rng() * Math.PI * 2;
      const d = 30 + rng() * 60;
      dot(ctx, c + Math.cos(a) * d, c + Math.sin(a) * d, 0.8 + rng() * 1.2, 0xffc9d8, 0.35 + rng() * 0.4);
    }
    // The ember: dim red outside, a little warmth left in the middle.
    glow(ctx, c, c, 40, 0xff6b7a, 0.45);
    glow(ctx, c, c, 14, 0xffd0b8, 0.75);
  },
};

/** Paint an echo onto an empty `size` x `size` canvas context. */
export function paintEcho(ctx, size, kindId) {
  const painter = PAINTERS[kindId];
  if (!painter) return false;
  ctx.globalCompositeOperation = "lighter";
  painter(ctx, size / 2, seedrandom(`echo-art#${kindId}`));
  ctx.globalCompositeOperation = "source-over";
  return true;
}

export const ECHO_ART_IDS = Object.keys(PAINTERS);
