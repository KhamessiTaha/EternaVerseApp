// src/components/game/curator/eyeRender.js
//
// Drawing the Curator's Eye and its beam on a 2D canvas, ported from the
// approved prototype (lines 470-682) with every number kept. Globals became
// arguments: the prototype's `cur` is `state` (eyeMotion.js), its universe age
// is `age`, and its clock is `state.t`.
//
// Glows are pre-rendered radial sprites stamped with drawImage (never
// shadowBlur, never a fresh gradient per glow per frame); the cache is keyed
// by a coarse radius and colour and holds at most 64 sprites.
import { MOODS } from "./moods.js";
import { pupilLook } from "./eyeMotion.js";
import { formatDistance } from "../situations/situationModel.js";

const PAL = { star: "#EEE8DA", star2: "#ABA597", star3: "#736E64", hbeta: "#8AAEFF", halpha: "#F2645E",
  oiii: "#72DBBB", sodium: "#F5BA4E", curator: "#C9B7FF", space: "#05060B" };
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a, 0, 1).toFixed(3)})`;
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const WHITE = [255, 252, 246];
const SEG_COL = [PAL.oiii, PAL.hbeta, PAL.sodium, PAL.curator].map(hexRGB);
const BLUSH = hexRGB("#F29BB8");
const HALPHA = hexRGB(PAL.halpha), STAR3 = hexRGB(PAL.star3);

// The stars inside the pupil: fixed (seeded), so every Eye is the same Eye.
const PUPIL_STARS = (() => {
  let a = 0x2f6b1d3;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: 9 }, () => [r() * TAU, 0.15 + r() * 0.7, 0.5 + r() * 0.5]);
})();

// ---------------------------------------------------------------- glow sprites
const MAX_SPRITES = 64;
const sprites = new Map();
let makeCanvas = (size) => {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(size, size);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c;
};

/** Tests (and odd hosts) can supply their own canvas maker: (size) => canvas. */
export function setSpriteFactory(fn) { makeCanvas = fn; sprites.clear(); }
export const glowCacheSize = () => sprites.size;

/** A soft radial glow of colour rgb, for drawing at radius ~r. */
export function glowSprite(rgb, r) {
  const rq = Math.max(0, r) >> 2;
  const q = rgb.map((v) => clamp(v | 0, 0, 255) >> 4);
  const key = `${rq}:${q.join(",")}`;
  let s = sprites.get(key);
  if (s) return s;
  const size = (rq + 1) * 8;
  s = makeCanvas(size);
  if (s.width !== size) { s.width = size; s.height = size; }
  const g = s.getContext("2d");
  const c = q.map((v) => (v << 4) | 8), h = size / 2;
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, rgba(c, 1)); grad.addColorStop(0.3, rgba(c, 0.32)); grad.addColorStop(1, rgba(c, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  if (sprites.size >= MAX_SPRITES) sprites.delete(sprites.keys().next().value);
  sprites.set(key, s);
  return s;
}

// The prototype's helpers. glow() is always called under "lighter".
function glow(ctx, x, y, r, c, a) {
  if (a <= 0.003 || r <= 0) return;
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.drawImage(glowSprite(c, r), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
function spike(ctx, x, y, len, ang, c, a, w = 1.1) {
  if (a <= 0.003 || len <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  const g = ctx.createLinearGradient(-len, 0, len, 0);
  g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.5, rgba(c, a)); g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g; ctx.fillRect(-len, -w / 2, len * 2, w); ctx.restore();
}
function dot(ctx, x, y, r, c, a) {
  glow(ctx, x, y, r * 5, c, a * 0.45);
  ctx.fillStyle = rgba(c, a); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

// ---------------------------------------------------------------- the Eye
/** Draw the Eye (everything but the beam) centred on anchor. */
export function drawEye(ctx, state, { anchor, age = 0.5, zoom = 1.36, reduced = false }) {
  const cur = state, T = state.t;
  const v = cur.v, P = cur.presence, F = cur.form, c = cur.tint, fx = MOODS[cur.m]?.fx ?? [];
  const A = 0.45 + 0.55 * P;
  const R = 36;
  const bounce = reduced ? 0 : Math.abs(Math.sin(T * 9)) * -3.2 * v.bounce;
  const shake = reduced ? 0 : cur.jolt * 5 + v.tremble * 1.4;
  const ox = cur.gx * 3 + (Math.random() - 0.5) * shake, oy = cur.gy * 2 + cur.nod * 2.5 + bounce + (Math.random() - 0.5) * shake;
  const sx = 1 - cur.stretch * 0.5, sy = 1 + cur.stretch;
  const sc = (0.84 + 0.16 * P) * zoom;
  ctx.save();
  ctx.translate(anchor.x + ox, anchor.y + oy);
  ctx.rotate(Math.sin(T * 28) * cur.jolt * 0.06);
  ctx.scale(sc * sx, sc * sy);

  ctx.globalCompositeOperation = "lighter";
  glow(ctx, 0, 0, 96, c, v.glow * A);
  if (fx.includes("blush")) { glow(ctx, -22, R * 0.62, 26, BLUSH, 0.22 * A); glow(ctx, 22, R * 0.62, 26, BLUSH, 0.22 * A); }

  // The universe's clock: the halo dims and reddens as the universe ages.
  // (Lit and unlit ticks each share one colour: two paths, not 48 strokes.)
  const N = 48, life = 1 - age, lit = Math.round(N * life), HR = R + 10;
  for (const on of [true, false]) {
    ctx.beginPath();
    for (let i = on ? 0 : lit; i < (on ? lit : N); i++) {
      const a0 = -Math.PI / 2 + i * TAU / N + T * 0.012;
      ctx.moveTo(Math.cos(a0) * HR, Math.sin(a0) * HR);
      ctx.arc(0, 0, HR, a0, a0 + TAU / N * 0.55);
    }
    ctx.strokeStyle = on ? rgba(mixC(c, HALPHA, age * 0.7), (0.26 + 0.26 * F) * A) : rgba(STAR3, 0.1 * A);
    ctx.lineWidth = on ? 1.6 : 1.1;
    ctx.stroke();
  }

  // The lens.
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = PAL.space; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip();
  // The white of the eye: a faint light of its own, so the lids cut a shape.
  ctx.globalCompositeOperation = "lighter";
  {
    const g = ctx.createRadialGradient(0, -4, 4, 0, 0, R);
    g.addColorStop(0, rgba(c, 0.16 * A)); g.addColorStop(1, rgba(c, 0.06 * A));
    ctx.fillStyle = g; ctx.fillRect(-R, -R, R * 2, R * 2);
  }

  const L = pupilLook(cur);
  const ix = L.x * 6.5, iy = L.y * 5.5;
  const ir = 22.5 * (1 + cur.talk * 0.05);
  const pr = 8.2 * v.pupil;
  ctx.globalCompositeOperation = "lighter";
  {
    const g = ctx.createRadialGradient(ix, iy, pr, ix, iy, ir);
    g.addColorStop(0, rgba(c, 0.3 * A)); g.addColorStop(1, rgba(c, 0.05 * A));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, TAU); ctx.fill();
  }
  // The iris is a spectrum: 72 lines, a quarter for each stage your people
  // climb. A stage they reach lights its quarter in its own colour.
  for (let i = 0; i < 72; i++) {
    const seg = (i / 18) | 0, a = -Math.PI / 2 + i * TAU / 72 + cur.spinA;
    const litK = cur.seg[seg], flash = cur.segFlash[seg];
    let al = (0.14 + 0.6 * litK + 0.3 * flash) * A * (0.78 + 0.22 * Math.sin(T * 3 + i * 1.7) * (0.4 + cur.talk));
    if (cur.sweep >= 0) {
      const sweepA = cur.sweep * TAU, rel = (i / 72) * TAU;
      if (rel < sweepA) al += 0.45 * Math.max(0, 1 - (sweepA - rel) / 2.2) * A;
    }
    const col = mixC(c, SEG_COL[seg], litK * 0.85);
    const r1 = ir * (0.88 + 0.12 * Math.sin(i * 2.3 + T * 1.2)) + flash * 6;
    ctx.strokeStyle = rgba(col, al); ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(ix + Math.cos(a) * (pr + 1.6), iy + Math.sin(a) * (pr + 1.6));
    ctx.lineTo(ix + Math.cos(a) * r1, iy + Math.sin(a) * r1); ctx.stroke();
  }
  ctx.strokeStyle = rgba(c, 0.85 * A); ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(ix, iy, ir, 0, TAU); ctx.stroke();

  // Thinking: motes of light spiral into the pupil.
  if (fx.includes("motes")) {
    for (let k = 0; k < 9; k++) {
      const ph = (T * 0.55 + k / 9) % 1, r = (pr + 2) + (ir + 6 - pr) * (1 - ph), a = k * 0.7 + ph * 5;
      dot(ctx, ix + Math.cos(a) * r, iy + Math.sin(a) * r, 0.8, mixC(c, WHITE, 0.5), Math.sin(Math.PI * ph) * 0.8 * A);
    }
  }

  // The pupil: a small dark universe, with stars in it.
  ctx.save(); ctx.translate(ix * 1.3, iy * 1.3); ctx.scale(1 - 0.62 * v.slit, 1);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#020309"; ctx.beginPath(); ctx.arc(0, 0, pr, 0, TAU); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, pr, 0, TAU); ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  for (const [a, r, b] of PUPIL_STARS) {
    const aa = a + T * 0.05, tw = 0.5 + 0.5 * Math.sin(T * 1.7 + a * 3);
    ctx.fillStyle = rgba(WHITE, (0.25 + 0.45 * tw) * b * A * (0.6 + 0.4 * v.pupil));
    ctx.beginPath(); ctx.arc(Math.cos(aa) * r * pr, Math.sin(aa) * r * pr, 0.55, 0, TAU); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = rgba(c, 0.5 * A); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, pr, 0, TAU); ctx.stroke();
  ctx.restore();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = rgba(WHITE, 0.88 * A);
  ctx.beginPath(); ctx.arc(ix * 1.3 - pr * 0.42 - 1, iy * 1.3 - pr * 0.45 - 1, 2.5, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba(WHITE, 0.5 * A);
  ctx.beginPath(); ctx.arc(ix * 1.3 + pr * 0.45, iy * 1.3 + pr * 0.35, 1.1, 0, TAU); ctx.fill();

  // Lids. Upper: openness, a glare's V or a soft arch, and a tilt. Lower:
  // it rises to smile. A blink (or a wince, or a doze) brings both together.
  const top = clamp(v.top * (1 - cur.blink) * (1 - 0.9 * cur.squeeze) * (1 - 0.62 * ease(clamp(cur.doze, 0, 1))), 0, 1.4);
  const shut = Math.max(cur.blink, cur.squeeze * 0.95);
  const closeY = 3;
  // "Open" rests the lid just over the iris, so every change of feeling
  // shows; past 1 the eye goes wide.
  const yOpen = -R * 0.7;
  const yT = top <= 1 ? lerp(closeY, yOpen, top) : yOpen - (top - 1) * 42;
  // Almond lids: each edge runs from the eye's corners through its centre.
  // How far the corners drop below the centre is the arch: deep for sorrow,
  // flat or a V for a glare. A tilt lifts one corner and drops the other.
  const tl = v.tilt * 11 * Math.min(1, top + 0.2);
  const archK = clamp(0.5 - v.curve * 0.95, -0.45, 1.1);
  const cornerT = yT + Math.max(0, closeY - 2 - yT) * archK;
  const yTL = lerp(cornerT + tl, closeY, shut), yTR = lerp(cornerT - tl, closeY, shut);
  const cT = lerp(2 * yT - (cornerT * 2) / 2, closeY, shut);
  const dozeB = Math.max(shut, cur.doze * 0.25);
  const yBc = lerp(closeY + 1 + (R * 0.82 - closeY) * 0.35, closeY + 1, dozeB);
  const yBm = lerp(R * 0.84 - v.bot * (R * 0.84 - closeY + 9), closeY + 1, dozeB);
  const cB = 2 * yBm - yBc;
  const yB = yBc;
  const lidTop = () => { ctx.beginPath(); ctx.moveTo(-R - 3, -R - 14); ctx.lineTo(R + 3, -R - 14); ctx.lineTo(R + 3, yTR); ctx.quadraticCurveTo(0, cT, -R - 3, yTL); ctx.closePath(); };
  const lidBot = () => { ctx.beginPath(); ctx.moveTo(-R - 3, R + 3); ctx.lineTo(R + 3, R + 3); ctx.lineTo(R + 3, yB); ctx.quadraticCurveTo(0, cB, -R - 3, yB); ctx.closePath(); };
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = PAL.space; lidTop(); ctx.fill(); lidBot(); ctx.fill();
  ctx.globalCompositeOperation = "lighter";
  const edgeT = () => { ctx.beginPath(); ctx.moveTo(R + 3, yTR); ctx.quadraticCurveTo(0, cT, -R - 3, yTL); };
  const edgeB = () => { ctx.beginPath(); ctx.moveTo(R + 3, yB); ctx.quadraticCurveTo(0, cB, -R - 3, yB); };
  ctx.lineCap = "round";
  edgeT(); ctx.strokeStyle = rgba(c, 0.14 * A); ctx.lineWidth = 5; ctx.stroke();
  edgeT(); ctx.strokeStyle = rgba(mixC(c, WHITE, 0.3), 0.85 * A); ctx.lineWidth = 1.7; ctx.stroke();
  edgeB(); ctx.strokeStyle = rgba(c, 0.1 * A); ctx.lineWidth = 4; ctx.stroke();
  edgeB(); ctx.strokeStyle = rgba(mixC(c, WHITE, 0.15), 0.55 * A); ctx.lineWidth = 1.1; ctx.stroke();
  ctx.restore();

  // The lens rim.
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = rgba(c, 0.2 * A); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();

  // Brows.
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    const lift = v.browAsym * (side === 1 ? -7.5 : 2.5);
    const ixb = side * 8, iyb = -R - 13 + v.browH + v.browA * 6.5 + lift * 0.7;
    const oxb = side * 30, oyb = -R - 8 + v.browH - v.browA * 2.6 + lift;
    ctx.strokeStyle = rgba(c, (0.3 + 0.6 * F) * A); ctx.lineWidth = 3.3;
    ctx.beginPath(); ctx.moveTo(ixb, iyb); ctx.quadraticCurveTo((ixb + oxb) / 2, Math.min(iyb, oyb) - 3.5, oxb, oyb); ctx.stroke();
  }

  // Feelings that spill over.
  if (fx.includes("sparkle")) {
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + T * 0.14, r = 54 + 7 * Math.sin(i * 3.1);
      const k = Math.max(0, Math.sin(T * 2.2 + i * 1.7)), x = Math.cos(a) * r, y = Math.sin(a) * r * 0.92;
      spike(ctx, x, y, 5.5 * k, 0, WHITE, 0.85 * k * A); spike(ctx, x, y, 5.5 * k, Math.PI / 2, WHITE, 0.85 * k * A);
      dot(ctx, x, y, 0.8, WHITE, 0.8 * k * A);
    }
  }
  const joyNow = fx.includes("joy") || T < (cur.tearsUntil || 0);
  if ((fx.includes("tear") || joyNow) && T > cur.tearT) {
    if (joyNow) { cur.tears.push({ x: -R * 0.8, t: 0, joy: true }); cur.tears.push({ x: R * 0.8, t: 0, joy: true }); cur.tearT = T + 1.4; }
    else { cur.tears.push({ x: -R * 0.45, t: 0 }); cur.tearT = T + 3; }
  }
  cur.tears = cur.tears.filter((d) => d.t < 2.4);
  for (const d of cur.tears) {
    const k = d.t / 2.4, y = R * 0.5 + d.t * 16 + d.t * d.t * 8, x = d.x + (d.joy ? Math.sign(d.x) * d.t * 7 : -d.t * 2);
    const col = mixC(c, WHITE, 0.5);
    ctx.strokeStyle = rgba(c, 0.4 * (1 - k) * A); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (d.joy ? Math.sign(d.x) * 2 : -1), y - 9); ctx.stroke();
    dot(ctx, x, y, 1.3, col, (1 - k) * A);
  }
  if (fx.includes("alarm")) {
    const k = (T * 1.15) % 1;
    ctx.strokeStyle = rgba(c, 0.4 * (1 - k) * A); ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(0, 0, R + 14 + k * 26, 0, TAU); ctx.stroke();
  }
  if (fx.includes("z")) {
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < 3; i++) {
      const k = (T * 0.35 + i / 3) % 1;
      ctx.fillStyle = rgba(c, Math.sin(Math.PI * k) * 0.7 * A);
      ctx.font = `italic 300 ${10 + k * 8}px Spectral, Georgia, serif`;
      ctx.fillText("z", R * 0.7 + k * 22, -R * 0.5 - k * 34);
    }
  }
  ctx.restore();
  ctx.globalCompositeOperation = "source-over";
}

// ---------------------------------------------------------------- the beam
const EDGE_INSET = 28, ARROW = 9;

/** Where a ray from the viewport centre along `ang` meets the edge, inset. */
export function edgePoint(ang, view) {
  const hw = view.w / 2 - EDGE_INSET, hh = view.h / 2 - EDGE_INSET;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const t = Math.min(Math.abs(dx) > 1e-9 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-9 ? hh / Math.abs(dy) : Infinity);
  return { x: view.w / 2 + dx * t, y: view.h / 2 + dy * t };
}

/**
 * The beam: the Curator showing you where. A thread of its light from the eye
 * to the place, a pulse running along it, a ring where it lands; or, for a
 * place off screen, an arrow at the edge with how far it is.
 * beam = { mark, t0, dur, label? } (times in state.t seconds).
 */
export function drawBeam(ctx, beam, state, { anchor, view, reduced = false }) {
  const mark = beam?.mark;
  if (!mark) return;
  const c = state.tint;
  const off = !mark.on;
  const end = off ? edgePoint(mark.ang, view) : { x: mark.x, y: mark.y };
  const age = state.t - beam.t0, k = clamp(age / 0.5, 0, 1) * clamp((beam.dur - age) / 0.7, 0, 1);
  if (k <= 0) return;
  const dx = end.x - anchor.x, dy = end.y - anchor.y, dl = Math.hypot(dx, dy) || 1;
  const x0 = anchor.x + dx / dl * 64, y0 = anchor.y + dy / dl * 64;
  const reach = reduced ? 1 : ease(clamp(age / 0.6, 0, 1));
  const x1 = lerp(x0, end.x, reach), y1 = lerp(y0, end.y, reach);
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, rgba(c, 0.5 * k)); g.addColorStop(1, rgba(c, 0.18 * k));
  ctx.strokeStyle = g; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  if (!reduced) {
    for (let i = 0; i < 3; i++) {
      const p = ((age * 0.7) + i / 3) % 1;
      dot(ctx, lerp(x0, x1, p), lerp(y0, y1, p), 1.3, mixC(c, WHITE, 0.5), 0.8 * k * Math.sin(Math.PI * p));
    }
  }
  if (reach >= 1) {
    if (off) {
      const ux = Math.cos(mark.ang), uy = Math.sin(mark.ang);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = rgba(c, 0.85 * k);
      ctx.beginPath();
      ctx.moveTo(end.x - ux * ARROW - uy * ARROW * 0.6, end.y - uy * ARROW + ux * ARROW * 0.6);
      ctx.lineTo(end.x - ux * ARROW + uy * ARROW * 0.6, end.y - uy * ARROW - ux * ARROW * 0.6);
      ctx.lineTo(end.x, end.y);
      ctx.closePath(); ctx.fill();
      const label = beam.label ?? (Number.isFinite(mark.dist) ? formatDistance(mark.dist) : "");
      if (label) {
        ctx.font = "400 13px Barlow, system-ui, sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = rgba(hexRGB(PAL.star2), k);
        ctx.fillText(label, end.x - ux * (ARROW + 14 + 8), end.y - uy * (ARROW + 14 + 8));
      }
    } else {
      const r = 18 + (reduced ? 0 : 6 * Math.sin(age * 4));
      ctx.strokeStyle = rgba(c, 0.65 * k); ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(end.x, end.y, r, 0, TAU); ctx.stroke();
      glow(ctx, end.x, end.y, 40, c, 0.22 * k);
    }
  }
  ctx.globalCompositeOperation = "source-over";
}
