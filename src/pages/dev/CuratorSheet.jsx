// src/pages/dev/CuratorSheet.jsx - dev-only contact sheet for the Curator's Eye.
//
//   /dev/curator             every mood, the iris stages, the halo's ages and
//                            both beams, live (blinking, breathing)
//   /dev/curator?t=2.5       one frozen frame at that time, published as a PNG
//                            data URL on <body data-png> (headless --dump-dom)
//   /dev/curator?bench=1     ms per drawEye (+ a beam), on <body data-bench>
//   add &reduced             reduced motion
// Never part of a production build (see App.jsx).
import { useEffect, useRef } from "react";
import { MOODS, MOOD_IDS } from "../../components/game/curator/moods";
import { createEyeState, stepEye } from "../../components/game/curator/eyeMotion";
import { drawEye, drawBeam } from "../../components/game/curator/eyeRender";
import { irisState } from "../../components/game/curator/mind";

const W = 1600, H = 900, ZOOM = 1;
const SPACE = "#05060B", STAR2 = "#ABA597";

function cells() {
  const out = [];
  MOOD_IDS.forEach((id, i) => out.push({ id, label: id, x: 80 + (i % 10) * 160, y: i < 10 ? 100 : 305, age: 0.18, iris: [0, 0, 0, 0] }));
  const stages = [
    ["no people", { state: "none" }],
    ["Type 0", { state: "thriving", tier: 0, within: 0.5 }],
    ["Type I, halfway", { state: "thriving", tier: 1, within: 0.5 }],
    ["Type II", { state: "thriving", tier: 2, within: 0.3 }],
    ["ascended", { state: "ascended" }],
  ];
  stages.forEach(([label, people], i) => out.push({ id: "dry", label, x: 160 + i * 320, y: 525, age: 0.18, iris: irisState({ people }).lit }));
  [0, 0.5, 0.9].forEach((age, i) => out.push({ id: "dry", label: `halo, age ${age}`, x: 100 + i * 200, y: 745, age, iris: [0, 0, 0, 0] }));
  out.push({ id: "curious", label: "beam", x: 840, y: 745, age: 0.18, iris: [1, 0.4, 0, 0], beam: { on: true, x: 1040, y: 820 } });
  out.push({ id: "curious", label: "beam, off screen", x: 1200, y: 745, age: 0.18, iris: [1, 0.4, 0, 0], beam: { on: false, ang: 0.45, dist: 12400 } });
  return out;
}

// Settled, the way the prototype's sheet shows each feeling.
function settle(cell, i, t) {
  const s = createEyeState(cell.id);
  s.presence = s.presenceT = 1;
  s.form = s.formT = 1;
  s.gx = 0; s.gy = -0.25;
  s.seg = [...cell.iris]; s.segFlash = [0, 0, 0, 0];
  s.t = t + i * 0.7;
  const fx = MOODS[cell.id].fx;
  s.tears = fx.includes("tear") ? [{ x: -16, t: 0.8 }] : fx.includes("joy") ? [{ x: -29, t: 0.6, joy: true }, { x: 29, t: 0.6, joy: true }] : [];
  s.tearT = Infinity;
  return s;
}

function drawSheet(ctx, list, eyes, reduced) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = SPACE; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const dpr = ctx.canvas.width / W;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  list.forEach((cell, i) => {
    const s = eyes[i], anchor = { x: cell.x, y: cell.y };
    drawEye(ctx, s, { anchor, age: cell.age, zoom: ZOOM, reduced });
    if (cell.beam) drawBeam(ctx, { mark: cell.beam, t0: s.t - 1.5, dur: 1e9 }, s, { anchor, view: { w: W, h: H }, reduced });
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = STAR2; ctx.font = "400 13px Barlow, system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillText(cell.label, cell.x, cell.y + 82);
  });
}

export default function CuratorSheet() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const params = new URLSearchParams(window.location.search);
    const reduced = params.has("reduced") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext("2d");
    const list = cells();
    let raf = 0, alive = true;

    if (params.has("t")) {
      const t = parseFloat(params.get("t")) || 0;
      const eyes = list.map((c, i) => settle(c, i, t));
      document.fonts.ready.then(() => {
        if (!alive) return;
        drawSheet(ctx, list, eyes, reduced);
        document.body.dataset.png = canvas.toDataURL("image/png");
      });
    } else if (params.has("bench")) {
      // Mirrors the game overlay: a cleared 260 px Eye canvas at the device
      // pixel ratio, and a cleared full-screen beam canvas.
      const s = settle({ id: "delighted", iris: [1, 1, 0.5, 0] }, 0, 1.3);
      const eyeC = document.createElement("canvas"), beamC = document.createElement("canvas");
      eyeC.width = eyeC.height = 260 * dpr; beamC.width = W * dpr; beamC.height = H * dpr;
      const ectx = eyeC.getContext("2d"), bctx = beamC.getContext("2d");
      const view = { w: W, h: H };
      const eyeOnly = () => {
        ectx.setTransform(1, 0, 0, 1, 0, 0); ectx.clearRect(0, 0, eyeC.width, eyeC.height); ectx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawEye(ectx, s, { anchor: { x: 130, y: 136 }, age: 0.4, reduced });
      };
      const beamOnly = () => {
        bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.clearRect(0, 0, beamC.width, beamC.height); bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawBeam(bctx, { mark: { on: true, x: 1000, y: 300 }, t0: s.t - 1.5, dur: 1e9 }, s, { anchor: { x: 700, y: 760 }, view, reduced });
      };
      const time = (fn, c) => {
        for (let i = 0; i < 30; i++) fn();
        c.getImageData(0, 0, 1, 1); // flush the warm-up before timing
        const a = performance.now();
        for (let i = 0; i < 300; i++) { s.t += 1 / 60; fn(); }
        c.getImageData(0, 0, 1, 1); // wait for the drawing to finish
        return +((performance.now() - a) / 300).toFixed(3);
      };
      const eyeMs = time(eyeOnly, ectx), beamMs = time(beamOnly, bctx);
      document.body.dataset.bench = JSON.stringify({ eyeMs, beamMs, msPerFrame: +(eyeMs + beamMs).toFixed(3) });
    } else {
      const eyes = list.map((c, i) => settle(c, i, 0));
      let last = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        list.forEach((c, i) => stepEye(eyes[i], dt, {
          anchor: { x: c.x, y: c.y }, view: { w: W, h: H }, gazeTarget: { x: c.x, y: c.y - 40 },
          calm: true, iris: c.iris, reduced,
        }));
        drawSheet(ctx, list, eyes, reduced);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, []);

  return <canvas ref={ref} className="fixed inset-0 bg-black z-[1000]" style={{ width: W, height: H }} />;
}
