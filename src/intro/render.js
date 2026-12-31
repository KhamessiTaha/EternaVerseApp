// src/intro/render.js - draws the launch intro on a 2D canvas.
//
// Ported from the approved prototype
// (docs/superpowers/specs/2026-12-31-launch-intro-prototype.html). Nothing
// is blurred live: the title letters, the lens dust, the gas, the grain and
// the vignette are baked by prepareStep(), one layer per call, so a frame is
// only cheap image draws and gradients.
import { PALETTE, FONTS } from "../components/game/ui/theme.js";
import {
  T, EMISSION, ABSORPTION, L0, L1, clamp01, ph, between, ease, easeIn, easeOut,
} from "./timeline.js";
import { titleSize, pushAt, emissionGaps, spectrumWidth, makeWarp } from "./layout.js";

const C = PALETTE;
const SPACE = [5, 6, 11];                    // the app's "space" token, #05060B
const TITLE = "EternaVerse";
const TAGLINE = "From its first light to its last";
const BLUR_LEVELS = [0, 1.5, 3, 5, 7.5, 10.5, 14];
const serif = (px, italic = false) => `${italic ? "italic " : ""}300 ${px}px ${FONTS.serif}`;

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const hexRGB = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mixHex = (a, b, k) => { const x = hexRGB(a), y = hexRGB(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k))})`; };
const newCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

// A seeded sky in three depths, so every launch is the same shot.
const STARS = (() => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 700 }, () => {
    const depth = rnd() < 0.6 ? 0.35 : rnd() < 0.75 ? 1 : 1.9;
    return {
      x: rnd() - 0.5, y: rnd() - 0.5, depth,
      r: (rnd() < 0.94 ? 0.45 + rnd() * 0.55 : 1.0 + rnd() * 0.7) * (0.75 + depth * 0.25),
      a: 0.2 + rnd() * 0.6, delay: rnd(), warm: rnd() < 0.18, cool: rnd() < 0.14,
    };
  });
})();

// Wavelength to a muted colour that reads as light.
function waveRGB(w) {
  let r = 0, g = 0, b = 0;
  if (w < 440) { r = -(w - 440) / 60; b = 1; }
  else if (w < 490) { g = (w - 440) / 50; b = 1; }
  else if (w < 510) { g = 1; b = -(w - 510) / 20; }
  else if (w < 580) { r = (w - 510) / 70; g = 1; }
  else if (w < 645) { r = 1; g = -(w - 645) / 65; }
  else { r = 1; }
  const edge = w < 420 ? 0.3 + 0.7 * (w - 380) / 40 : w > 680 ? 0.3 + 0.7 * (720 - w) / 40 : 1;
  const mix = 0.5, s = [238, 232, 218];
  return [r, g, b].map((c, i) => Math.round((c * 255 * (1 - mix) + s[i] * mix) * edge));
}

// --- baked layers ----------------------------------------------------------

// The vignette, computed per pixel and dithered: a smooth gradient bands
// visibly on near-black.
function bakeVignette(w, h) {
  const c = newCanvas(w, h), v = c.getContext("2d"), img = v.createImageData(w, h);
  const R = Math.hypot(w, h) * 0.55;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = Math.hypot(x - w / 2, y - h / 2) / R;
      const a = 0.46 * Math.pow(Math.max(0, (s - 0.3) / 0.7), 2);
      img.data[(y * w + x) * 4 + 3] = Math.max(0, Math.min(255, Math.floor(a * 255 + Math.random())));
    }
  }
  v.putImageData(img, 0, 0);
  return c;
}

// Four tiles of film grain, cycled.
function bakeGrain() {
  return Array.from({ length: 4 }, () => {
    const c = newCanvas(192, 192), g = c.getContext("2d"), img = g.createImageData(192, 192);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = n; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  });
}

// Gas around each line: a wisp of fractal noise in a tall soft ellipse, one
// per colour. The lines light it as they ignite.
function makeGas(color, seedBase) {
  const gw = 96, gh = 256, c = newCanvas(gw, gh);
  const g = c.getContext("2d"), img = g.createImageData(gw, gh);
  const lattice = (ix, iy, o) => { const n = Math.sin(ix * 127.1 + iy * 311.7 + o * 74.7 + seedBase) * 43758.5453; return n - Math.floor(n); };
  const smooth = (v) => v * v * (3 - 2 * v);
  const noise = (x, y, o) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
    const a = lattice(ix, iy, o), b = lattice(ix + 1, iy, o), c2 = lattice(ix, iy + 1, o), d = lattice(ix + 1, iy + 1, o);
    return a + (b - a) * fx + (c2 - a) * fy + (a - b - c2 + d) * fx * fy;
  };
  const [r, gg, b] = hexRGB(color);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      let f = 0, amp = 0.5, fr = 1;
      for (let o = 0; o < 5; o++) { f += amp * noise((x / gw) * 3 * fr, (y / gh) * 8 * fr, o); amp *= 0.5; fr *= 2.1; }
      const ex = (x - gw / 2) / (gw / 2), ey = (y - gh / 2) / (gh / 2);
      const fall = Math.max(0, 1 - Math.sqrt(ex * ex + ey * ey));
      const a = Math.pow(Math.max(0, f - 0.32) / 0.68, 1.6) * fall * fall;
      const k = (y * gw + x) * 4;
      img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; img.data[k + 3] = Math.min(255, Math.floor(a * 255 + Math.random()));
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
const bakeGas = () => Object.fromEntries(EMISSION.map((em, i) => [em.w, makeGas(C[em.color], i * 19.3 + 3)]));

// Lens dust: out-of-focus specks, rings and a couple of fibres, lit mostly
// near the centre. Seeded, so it is the same lens every launch.
function bakeDust(W, H, dpr) {
  const c = newCanvas(Math.round(W * dpr), Math.round(H * dpr));
  const g = c.getContext("2d"); g.scale(dpr, dpr);
  let ds = 29; const r = () => ((ds = (ds * 16807) % 2147483647) / 2147483647);
  const maxD = Math.hypot(W, H) / 2;
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = r() * H, rad = 2 + Math.pow(r(), 2.6) * 24;
    const near = Math.pow(Math.max(0, 1 - Math.hypot(x - W / 2, y - H / 2) / maxD), 2.2);
    const a = (0.25 + r() * 0.5) * near;
    if (r() < 0.72) {
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, rgba(C.star, a * 0.55)); gr.addColorStop(0.7, rgba(C.star, a * 0.35)); gr.addColorStop(1, rgba(C.star, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    } else {
      // A defocused ring: faint fill, brighter rim.
      g.fillStyle = rgba(C.star, a * 0.12); g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      g.strokeStyle = rgba(C.star, a * 0.4); g.lineWidth = 1 + r() * 1.2;
      g.beginPath(); g.arc(x, y, rad * 0.92, 0, Math.PI * 2); g.stroke();
    }
  }
  for (let i = 0; i < 2; i++) {
    const x = r() * W, y = r() * H, len = 30 + r() * 80, ang = r() * Math.PI * 2;
    g.strokeStyle = rgba(C.star, 0.12 + r() * 0.08); g.lineWidth = 0.7 + r() * 0.5;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(ang + 0.9) * len * 0.6, y + Math.sin(ang + 0.9) * len * 0.6, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  // Soft overall, like dust a long way out of focus.
  const soft = newCanvas(c.width, c.height);
  const sg = soft.getContext("2d"); sg.filter = `blur(${2 * dpr}px)`; sg.drawImage(c, 0, 0);
  return soft;
}

// The title, letter by letter at seven focus levels (blur and glow), baked at
// its largest size so a frame only scales it down a few percent and blends
// the two nearest levels. Each end letter takes a breath of the colour of
// the line beside it.
function bakeTitle(size, dpr) {
  const n = TITLE.length;
  const letters = [];
  for (let i = 0; i < n; i++) {
    const side = (i - (n - 1) / 2) / ((n - 1) / 2);
    const color = mixHex(C.star, side < 0 ? C.oiii : C.sodium, Math.pow(Math.abs(side), 2.2) * 0.2);
    letters.push(BLUR_LEVELS.map((b) => {
      const res = dpr * (b >= 5 ? 0.5 : 1);                 // blurred levels need fewer pixels
      const glow = 8 + 30 * (b / 14);
      const pad = Math.ceil(b * 2.4 + glow * 0.95 + 4);
      const c = document.createElement("canvas"), g = c.getContext("2d");
      g.font = serif(size * res);
      const cw = g.measureText(TITLE[i]).width / res;
      c.width = Math.ceil((cw + pad * 2) * res); c.height = Math.ceil((size * 1.4 + pad * 2) * res);
      g.font = serif(size * res); g.textAlign = "left"; g.textBaseline = "middle";
      g.filter = b > 0 ? `blur(${b * res}px)` : "none";
      g.shadowColor = rgba(C.star, 0.3); g.shadowBlur = glow * res;
      g.fillStyle = color;
      g.fillText(TITLE[i], pad * res, c.height / 2);
      return { c, pad, res };
    }));
  }
  return { letters, size };
}

// --- the renderer ----------------------------------------------------------

export function createIntroRenderer(canvas, { reduceMotion = false } = {}) {
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  const layers = { vignette: null, grain: null, gas: null, dust: null, title: null };
  const keys = { vignette: "", dust: "", title: "" };

  // The title is never baked in a fallback face. The fonts are bundled, so
  // this is a formality; if loading ever fails, a fallback beats no title.
  let fontsOk = false;
  const fontsReady = (document.fonts?.load
    ? document.fonts.load(`300 40px "Spectral"`).then(() => document.fonts.load(`italic 300 20px "Spectral"`))
    : Promise.resolve()
  ).then(() => { fontsOk = true; }, () => { fontsOk = true; });

  const sizeKey = () => `${W}x${H}@${dpr}`;
  const titleKey = () => `${titleSize(W, 0.085)}@${dpr}`;
  const pending = () => {
    if (keys.vignette !== sizeKey()) return "vignette";
    if (!layers.grain) return "grain";
    if (!layers.gas) return "gas";
    if (keys.dust !== sizeKey()) return "dust";
    if (keys.title !== titleKey()) return "title";
    return null;
  };
  const bake = (name) => {
    if (name === "vignette") { layers.vignette = bakeVignette(canvas.width, canvas.height); keys.vignette = sizeKey(); }
    else if (name === "grain") layers.grain = bakeGrain();
    else if (name === "gas") layers.gas = bakeGas();
    else if (name === "dust") { layers.dust = bakeDust(W, H, dpr); keys.dust = sizeKey(); }
    else if (name === "title") { layers.title = bakeTitle(titleSize(W, 0.085), dpr); keys.title = titleKey(); }
  };

  /** Bake the next missing layer. True once everything is baked. */
  function prepareStep() {
    const next = pending();
    if (!next) return true;
    if (next === "title" && !fontsOk) return false;   // waits for the fonts
    bake(next);
    return pending() === null;
  }

  /** Bake every layer now (the dev page; waits for nothing). */
  function prepareAll() {
    for (let next = pending(); next && !(next === "title" && !fontsOk); next = pending()) bake(next);
  }

  function resize(width, height, ratio) {
    W = width; H = height; dpr = Math.min(ratio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(t, fade, frame) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgb(${SPACE})`;
    ctx.fillRect(0, 0, W, H);

    const open = ease(ph(t, T.open));
    const master = fade * open;
    const cx = W / 2, cy = H / 2;
    // The camera: a slow push-in across the whole shot.
    const push = pushAt(t, reduceMotion);
    const zoom = 1 + push;
    // The title is measured first: the four lines are composed around it.
    const size = titleSize(W, push);
    ctx.font = serif(size);
    const titleW = ctx.measureText(TITLE).width;
    const gaps = emissionGaps(titleW, size);
    const bw = spectrumWidth(W, zoom, gaps, size);
    const bx = makeWarp({ cx, bw, ...gaps });
    const bandH = Math.max(24, H * 0.03) * zoom;

    // Stars: nearer ones move more as the camera pushes in. They go out with the last light.
    const skyOut = 1 - ease(between(t, T.converge[1] - 0.2, T.last[1] + 0.1));
    const diag = Math.hypot(cx, cy);
    for (const s of STARS) {
      const p = between(t, 0.3 + s.delay * 2.6, 1.6 + s.delay * 4.2);
      if (p <= 0) continue;
      const k = 1 + push * s.depth * 1.6;
      const x = cx + s.x * W * 1.15 * k, y = cy + s.y * H * 1.15 * k;
      if (x < -4 || x > W + 4 || y < -4 || y > H + 4) continue;
      const a = master * s.a * easeOut(p) * skyOut;
      const rr = s.r * (1 + push * s.depth);
      ctx.globalAlpha = a;
      ctx.fillStyle = s.warm ? "#F4DDB8" : s.cool ? "#C9D6FF" : C.star;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
      // The lens: a colour fringe that grows toward the edges of the frame,
      // red outward and blue inward, as real glass splits a point of light.
      const dx = x - cx, dy = y - cy, e = Math.hypot(dx, dy) / diag;
      if (e > 0.38 && rr > 0.55) {
        const off = 2.6 * e * e * (1 + push * 2), ux = dx / (e * diag), uy = dy / (e * diag);
        ctx.globalAlpha = a * 0.55 * Math.min(1, (e - 0.38) * 3);
        ctx.fillStyle = "#FF5A4A"; ctx.beginPath(); ctx.arc(x + ux * off, y + uy * off, rr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#5A7CFF"; ctx.beginPath(); ctx.arc(x - ux * off, y - uy * off, rr, 0, Math.PI * 2); ctx.fill();
      }
      // The brightest few wear the same small cross as the first star.
      if (s.r > 1.25) {
        const len = rr * 5.5;
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = C.star;
        ctx.fillRect(x - len, y - 0.35, len * 2, 0.7);
        ctx.fillRect(x - 0.35, y - len, 0.7, len * 2);
      }
    }

    const flare = ph(t, T.flare), line = ph(t, T.line), disp = ph(t, T.disperse);
    const dim = ease(ph(t, T.dim));

    // A telescope's diffraction spike: the vertical arm of the cross a bright
    // star makes (the horizontal arm is the streak).
    const spike = (len, a) => {
      if (a <= 0 || len <= 0) return;
      const sg = ctx.createLinearGradient(0, cy - len, 0, cy + len);
      sg.addColorStop(0, rgba(C.star, 0)); sg.addColorStop(0.5, rgba(C.star, a)); sg.addColorStop(1, rgba(C.star, 0));
      ctx.fillStyle = sg;
      ctx.fillRect(cx - 0.6, cy - len, 1.2, len * 2);
      ctx.globalAlpha *= 0.3; ctx.fillRect(cx - 2, cy - len * 0.6, 4, len * 1.2);
    };
    // A soft star glow, falling off gently so it has no disc edge.
    const glowDot = (r, a) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, rgba(C.star, 0.95 * a)); g.addColorStop(0.1, rgba(C.star, 0.5 * a));
      g.addColorStop(0.35, rgba(C.star, 0.12 * a)); g.addColorStop(0.65, rgba(C.star, 0.03 * a)); g.addColorStop(1, rgba(C.star, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    };
    // The anamorphic streak, a touch blue at its tips.
    const streakBar = (half, a, tip, wide) => {
      const g = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
      g.addColorStop(0, rgba(C.hbeta, 0)); g.addColorStop(0.2, rgba(C.hbeta, tip * a));
      g.addColorStop(0.5, rgba(C.star, a)); g.addColorStop(0.8, rgba(C.hbeta, tip * a)); g.addColorStop(1, rgba(C.hbeta, 0));
      ctx.fillStyle = g;
      ctx.fillRect(cx - half, cy - 0.8, half * 2, 1.6);
      ctx.globalAlpha *= wide;
      ctx.fillRect(cx - half, cy - 3, half * 2, 6);
    };

    // 1. One star brightens at the centre, and a lens streak grows from it.
    if (flare > 0 && dim < 1) {
      const core = easeOut(flare) * (1 - ease(between(t, 2.2, 3.2)));
      if (core > 0) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = master;
        glowDot(6 + 34 * easeOut(flare), core);
        ctx.globalAlpha = master;
        spike(12 + 78 * easeOut(flare), 0.75 * core);
      }
      const half = (40 + (bw / 2 - 40) * ease(line)) * easeOut(flare);
      const streak = (1 - ease(disp)) * (1 - dim);
      if (streak > 0 && half > 0) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = master * streak;
        streakBar(half, 1, 0.35, 0.35);
      }
    }

    // 2. The line disperses into a spectrum, and dark lines appear in it.
    if (disp > 0 && dim < 1) {
      const spread = ease(disp);
      const h = bandH * (0.25 + 0.75 * ease(between(t, T.disperse[0] + 0.2, T.disperse[1])));
      const sx = (w) => cx + (bx(w) - cx) * spread;
      ctx.save();
      // Real dispersion: every wavelength starts in the same place, so together
      // they make white, then each slides out to its own place and the white
      // comes apart into colour. Each sliver keeps its light as it narrows or
      // widens (alpha × width stays the same), so overlaps add up.
      ctx.globalCompositeOperation = "lighter";
      const N = 150, dw = (L1 - L0) / N;
      const psf = 3 + 46 * Math.pow(1 - spread, 2);
      const wake = ease(clamp01(disp / 0.3));   // eases in under the streak, no pop
      for (let i = 0; i < N; i++) {
        const w = L0 + (i + 0.5) * dw;
        // Its edges, not its centre, follow the warped axis, so neighbours meet exactly.
        const xa = sx(w - dw / 2), xb = sx(w + dw / 2), natural = bx(w + dw / 2) - bx(w - dw / 2);
        const width = Math.max(xb - xa, psf), mid = (xa + xb) / 2;
        const [r, gg, b] = waveRGB(w);
        const fadeEnds = Math.min(1, (w - L0) / 24, (L1 - w) / 24);
        ctx.globalAlpha = Math.min(1, master * 0.62 * (1 - dim) * fadeEnds * ((natural * spread) / width) * wake);
        ctx.fillStyle = `rgb(${r},${gg},${b})`;
        ctx.fillRect(mid - width / 2, cy - h / 2, width, h);
      }
      ctx.globalCompositeOperation = "source-over";
      // Soft top and bottom.
      const v = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
      v.addColorStop(0, `rgba(${SPACE},0.9)`); v.addColorStop(0.38, `rgba(${SPACE},0)`);
      v.addColorStop(0.62, `rgba(${SPACE},0)`); v.addColorStop(1, `rgba(${SPACE},0.9)`);
      ctx.globalAlpha = 1; ctx.fillStyle = v; ctx.fillRect(cx - bw / 2, cy - h / 2, bw, h);
      const dark = easeOut(ph(t, T.absorb));
      if (dark > 0) {
        ctx.fillStyle = `rgb(${SPACE})`;
        ctx.globalAlpha = dark * 0.9;
        for (const a of ABSORPTION) ctx.fillRect(sx(a.w) - (a.s * zoom) / 2, cy - h / 2, a.s * zoom, h);
      }
      ctx.restore();
    }

    // 3. Four of the dark lines catch fire, flash, and stretch. At the end they
    //    close in on the centre and meet.
    const convP = ph(t, T.converge);
    const conv = reduceMotion ? 0 : easeIn(convP);
    const linesOut = reduceMotion ? ease(convP) : between(t, T.converge[1] - 0.12, T.converge[1] + 0.06);
    // A soft elliptical glow, so the light has no hard edges.
    const bloom = (x, ry, rx, color, a) => {
      if (a <= 0 || ry <= 0) return;
      ctx.save(); ctx.translate(x, cy); ctx.scale(1, ry / rx);
      const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      bg.addColorStop(0, rgba(color, a)); bg.addColorStop(0.4, rgba(color, a * 0.35)); bg.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    ctx.globalCompositeOperation = "lighter";
    for (const em of EMISSION) {
      const p = easeOut(between(t, em.at, em.at + 0.45));
      if (p <= 0 || linesOut >= 1) continue;
      const color = C[em.color];
      const x = cx + (bx(em.w) - cx) * (1 - conv);
      const full = bandH / 2 + (H * 0.23 * zoom - bandH / 2) * ease(between(t, em.at + 0.15, em.at + 1.9));
      const reach = full * (1 - 0.94 * conv);
      const settle = 1 - 0.12 * ease(between(t, T.title[0], T.title[1]));   // they step back for the name
      const breathe = 1 + 0.06 * Math.sin(t * 1.9 + em.w * 0.37) * between(t, em.at + 1.2, em.at + 2.2);
      const k = master * p * settle * breathe * (1 + 0.5 * conv) * (1 - linesOut);
      // The gas it lights, slowly drifting; it wakes a little after the line.
      const lit = k * ease(between(t, em.at + 0.1, em.at + 1.4));
      if (lit > 0 && layers.gas) {
        const gwid = 190 * zoom, ghgt = full * 2.6 * (1 - 0.6 * conv);
        ctx.globalAlpha = Math.min(1, 0.6 * lit);
        ctx.drawImage(layers.gas[em.w], x - gwid / 2, cy - ghgt / 2 - t * 2.5 + 12, gwid, ghgt);
      }
      ctx.globalAlpha = 1;
      bloom(x, reach * 1.05, 34, color, 0.07 * k);
      bloom(x, reach, 9, color, 0.32 * k);
      const g = ctx.createLinearGradient(0, cy - reach, 0, cy + reach);
      g.addColorStop(0, rgba(color, 0)); g.addColorStop(0.5, rgba(color, 1)); g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.globalAlpha = Math.min(1, k);
      ctx.fillRect(x - 1.1, cy - reach, 2.2, reach * 2);
      // The ignition: a flash and a thin flare of its colour across the frame.
      const flash = 1 - between(t, em.at, em.at + 0.7);
      if (flash > 0 && flash < 1) {
        const fr = 10 + 50 * (1 - flash);
        const fg = ctx.createRadialGradient(x, cy, 0, x, cy, fr);
        fg.addColorStop(0, rgba(color, 0.9 * flash)); fg.addColorStop(1, rgba(color, 0));
        ctx.globalAlpha = master;
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(x, cy, fr, 0, Math.PI * 2); ctx.fill();
        const sw = 40 + 170 * easeOut(1 - flash);
        const sg = ctx.createLinearGradient(x - sw, 0, x + sw, 0);
        sg.addColorStop(0, rgba(color, 0)); sg.addColorStop(0.5, rgba(color, 0.55 * flash * flash)); sg.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = sg; ctx.fillRect(x - sw, cy - 0.7, sw * 2, 1.4);
      }
    }

    // 4. The last light: where the lines meet, one point, and the opening
    //    streak once more, then it goes out.
    const meet = between(t, T.converge[1] - 0.1, T.converge[1] + 0.04);
    const lastOut = ease(between(t, T.converge[1] + 0.05, T.last[1]));
    const lastL = easeOut(meet) * (1 - lastOut);
    if (lastL > 0) {
      ctx.globalAlpha = master;
      glowDot(8 + 40 * lastL, lastL);
      const half = (60 + bw * 0.32) * (1 - lastOut * 0.85) * easeOut(meet);
      ctx.globalAlpha = master;
      streakBar(half, lastL, 0.3, 0.35);
      ctx.globalAlpha = master;
      spike((20 + 80 * easeOut(meet)) * (1 - lastOut * 0.7), 0.75 * lastL);
    }
    ctx.globalCompositeOperation = "source-over";

    // The lens: its dust catches the bright moments (the first star, each
    // ignition, the last light) and is gone in the dark between them.
    const coreL = flare > 0 ? easeOut(flare) * (1 - ease(between(t, 2.2, 3.2))) : 0;
    let flashL = 0;
    for (const em of EMISSION) { const f = 1 - between(t, em.at, em.at + 0.7); if (f > 0 && f < 1) flashL += f * f; }
    const light = Math.min(1, 0.85 * coreL + 0.45 * flashL + 0.95 * lastL);
    if (light > 0.01) {
      if (keys.dust !== sizeKey()) bake("dust");          // fallback; prepareStep bakes it first
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = master * light * 0.32;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(layers.dust, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
    }

    // 5. The name comes into focus in a pocket of dark between the lines, lit
    //    from its ends inward, as if by them. It leaves the same way, softly.
    const ti = ph(t, T.title);
    const textOut = ease(ph(t, T.out));
    if (ti > 0 && textOut < 1) {
      if (keys.title !== titleKey() && fontsOk) bake("title");   // fallback
      const art = keys.title === titleKey() ? layers.title : null;
      const n = TITLE.length;
      const keep = 1 - textOut;
      // The pocket.
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(1, 0.42);
      const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, titleW * 0.64);
      halo.addColorStop(0, `rgba(${SPACE},0.85)`); halo.addColorStop(0.65, `rgba(${SPACE},0.55)`); halo.addColorStop(1, `rgba(${SPACE},0)`);
      ctx.globalAlpha = master * ease(ti) * keep;
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, titleW * 0.64, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (art) {
        // Letter by letter, keeping the font's kerning: each letter sits at the
        // width of the text before it. The tracking closes as the name sharpens.
        ctx.font = serif(size);
        const tracking = reduceMotion ? 0 : size * 0.08 * (1 - ease(ti));
        const pre = []; for (let i = 0; i <= n; i++) pre.push(ctx.measureText(TITLE.slice(0, i)).width);
        const left = cx - (pre[n] + tracking * (n - 1)) / 2;
        const y = cy - size * 0.06;
        const scale = size / art.size;
        ctx.globalCompositeOperation = "lighter";   // the two levels add up exactly, on the dark pocket
        for (let i = 0; i < n; i++) {
          const side = (i - (n - 1) / 2) / ((n - 1) / 2);   // -1 at the first letter, +1 at the last
          const lag = (1 - Math.abs(side)) * 0.3;          // the ends come first
          const fp = clamp01((ti - lag) / 0.7);
          const focus = ease(fp);
          const blur = reduceMotion ? 0 : Math.min(14, (1 - focus) * 14 + textOut * 9);
          const alpha = master * Math.min(1, fp * 1.7) * keep;
          if (alpha <= 0) continue;
          let j = 0; while (j < BLUR_LEVELS.length - 2 && blur > BLUR_LEVELS[j + 1]) j++;
          const mixB = clamp01((blur - BLUR_LEVELS[j]) / (BLUR_LEVELS[j + 1] - BLUR_LEVELS[j]));
          const x = left + pre[i] + tracking * i;
          for (const [lv, wgt] of [[art.letters[i][j], 1 - mixB], [art.letters[i][j + 1], mixB]]) {
            if (wgt <= 0.001) continue;
            ctx.globalAlpha = alpha * wgt;
            const s = scale / lv.res;
            ctx.drawImage(lv.c, x - lv.pad * scale, y - (lv.c.height / 2) * s, lv.c.width * s, lv.c.height * s);
          }
        }
        ctx.globalCompositeOperation = "source-over";
      }
      const tg = ease(ph(t, T.tag));
      if (tg > 0) {
        ctx.globalAlpha = master * tg * keep;
        ctx.font = serif(Math.round(size * 0.26), true);
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = C.star2;
        ctx.fillText(TAGLINE, cx, cy + size * 0.8 + (1 - tg) * 6);
      }
    }

    // Film finish: vignette and a breath of grain.
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (layers.vignette && keys.vignette === sizeKey()) ctx.drawImage(layers.vignette, 0, 0);
    if (!reduceMotion && layers.grain) {
      const tile = layers.grain[frame % layers.grain.length];
      ctx.globalAlpha = 0.045;
      ctx.globalCompositeOperation = "overlay";
      for (let y = 0; y < canvas.height; y += 192) for (let x = 0; x < canvas.width; x += 192) ctx.drawImage(tile, x, y);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The fade to black sits over everything.
    if (fade < 1 || open < 1) {
      ctx.globalAlpha = 1 - Math.min(fade, open);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalAlpha = 1;
  }

  return { resize, prepareStep, prepareAll, draw, fontsReady };
}
