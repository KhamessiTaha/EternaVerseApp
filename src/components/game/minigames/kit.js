// src/components/game/minigames/kit.js
//
// The shared drawing kit for the anomaly minigames: the logical stage, the
// palette, text, glows, and the juice (floating words, sparks, rings).
// Pure Canvas2D with no DOM at module scope, so node can run every game.
// Spec: docs/superpowers/specs/2027-01-01-anomalies-design.md
import { PALETTE, FONTS } from "../ui/theme.js";

export const W = 1280;
export const H = 720;
export const TAU = Math.PI * 2;
export const SERIF = FONTS.serif;
export const COND = FONTS.cond;

// The Spectral lines palette plus the game stage's darks.
export const C = Object.freeze({
  ...PALETTE,
  void: "#05060b",
  raised: "#0c0d12",
  line: "#1d1c1f",
  line2: "#333230",
});

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// A uniform draw in [a, b) from an injected rand (seeded in tests).
export const makeRnd = (rand) => (a, b) => a + rand() * (b - a);

export function txt(ctx, s, x, y, o = {}) {
  const { font = COND, size = 15, color = C.star2, align = "center", weight = 400, italic = false, alpha = 1 } = o;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${italic ? "italic " : ""}${weight} ${Math.max(13, size)}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
  ctx.restore();
}

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function glow(ctx, x, y, r, hex, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hex, a));
  g.addColorStop(1, rgba(hex, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// Short-lived floating words (hit / miss / glitch), shared by every game.
export function makeFloaters() {
  const list = [];
  return {
    add(text, x, y, color, size = 20) { list.push({ text, x, y, color, size, t: 0 }); },
    update(dt) {
      for (const f of list) f.t += dt;
      while (list.length && list[0].t > 0.9) list.shift();
    },
    draw(ctx) {
      for (const f of list) {
        const k = f.t / 0.9;
        txt(ctx, f.text, f.x, f.y - k * 22, { size: f.size, color: f.color, weight: 500, alpha: 1 - k * k });
      }
    },
    count: () => list.length,
  };
}

// Small particles with drag: exhaust, quench frost, collapse, hit bursts.
export function makeSparks(rand = Math.random) {
  const list = [];
  return {
    add(x, y, color, n = 8, speed = 90, life = 0.7, vx0 = 0, vy0 = 0) {
      for (let i = 0; i < n; i++) {
        const a = rand() * TAU;
        const s = speed * (0.35 + rand() * 0.65);
        list.push({
          x, y, vx: vx0 + Math.cos(a) * s, vy: vy0 + Math.sin(a) * s, color, t: 0,
          life: life * (0.6 + rand() * 0.4), r: 1 + rand() * 1.6,
        });
      }
    },
    update(dt) {
      for (const p of list) {
        p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 2.2 * dt;
      }
      for (let i = list.length - 1; i >= 0; i--) if (list[i].t > list[i].life) list.splice(i, 1);
    },
    draw(ctx) {
      for (const p of list) {
        const k = 1 - p.t / p.life;
        ctx.fillStyle = rgba(p.color, 0.9 * k);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.5 + k * 0.5), 0, TAU);
        ctx.fill();
      }
    },
    list: () => list,
  };
}

// Expanding rings (hit ripples, quench frost, ring-closed pulse).
export function makeRings() {
  const list = [];
  return {
    add(x, y, color, r0 = 6, r1 = 60, life = 0.6, width = 2) { list.push({ x, y, color, r0, r1, life, width, t: 0 }); },
    update(dt) {
      for (const r of list) r.t += dt;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].t > list[i].life) list.splice(i, 1);
    },
    draw(ctx) {
      for (const r of list) {
        const k = r.t / r.life;
        const e = 1 - (1 - k) ** 3;
        ctx.strokeStyle = rgba(r.color, 0.8 * (1 - k));
        ctx.lineWidth = r.width * (1 - k * 0.5);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, TAU);
        ctx.stroke();
      }
    },
    count: () => list.length,
  };
}

// An offscreen canvas for games that pre-render (the lens). Lazy, so module
// load never touches the DOM.
export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
