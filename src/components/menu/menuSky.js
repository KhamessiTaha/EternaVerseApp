// src/components/menu/menuSky.js
//
// The main menu's background: the Curator keeps watch over your universe.
// A port of the approved prototype (docs/superpowers/specs/2026-12-31-one-
// world-prototype.js) onto the game's real Eye (curator/eyeMotion + eyeRender)
// and its menu lines (curator/menuLines). One 1920x1080 canvas; the React
// wrapper (MenuStage.jsx) feeds it the world and the UI and shows the caption
// and the Wonder label it reports.
//
// The world eases between three states - alive, dead (drained and reddened,
// its last stars going out), none (near-black foam) - and the Curator moves
// with it: asleep when there is nothing to watch, grieving when it ended.
import { createEyeState, setEyeMood, applyAct, stepEye } from "../game/curator/eyeMotion.js";
import { drawEye } from "../game/curator/eyeRender.js";
import {
  lineFor, wonderLine, createLineBook, pokeStep, holdMs, GREET, ITEM_MOOD, PANEL_MOOD, BASE_MOOD,
  EVENT_LINES, IDLE_LINE, WAKE_LINE, COMET_LINE,
} from "../game/curator/menuLines.js";
import { MOODS } from "../game/curator/moods.js";
import { WONDER_KINDS } from "../game/world/wonders.js";

export const W = 1920;
export const H = 1080;
export const EYE = Object.freeze({ x: 1330, y: 455, zoom: 4.6 });
const TAU = Math.PI * 2;

/** The Wonders' orbit: a tilted ellipse round the Eye. z < 0 is behind it. */
export function ringLayout(n, angle, center = EYE, { rx = 360, ry = 78, tilt = -0.14 } = {}) {
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + angle;
    const z = Math.sin(a);
    const lx = Math.cos(a) * rx;
    const ly = z * ry;
    out.push({ x: center.x + lx * ct - ly * st, y: center.y + lx * st + ly * ct, z, depth: 0.75 + 0.25 * z });
  }
  return out;
}

// ------------------------------------------------------------------ sprites

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PAL = {
  alive: {
    stars: ["#cfdcff", "#f3efe6", "#fff1d6", "#ffd9a8", "#aac4ff", "#f3efe6"], neb: ["#3d5ccc", "#b8323a", "#1f8f7a", "#5b3fa8", "#2d4a9a"],
    core: "rgba(255,226,170,", arm: ["#c9d8ff", "#e9ecff", "#fff4e0"], hii: "#ff6f86", blue: "#8fb4ff",
  },
  dead: {
    stars: ["#7a5148", "#5e4440", "#9a6a52", "#4a3a3a", "#6b5048"], neb: ["#3a1612", "#2a1418", "#30201a"],
    core: "rgba(170,90,60,", arm: ["#6a4a44", "#584040", "#7a5444"], hii: "#7a3a30", blue: "#5a4a50",
  },
};

// The main galaxy is hidden behind the Eye; these four turn around it.
const GALAXIES = [
  { x: 1745, y: 190, size: 260, tilt: 0.7, rot: 0.6, spin: 0.02, arms: 3, wind: 3.4, n: 3500 },
  { x: 1090, y: 885, size: 220, tilt: 0.35, rot: 0.2, spin: -0.018, arms: 2, wind: 5, n: 2800 },
  { x: 1800, y: 880, size: 150, tilt: 0.8, rot: -1, spin: 0.025, arms: 2, wind: 3, n: 1600 },
  { x: 960, y: 250, size: 120, tilt: 0.55, rot: 1.2, spin: 0.03, arms: 2, wind: 3, n: 1200 },
];
const LAYERS = [{ n: 1700, r: [0.35, 0.9], a: 0.7, v: 3 }, { n: 650, r: [0.5, 1.3], a: 0.85, v: 7 }, { n: 160, r: [0.8, 1.9], a: 1, v: 14 }];

function buildSprites(mk, R) {
  const gauss = () => { let u = 0, v = 0; while (!u) u = R(); while (!v) v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
  const pick = (a) => a[Math.floor(R() * a.length)];

  const starLayer = (n, minR, maxR, cols, aMax) => {
    const c = mk(W, H); const g = c.getContext("2d");
    for (let i = 0; i < n; i++) {
      const x = R() * W, y = R() * H, r = minR + (maxR - minR) * R() ** 3;
      g.globalAlpha = aMax * (0.3 + 0.7 * R()); g.fillStyle = pick(cols);
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    return c;
  };
  const nebula = (cols, n, aMax) => {
    const c = mk(960, 540); const g = c.getContext("2d");
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      // a filament from the top right down toward the lower middle
      const t = R();
      const x = 960 - t * 520 + gauss() * 110, y = t * 540 + gauss() * 70, r = 40 + R() * 150;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const col = pick(cols), a = aMax * (0.4 + 0.6 * R());
      gr.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, "0"));
      gr.addColorStop(1, `${col}00`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  };
  const galaxy = (size, p, o) => {
    const c = mk(size, size); const g = c.getContext("2d"); const cx = size / 2, R0 = cx * 0.92;
    g.globalCompositeOperation = "lighter";
    const halo = g.createRadialGradient(cx, cx, 0, cx, cx, R0);
    halo.addColorStop(0, `${p.core}0.35)`); halo.addColorStop(0.25, `${p.core}0.10)`); halo.addColorStop(1, `${p.core}0)`);
    g.fillStyle = halo; g.fillRect(0, 0, size, size);
    for (let i = 0; i < o.n; i++) {
      const arm = i % o.arms, t = 0.06 + 0.94 * R() ** 1.15, r = t * R0;
      const th = (arm * TAU) / o.arms + (Math.log(1 + t * 6) / Math.log(7)) * o.wind + gauss() * (0.06 + 0.22 * (1 - t));
      const x = cx + Math.cos(th) * r + gauss() * R0 * 0.025, y = cx + Math.sin(th) * r + gauss() * R0 * 0.025;
      const q = R();
      g.fillStyle = r < R0 * 0.16 ? "#ffe9c4" : q < 0.035 ? p.hii : q < 0.11 ? p.blue : pick(p.arm);
      g.globalAlpha = (0.22 + 0.6 * R()) * (1 - t * 0.55);
      const s = (0.7 + R() * 1.3) * (q < 0.11 ? 1.5 : 1) * (size / 640);
      g.fillRect(x, y, s, s);
    }
    for (let i = 0; i < o.n * 0.8; i++) {
      const r = Math.min(R0, -Math.log(R()) * R0 * 0.22), th = R() * 7;
      g.fillStyle = pick(p.arm); g.globalAlpha = 0.25 * R();
      g.fillRect(cx + Math.cos(th) * r, cx + Math.sin(th) * r, 1, 1);
    }
    const core = g.createRadialGradient(cx, cx, 0, cx, cx, R0 * 0.14);
    core.addColorStop(0, `${p.core}0.9)`); core.addColorStop(1, `${p.core}0)`);
    g.globalAlpha = 1; g.fillStyle = core; g.fillRect(0, 0, size, size);
    return c;
  };

  const S = {};
  for (const k of ["alive", "dead"]) {
    const p = PAL[k];
    S[k] = {
      layers: LAYERS.map((l) => starLayer(k === "dead" ? l.n * 0.45 : l.n, l.r[0], l.r[1], p.stars, k === "dead" ? l.a * 0.6 : l.a)),
      neb: nebula(p.neb, k === "dead" ? 40 : 70, k === "dead" ? 0.1 : 0.13),
      gal: GALAXIES.map((G) => galaxy(G.size, p, G)),
    };
  }
  S.twinkle = Array.from({ length: 42 }, () => ({ x: 700 + R() * 1220, y: R() * H, ph: R() * 7, sp: 0.6 + R() * 1.8, s: 0.6 + R() * 1.1, c: pick(PAL.alive.stars), L: Math.floor(R() * 3) }));
  S.foam = Array.from({ length: 220 }, () => {
    const near = R() < 0.55;
    return { x: near ? 1320 + gauss() * 160 : R() * W, y: near ? 540 + gauss() * 110 : R() * H, ph: R() * 7, sp: 0.4 + R() * 2.4 };
  });
  return S;
}

const WONDER_COLORS = WONDER_KINDS.map((k) => `#${k.color.toString(16).padStart(6, "0")}`);

// ------------------------------------------------------------------ scene

/**
 * @param {HTMLCanvasElement} canvas 1920x1080
 * @param {{ reduced?: boolean, onCaption?: Function, onLabel?: Function, onBlip?: Function, now?: Function }} opts
 */
export function createMenuScene(canvas, { reduced = false, onCaption = () => {}, onLabel = () => {}, onBlip = () => {}, onSfx = () => {}, now = () => performance.now() } = {}) {
  const ctx = canvas.getContext("2d");
  const R = mulberry32(20261231);
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const S = buildSprites(mk, R);

  // The world and the UI, as the page reports them.
  const world = { state: "none", life: 1, iris: [0, 0, 0, 0], found: new Set(), facts: {} };
  const ui = { screen: "menu", confirming: false, selAt: -99, selPoint: null, navPoint: null, hold: null, busy: false };
  const sky = { px: 0, py: 0, z: 1, zoomTo: 1, deadV: 0, voidV: 1, holdV: 0, deadRate: 1.2, voidRate: 1.2, bang: 0, snap: true };
  const dying = [];

  // The Curator.
  const eye = createEyeState("sleepy");
  eye.presence = eye.presenceT = 0.2;
  const book = createLineBook();
  const c = {
    touched: false, forced: null, forcedUntil: 0, line: "", lineMood: "dry", shown: 0, acc: 0, lineEnd: 0, blipN: 0,
    pending: null, later: null, stare: false, comets: [], nextComet: 6, cometSaid: false, greetAt: 0, // the page calls greet() once it knows the state
    ptr: { x: -1e4, y: -1e4, at: -99 }, wander: { x: 600, y: 500, until: 0 }, age: 1,
    wakeAt: 1.2, lastInput: 0, idleSaid: false, dozing: false, hoverW: -1, ringPos: [], ringA: 0,
  };

  let T = 0;
  let last = now();
  let raf = 0;
  let paused = false;
  let frameN = 0;
  let destroyed = false;
  let lastCaption = "";
  let lastLabel = null;

  const act = (name, o) => { const sfx = applyAct(eye, name, o); if (sfx) onSfx(sfx); };
  const force = (m, s) => { c.forced = m; c.forcedUntil = T + s; };
  const say = (text, mood) => {
    c.line = text; c.lineMood = mood || eye.m || "dry"; c.shown = 0; c.acc = 0; c.lineEnd = 0; c.blipN = 0;
    if (mood) force(mood, 4 + text.length * 0.04);
  };
  const hush = () => { c.line = ""; };
  const sayOnce = (key, l) => {
    if (!l) return;
    if (!book.once(`${world.state}:${key}`)) { if (l.mood) force(l.mood, 4); return; }
    say(l.text, l.mood);
  };
  const woke = () => {
    if (c.dozing) { c.dozing = false; act("startle", { reduced }); say(WAKE_LINE.text, WAKE_LINE.mood); }
    c.lastInput = T;
  };

  function wantMood() {
    if (ui.hold?.kind === "giveup") return "afraid";
    if (ui.hold?.kind === "erase") return "grief";
    if (c.wakeAt) return "sleepy";
    if (c.forced && T < c.forcedUntil) return c.forced;
    if (c.dozing) return "sleepy";
    if (c.hoverW >= 0) return world.found.has(c.hoverW) ? "proud" : "sly";
    if (ui.screen !== "menu") return ui.confirming ? "worried" : PANEL_MOOD[ui.screen] || BASE_MOOD[world.state] || "dry";
    return BASE_MOOD[world.state] || "dry";
  }

  function gaze() {
    const p = c.ptr;
    if (sky.zoomTo > 1) return [EYE, true];
    if (c.hoverW >= 0 && c.ringPos[c.hoverW]) return [c.ringPos[c.hoverW], true];
    if (c.stare) return [p, true];
    if (ui.hold?.point) return [ui.hold.point, true];
    if (!ui.busy && ui.screen === "menu" && T - ui.selAt < 6 && ui.selPoint) return [ui.selPoint, false];
    if (!ui.busy && ui.screen !== "menu" && ui.navPoint && T - p.at < 5) return [ui.navPoint, false];
    const comet = c.comets.find((k) => k.x > 700 && k.x < 1950 && k.y > 0);
    if (comet) return [comet, true];
    if (T - p.at < 4) return [p, false];
    if (T > c.wander.until) {
      const r = R();
      if (r < 0.35) { c.wander.x = 250 + R() * 400; c.wander.y = 420 + R() * 420; } // the menu
      else if (r < 0.55) { c.wander.x = 300 + R() * 300; c.wander.y = 200 + R() * 60; } // the title
      else { c.wander.x = 900 + R() * 1000; c.wander.y = 80 + R() * 900; } // its universe
      c.wander.until = T + 1.6 + R() * 3.2;
    }
    return [c.wander, false];
  }

  function camT(f) {
    const z = 1 + (sky.z - 1) * f;
    return [z, EYE.x * (1 - z) - sky.px * f * 22, EYE.y * (1 - z) - sky.py * f * 13];
  }
  const cam = (f) => { const [z, tx, ty] = camT(f); ctx.setTransform(z, 0, 0, z, tx, ty); };

  function ring(front) {
    const lv = 1 - sky.voidV;
    if (lv < 0.02) return;
    const tilt = -0.14;
    const [cz, ctx0, cty] = camT(1);
    if (!front) {
      ctx.save(); ctx.translate(EYE.x, EYE.y); ctx.rotate(tilt);
      ctx.globalAlpha = 0.09 * lv; ctx.strokeStyle = "#EEE8DA"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, 360, 78, 0, 0, TAU); ctx.stroke(); ctx.restore();
    }
    const dead = world.state === "dead";
    ringLayout(12, c.ringA).forEach((q, i) => {
      if ((q.z > 0) !== front) return;
      const { x, y, depth: dep } = q;
      c.ringPos[i] = { x: cz * x + ctx0, y: cz * y + cty, lv };
      const hot = c.hoverW === i ? 1.6 : 1;
      if (world.found.has(i)) {
        const col = dead ? "#c0704f" : WONDER_COLORS[i];
        const a = Math.min(1, lv * (0.5 + 0.5 * dep) * (dead ? 0.55 : 1) * (0.8 + 0.2 * Math.sin(T * 2 + i)) * hot);
        const gr = ctx.createRadialGradient(x, y, 0, x, y, 18 * dep * hot);
        gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = a * 0.6; ctx.fillStyle = gr; ctx.fillRect(x - 32, y - 32, 64, 64);
        ctx.globalAlpha = a; ctx.fillStyle = col;
        ctx.fillRect(x - 9 * dep * hot, y - 0.5, 18 * dep * hot, 1); ctx.fillRect(x - 0.5, y - 9 * dep * hot, 1, 18 * dep * hot);
        ctx.beginPath(); ctx.arc(x, y, 2.2 * dep * hot, 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, 0.22 * lv * dep * hot * hot); ctx.strokeStyle = "#EEE8DA"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y, 3.5 * dep * hot, 0, TAU); ctx.stroke();
      }
    });
  }

  function comets(dt, aA) {
    if (!reduced && world.state === "alive" && !ui.busy && aA > 0.3 && T >= c.nextComet) {
      c.comets.push({ x: 1500 + R() * 500, y: -60, vx: -480 - R() * 220, vy: 260 + R() * 160 });
      c.nextComet = T + 10 + R() * 9;
    }
    for (let i = c.comets.length - 1; i >= 0; i--) {
      const k = c.comets[i];
      k.x += k.vx * dt; k.y += k.vy * dt;
      if (k.x < 500 || k.y > 1150) { c.comets.splice(i, 1); continue; }
      const sp = Math.hypot(k.vx, k.vy), ux = k.vx / sp, uy = k.vy / sp, L = 280;
      const g = ctx.createLinearGradient(k.x, k.y, k.x - ux * L, k.y - uy * L);
      g.addColorStop(0, "rgba(220,240,255,.85)"); g.addColorStop(0.25, "rgba(114,219,187,.35)"); g.addColorStop(1, "rgba(114,219,187,0)");
      ctx.globalAlpha = aA; ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(k.x - ux * L, k.y - uy * L); ctx.stroke();
      const h = ctx.createRadialGradient(k.x, k.y, 0, k.x, k.y, 14);
      h.addColorStop(0, "rgba(255,255,255,.95)"); h.addColorStop(1, "rgba(160,230,255,0)");
      ctx.fillStyle = h; ctx.fillRect(k.x - 14, k.y - 14, 28, 28);
      if (!c.cometSaid && !c.line && ui.screen === "menu" && T - ui.selAt > 3 && k.x < 1800) {
        c.cometSaid = true; say(COMET_LINE.text, COMET_LINE.mood);
      }
    }
  }

  function curator(dt, aA) {
    if (c.wakeAt && T >= c.wakeAt) {
      c.wakeAt = 0;
      if (world.state !== "none") { act("startle", { reduced }); force("surprised", 0.9); }
    }
    const idle = T - c.lastInput;
    if (idle > 24 && !c.idleSaid && !c.line && !ui.busy && ui.screen === "menu" && world.state !== "none") {
      c.idleSaid = true; say(IDLE_LINE.text, IDLE_LINE.mood);
    }
    if (idle > 50 && !c.dozing && !ui.busy && world.state !== "none") { c.dozing = true; hush(); }
    if (!reduced) c.ringA += dt * 0.045 * (c.hoverW >= 0 ? 0 : 1);

    // which Wonder is under the pointer
    c.hoverW = -1;
    if (!ui.busy && T - c.ptr.at < 30 && ui.screen !== "warden") {
      let best = 22;
      c.ringPos.forEach((q, i) => {
        if (!q || q.lv < 0.3) return;
        const d = Math.hypot(q.x - c.ptr.x, q.y - c.ptr.y);
        if (d < best) { best = d; c.hoverW = i; }
      });
    }

    // what it says
    if (c.greetAt && T >= c.greetAt && !ui.busy) {
      c.greetAt = 0;
      if (ui.screen === "menu" && !c.touched) sayOnce("greet", GREET[world.state]);
    }
    if (c.later && T >= c.later.at) { say(c.later.text, c.later.mood); c.later = null; }
    if (c.pending && T >= c.pending.at) {
      const p = c.pending; c.pending = null;
      if (ui.screen === "menu" && ui.selId === p.id) sayOnce(p.id, lineFor(world.state, p.id, world.facts));
    }
    if (c.line) {
      if (c.shown < c.line.length) {
        c.acc += dt;
        const per = (MOODS[c.lineMood]?.speed || 30) / 1000;
        while (c.acc > per && c.shown < c.line.length) {
          c.acc -= per; c.shown++;
          const ch = c.line[c.shown - 1];
          if (ch !== " ") {
            eye.talkT = 1;
            if (/[a-z]/i.test(ch) && c.blipN++ % 2 === 0) {
              const [freq, type] = MOODS[c.lineMood]?.voice || [430, "triangle"];
              onBlip({ freq, type, i: c.blipN });
            }
          }
          if (/[.?!]/.test(ch)) c.acc -= 0.22; // it breathes at the end of a sentence
        }
        if (c.shown >= c.line.length) c.lineEnd = T + holdMs(c.line) / 1000;
      } else if (T > c.lineEnd) hush();
    }
    const caption = c.line ? c.line.slice(0, c.shown) : "";
    if (caption !== lastCaption) {
      lastCaption = caption;
      onCaption({ text: caption, visible: !!c.line });
    }

    // how it feels, where it looks
    setEyeMood(eye, wantMood());
    eye.presenceT = c.wakeAt ? 0.2 : c.line ? 1 : world.state === "none" || c.dozing ? 0.35 : 0.7;
    eye.formT = c.line ? 1 : 0.5;
    const [target, calm] = gaze();
    const ageTo = world.state === "alive" ? world.life : world.state === "dead" ? 0.97 : 1;
    c.age += (ageTo - c.age) * Math.min(1, dt * 1.2);
    stepEye(eye, dt, {
      anchor: EYE, view: { w: W, h: H }, gazeTarget: target, calm, reduced,
      iris: world.state === "alive" ? world.iris : world.state === "dead" ? [0.2, 0.2, 0, 0] : [0, 0, 0, 0],
    });

    // comets far behind, the back of the ring, the Eye, the front of the ring
    ctx.globalCompositeOperation = "lighter";
    cam(0.6); comets(dt, aA);
    cam(1); ring(false);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    cam(1); drawEye(ctx, eye, { anchor: EYE, age: c.age, zoom: EYE.zoom, reduced });
    cam(1);
    ctx.globalCompositeOperation = "lighter";
    ring(true);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 1;

    // the Wonder under the pointer gets its name
    const w = c.hoverW, q = c.ringPos[w];
    const label = w >= 0 && q ? { i: w, x: q.x, y: q.y + 76 } : null;
    const key = label ? `${w}:${Math.round(label.x)}:${Math.round(label.y)}` : null;
    if (key !== lastLabel) { lastLabel = key; onLabel(label); }
  }

  function frame() {
    if (destroyed) return;
    const t = now();
    if (paused || (typeof document !== "undefined" && document.hidden)) { last = t; raf = requestAnimationFrame(frame); return; }
    // Nothing moving but the sky: every other frame is enough.
    const calm = !c.line && !ui.hold && sky.zoomTo === 1 && !sky.bang && !c.comets.length && T - c.ptr.at > 4;
    if (calm && (frameN++ & 1)) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    T += dt;

    const deadTo = world.state === "dead" ? 1 : 0;
    const voidTo = world.state === "none" ? 1 : 0;
    if (sky.snap) { sky.deadV = deadTo; sky.voidV = voidTo; sky.snap = false; }
    sky.deadV += Math.sign(deadTo - sky.deadV) * Math.min(Math.abs(deadTo - sky.deadV), dt * sky.deadRate);
    sky.voidV += Math.sign(voidTo - sky.voidV) * Math.min(Math.abs(voidTo - sky.voidV), dt * sky.voidRate);
    const holdTo = ui.hold ? ui.hold.progress : 0;
    sky.holdV += (holdTo - sky.holdV) * Math.min(1, dt * (ui.hold ? 12 : 3));
    const zTo = sky.zoomTo > 1 ? sky.zoomTo : 1;
    sky.z += (zTo - sky.z) * Math.min(1, dt * (sky.zoomTo > 1 ? 1.6 : 0.9));

    const live = 1 - sky.voidV;
    const aA = live * (1 - sky.deadV) * (1 - (ui.hold?.kind === "giveup" ? sky.holdV * 0.75 : 0));
    const aD = live * sky.deadV * (1 - (ui.hold?.kind === "erase" ? sky.holdV * 0.8 : 0));
    const pn = reduced || c.ptr.at < 0 ? { x: 0, y: 0 } : { x: (c.ptr.x - 960) / 960, y: (c.ptr.y - 540) / 540 };
    sky.px += (pn.x - sky.px) * Math.min(1, dt * 1.8);
    sky.py += (pn.y - sky.py) * Math.min(1, dt * 1.8);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.fillStyle = "#020206"; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    // nebula
    cam(0.4);
    const nx = Math.sin(T * 0.03) * 30, ny = Math.cos(T * 0.025) * 16;
    if (aA > 0.01) { ctx.globalAlpha = aA; ctx.drawImage(S.alive.neb, nx - 40, ny - 30, W + 80, H + 60); }
    if (aD > 0.01) { ctx.globalAlpha = aD; ctx.drawImage(S.dead.neb, nx - 40, ny - 30, W + 80, H + 60); }
    // stars, three depths drifting left
    LAYERS.forEach((l, i) => {
      cam(0.3 + i * 0.25);
      const off = reduced ? 0 : -((T * l.v) % W);
      for (const [k, a] of [["alive", aA], ["dead", aD * (1 - 0.25 * Math.sin(T * 0.5 + i))]]) {
        if (a < 0.01) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(S[k].layers[i], off, 0); ctx.drawImage(S[k].layers[i], off + W, 0);
      }
    });
    // galaxies
    cam(1);
    GALAXIES.forEach((G, i) => {
      for (const [k, a, spin] of [["alive", aA, 1], ["dead", aD * 0.85, 0.35]]) {
        if (a < 0.01) continue;
        ctx.save();
        ctx.globalAlpha = a * 0.8;
        ctx.translate(G.x, G.y); ctx.rotate(G.rot); ctx.scale(1, G.tilt); ctx.rotate((reduced ? 0 : T * G.spin * spin) + i);
        ctx.drawImage(S[k].gal[i], -G.size / 2, -G.size / 2);
        ctx.restore();
      }
    });
    // twinkles
    if (aA > 0.01) {
      S.twinkle.forEach((s) => {
        const tw = 0.5 + 0.5 * Math.sin(T * s.sp + s.ph);
        const x = (((s.x - (reduced ? 0 : T * LAYERS[s.L].v)) % W) + W) % W;
        ctx.globalAlpha = aA * tw * 0.7; ctx.fillStyle = s.c;
        ctx.fillRect(x - s.s * 3, s.y - 0.4, s.s * 6, 0.8); ctx.fillRect(x - 0.4, s.y - s.s * 3, 0.8, s.s * 6);
        ctx.fillRect(x - s.s / 2, s.y - s.s / 2, s.s, s.s);
      });
    }
    // a dead universe: the last stars go out, one at a time
    if (aD > 0.05) {
      if (R() < dt * 0.9) dying.push({ x: 900 + R() * 1000, y: 60 + R() * 960, t: 0 });
      for (let i = dying.length - 1; i >= 0; i--) {
        const d = dying[i]; d.t += dt;
        const p = d.t / 2.6;
        if (p >= 1) { dying.splice(i, 1); continue; }
        const glow = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
        ctx.globalAlpha = aD * glow;
        const gr = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, 10 + p * 26);
        gr.addColorStop(0, "rgba(255,150,110,.9)"); gr.addColorStop(0.3, "rgba(220,90,70,.25)"); gr.addColorStop(1, "rgba(120,40,40,0)");
        ctx.fillStyle = gr; ctx.fillRect(d.x - 40, d.y - 40, 80, 80);
      }
    }
    curator(dt, aA);
    // the dark before everything
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (sky.voidV > 0.01) {
      const v = sky.voidV;
      S.foam.forEach((f) => {
        const a = Math.max(0, Math.sin(T * f.sp + f.ph)) ** 6;
        ctx.globalAlpha = v * a * 0.7; ctx.fillStyle = "#c9c4ff";
        ctx.fillRect(f.x, f.y, 1.2, 1.2);
      });
    }
    // the bang, out of the Eye
    if (sky.bang > 0) {
      sky.bang = Math.min(1, sky.bang + dt * 1.1);
      const r = sky.bang ** 2.2 * 2600;
      const gr = ctx.createRadialGradient(EYE.x, EYE.y, 0, EYE.x, EYE.y, Math.max(1, r));
      gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(244,241,255,.9)"); gr.addColorStop(1, "rgba(201,183,255,0)");
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    /** state: 'alive'|'dead'|'none'; life: 0..1 (the halo clock); iris: [4]; found: Set of ring slots; facts for lines. */
    setWorld({ state, life, iris, found, facts, snap = false, slow = false }) {
      const changed = state && state !== world.state;
      if (state) world.state = state;
      if (typeof life === "number") world.life = life;
      if (iris) world.iris = iris;
      if (found) world.found = found;
      if (facts) world.facts = facts;
      if (snap) sky.snap = true;
      sky.deadRate = slow ? 0.28 : 1.2;
      sky.voidRate = slow ? 0.35 : 1.2;
      if (changed && state !== "none" && eye.m === "sleepy" && !c.wakeAt) act("startle", { reduced });
    },
    /** screen: 'menu' or a panel name; selId/selPoint: the option and its centre; navPoint: a screen control's centre. */
    setUi(next) { Object.assign(ui, next); },
    setHold(hold) { ui.hold = hold; },
    onSelect(item) {
      c.touched = true;
      ui.selAt = T;
      if (!item) return;
      force(ITEM_MOOD[item.id] || BASE_MOOD[world.state] || "dry", 5);
      c.pending = { id: item.id, at: T + 0.7 };
    },
    onPanel(name) {
      c.pending = null;
      ui.selAt = T;
      sayOnce(`panel:${name}`, lineFor(world.state, `panel:${name}`, world.facts));
    },
    greet(delay = 1.4) { c.greetAt = T + delay; c.touched = false; },
    event(kind) {
      if (kind === "giveup") say(EVENT_LINES.giveup.text, EVENT_LINES.giveup.mood);
      if (kind === "enter") { hush(); force("awe", 5); }
      if (kind === "ended" || kind === "erased") { hush(); act("tears", { reduced }); force("grief", 9); }
      if (kind === "bang") { hush(); act("startle", { reduced }); force("surprised", 3); }
      if (kind === "born") { force("awe", 7); c.later = { ...EVENT_LINES.born, at: T + 1.6 }; }
      if (kind === "quit") { hush(); force("sleepy", 6); }
    },
    pointer(x, y) { c.ptr.x = x; c.ptr.y = y; c.ptr.at = T; woke(); },
    input() { woke(); },
    stare(on) { c.stare = !!on; },
    /** A click on the Eye or the ring: a Wonder's line, or a poke. */
    click() {
      if (ui.busy) return;
      if (c.hoverW >= 0) {
        const l = wonderLine(WONDER_KINDS[c.hoverW].id, { found: world.found.has(c.hoverW), dead: world.state === "dead" });
        say(l.text, l.mood);
        return;
      }
      const p = pokeStep(book, T * 1000, world.state === "none");
      act("flinch", { reduced }); eye.stretchV += 2.5;
      say(p.text, p.mood);
      if (p.roll) act("roll", { reduced });
    },
    hoveredWonder: () => c.hoverW,
    dive() { sky.zoomTo = reduced ? 1 : 7; },
    undive() { sky.zoomTo = 1; },
    bang() { sky.bang = 0.0001; },
    unbang() { sky.bang = 0; },
    setPaused(p) { paused = !!p; },
    destroy() { destroyed = true; cancelAnimationFrame(raf); },
  };
}
