// src/components/game/minigames/games/einsteinRing.js
//
// Ported from the approved prototype (docs/superpowers/specs/2027-01-01-anomalies-prototype-games.js).
// Pure: no DOM at module scope, randomness only from the injected rand, so
// node can prove it can't be won hands-off (minigames/handsOff.test.js).
// Tuning numbers are the prototype's; change them only with the balance suites.
import { W, H, C, TAU, clamp, makeRnd, txt, rgba, glow, makeFloaters, makeRings, makeCanvas } from '../kit.js';

// ---------------------------------------------------------------------------
// 3. Einstein ring (gravitational lens), ray-traced
// ---------------------------------------------------------------------------
// Built per game from the injected rand, so a seeded run is repeatable.
function lensTextures(rand) {
  const rnd = makeRnd(rand);
  const GN = 112, gr = 0.42;
  const GAL = { n: GN, half: gr, r: new Float32Array(GN * GN), g: new Float32Array(GN * GN), b: new Float32Array(GN * GN) };
  const knots = Array.from({ length: 9 }, () => { const rr = rnd(0.08, 0.26), aa = Math.log(rr / 0.03) / 0.42 + (rand() < 0.5 ? 0 : Math.PI); return { x: Math.cos(aa) * rr, y: Math.sin(aa) * rr * 0.75, s: rnd(0.008, 0.016) }; });
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = ((i + 0.5) / GN) * 2 * gr - gr, y = (((j + 0.5) / GN) * 2 * gr - gr) / 0.75;
    const r = Math.hypot(x, y) + 1e-4, a = Math.atan2(y, x);
    const core = Math.exp(-(r * r) / (2 * 0.035 ** 2));
    const disk = Math.exp(-r / 0.085);
    const arm = Math.pow(Math.max(0, Math.cos(2 * (a - Math.log(r / 0.03) / 0.42))), 3);
    let kn = 0; for (const k of knots) kn += Math.exp(-((x - k.x) ** 2 + (y * 0.75 - k.y) ** 2) / (2 * k.s * k.s));
    const arms = disk * (0.25 + 1.1 * arm) + kn * 0.9;
    const idx = j * GN + i;
    GAL.r[idx] = core * 1.5 + arms * 0.62; GAL.g[idx] = core * 1.25 + arms * 0.78; GAL.b[idx] = core * 0.85 + arms * 1.15;
  }
  const SN = 256;
  const STARS = { n: SN, v: new Float32Array(SN * SN) };
  for (let k = 0; k < 260; k++) {
    const sx = rand() * SN, sy = rand() * SN, br = rand() ** 3 * 0.8 + 0.08, s = 0.8 + rand() * 0.7;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const X = (Math.floor(sx) + i + SN) % SN, Y = (Math.floor(sy) + j + SN) % SN;
      STARS.v[Y * SN + X] += br * Math.exp(-((X - sx) ** 2 + (Y - sy) ** 2) / (2 * s * s));
    }
  }
  return { GAL, STARS };
}

const lens = {
  id: 'lens', sceneKey: 'EinsteinRingScene', title: 'Einstein ring', color: '#f0dca8',
  goal: 'Hold the dark mass on the galaxy until its light closes into a ring.',
  controls: 'Move the mouse to steer the dark mass (or the arrow keys)',
  create(sev, env, rand = Math.random) {
    const rnd = makeRnd(rand);
    const { GAL, STARS } = lensTextures(rand);
    const cx = W / 2, cy = H / 2 + 26, VIEW = 430, RES = 287, half = 2.0;
    const thetaE = 0.78 - sev * 0.05, lockU = 0.22 - sev * 0.015, drift = 0.15 + sev * 0.05;
    const fl = makeFloaters(), rings = makeRings();
    const sa = rand() * TAU, spin = (rand() < 0.5 ? -1 : 1) * 0.07;
    let canvas = null, img = null;
    const g = {
      meter: 0.25, meterLabel: 'Ring lock', state: 'play', t: 0,
      L: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, s: { x: Math.cos(sa) * 1.15, y: Math.sin(sa) * 1.15 }, sv: { x: 0, y: 0 },
      lockedTime: 0, samples: 0, quality: 0, u: 9, wasLocked: false,
      toUnits(px, py) { return { x: ((px - cx) / VIEW) * 2 * half, y: ((py - cy) / VIEW) * 2 * half }; },
      update(dt) {
        g.t += dt; fl.update(dt); rings.update(dt);
        // Galaxy drift: a wandering random walk, held loosely inside the view.
        g.sv.x += (rnd(-1, 1) * 1.6 - g.s.x * 0.35 - g.sv.x * 0.4) * dt;
        g.sv.y += (rnd(-1, 1) * 1.6 - g.s.y * 0.35 - g.sv.y * 0.4) * dt;
        const sp = Math.hypot(g.sv.x, g.sv.y), want = drift * (0.7 + 0.5 * Math.sin(g.t * 0.7));
        if (sp > 0) { g.sv.x *= want / sp; g.sv.y *= want / sp; }
        g.s.x += g.sv.x * dt; g.s.y += g.sv.y * dt;
        // The lens chases the aim point at a capped speed.
        if (env.mouseMoved()) g.aim = g.toUnits(env.mouse.x, env.mouse.y);
        const ks = 1.4 * dt;
        if (env.held('ArrowLeft')) g.aim.x -= ks; if (env.held('ArrowRight')) g.aim.x += ks;
        if (env.held('ArrowUp')) g.aim.y -= ks; if (env.held('ArrowDown')) g.aim.y += ks;
        g.aim.x = clamp(g.aim.x, -half * 0.95, half * 0.95); g.aim.y = clamp(g.aim.y, -half * 0.95, half * 0.95);
        const dx = g.aim.x - g.L.x, dy = g.aim.y - g.L.y, d = Math.hypot(dx, dy), step = Math.min(d, 1.7 * dt);
        if (d > 0) { g.L.x += (dx / d) * step; g.L.y += (dy / d) * step; }

        g.u = Math.hypot(g.s.x - g.L.x, g.s.y - g.L.y) / thetaE;
        const locked = g.wasLocked ? g.u < lockU * 1.3 : g.u < lockU;
        if (locked && !g.wasLocked && g.t - (g.lastSnap || -9) > 2) {
          g.lastSnap = g.t; env.sfx('snap'); fl.add('ring closed', cx, cy - VIEW / 2 - 14, C.oiii, 17);
          const lx = cx + (g.L.x / (2 * half)) * VIEW, ly = cy + (g.L.y / (2 * half)) * VIEW, er = (thetaE / (2 * half)) * VIEW;
          rings.add(lx, ly, lens.color, er, er + 60, 0.8, 2.5);
        }
        if (locked) g.lockT = (g.lockT || 0) + dt; else g.lockT = 0;
        g.wasLocked = locked;
        g.samples++; g.quality += clamp(1 - g.u / (lockU * 3), 0, 1);
        if (locked) { g.meter += dt / (6 + sev * 0.6); g.lockedTime += dt; }
        else if (g.t > 1.5) g.meter -= dt * (g.u > 1 ? 0.05 : 0.03);
        g.meter = clamp(g.meter, 0, 1);
        if (g.meter >= 1) g.state = 'won';
        else if (g.meter <= 0) { g.state = 'lost'; g.reason = 'The galaxy slid out from behind the lens, and the light went straight again.'; }
      },
      accuracy() { return Math.round((g.quality / Math.max(1, g.samples)) * 100); },
      stats() { return [['Time in a full ring', `${g.lockedTime.toFixed(1)} s`], ['Einstein radius', `${thetaE.toFixed(2)} arcsec`]]; },
      flavorWin: 'A perfect Einstein ring. For a moment the galaxy wraps the whole sky around the mass.',
      draw(ctx) {
        if (!canvas) {
          if (typeof document === 'undefined') return;
          canvas = makeCanvas(RES, RES);
          img = canvas.getContext('2d').createImageData(RES, RES);
        }
        const d = img.data, E2 = thetaE * thetaE, GN = GAL.n, gh = GAL.half, SN = STARS.n;
        const sx = g.s.x, sy = g.s.y, Lx = g.L.x, Ly = g.L.y;
        const ca = Math.cos(g.t * spin) / 1.5, sn = Math.sin(g.t * spin) / 1.5;
        for (let j = 0; j < RES; j++) {
          const ty = ((j + 0.5) / RES) * 2 * half - half;
          for (let i = 0; i < RES; i++) {
            const tx = ((i + 0.5) / RES) * 2 * half - half;
            const dx = tx - Lx, dy = ty - Ly, r2 = dx * dx + dy * dy + 1e-6;
            const f = E2 / r2, bx = tx - dx * f, by = ty - dy * f;
            let R = 0.012, G = 0.014, B = 0.03;
            const ox = bx - sx, oy = by - sy, gx = ox * ca - oy * sn, gy = ox * sn + oy * ca;
            if (gx > -gh && gx < gh && gy > -gh && gy < gh) {
              const k = (((gy + gh) / (2 * gh)) * GN | 0) * GN + (((gx + gh) / (2 * gh)) * GN | 0);
              R += GAL.r[k]; G += GAL.g[k]; B += GAL.b[k];
            }
            const si = ((((by * 80) | 0) % SN + SN) % SN) * SN + ((((bx * 80) | 0) % SN + SN) % SN);
            const st = STARS.v[si]; R += st * 0.9; G += st * 0.9; B += st;
            if (r2 < 0.004) { R *= 0.1; G *= 0.1; B *= 0.1; }
            const o = (j * RES + i) * 4;
            d[o] = Math.min(255, R * 235); d[o + 1] = Math.min(255, G * 228); d[o + 2] = Math.min(255, B * 222); d[o + 3] = 255;
          }
        }
        canvas.getContext('2d').putImageData(img, 0, 0);
        const x0 = cx - VIEW / 2, y0 = cy - VIEW / 2;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(canvas, x0, y0, VIEW, VIEW);
        // Instrument frame with corner ticks.
        ctx.strokeStyle = rgba(C.star3, 0.55); ctx.lineWidth = 1; ctx.strokeRect(x0 - 0.5, y0 - 0.5, VIEW + 1, VIEW + 1);
        ctx.strokeStyle = C.star2; ctx.lineWidth = 2;
        for (const [ax, ay, sx2, sy2] of [[x0, y0, 1, 1], [x0 + VIEW, y0, -1, 1], [x0, y0 + VIEW, 1, -1], [x0 + VIEW, y0 + VIEW, -1, -1]]) {
          ctx.beginPath(); ctx.moveTo(ax + sx2 * 16, ay); ctx.lineTo(ax, ay); ctx.lineTo(ax, ay + sy2 * 16); ctx.stroke();
        }
        // Einstein radius guide around the lens.
        const lx = cx + (g.L.x / (2 * half)) * VIEW, ly = cy + (g.L.y / (2 * half)) * VIEW, er = (thetaE / (2 * half)) * VIEW;
        if (g.wasLocked) {
          // Locked: the ring shimmers, brighter the longer you hold it.
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          ctx.beginPath(); ctx.rect(x0, y0, VIEW, VIEW); ctx.clip();
          const hold = clamp(g.lockT / 2, 0, 1), pulse = 0.5 + 0.5 * Math.sin(g.t * 5);
          for (const [w, a] of [[16, 0.05], [8, 0.08], [3, 0.16]]) {
            ctx.strokeStyle = rgba(lens.color, a * (0.6 + 0.4 * pulse) * (0.5 + hold)); ctx.lineWidth = w;
            ctx.beginPath(); ctx.arc(lx, ly, er, 0, TAU); ctx.stroke();
          }
          for (let k = 0; k < 6; k++) {
            const a = g.t * 0.9 + (k * TAU) / 6, gl = 0.5 + 0.5 * Math.sin(g.t * 7 + k * 2.1);
            glow(ctx, lx + Math.cos(a) * er, ly + Math.sin(a) * er, 9, C.star, 0.5 * gl * (0.4 + hold));
          }
          ctx.restore();
        }
        ctx.setLineDash([2, 6]); ctx.strokeStyle = rgba(lens.color, g.wasLocked ? 0.55 : 0.3); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(lx, ly, er, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        rings.draw(ctx);
        ctx.strokeStyle = rgba(C.star, 0.5); ctx.beginPath();
        ctx.moveTo(lx - 6, ly); ctx.lineTo(lx + 6, ly); ctx.moveTo(lx, ly - 6); ctx.lineTo(lx, ly + 6); ctx.stroke();
        ctx.restore();
        const ring = Math.round(clamp(1 - (g.u - lockU) / 1.2, 0, 1) * 100);
        txt(ctx, 'Lensing view', x0, y0 - 14, { size: 13, color: C.star3, align: 'left' });
        txt(ctx, `Ring ${ring}%`, x0 + VIEW, y0 - 14, { size: 15, color: g.u < lockU ? C.oiii : C.star2, align: 'right' });
        txt(ctx, g.u < lockU ? 'Full ring. Keep the mass on the galaxy as it drifts' : 'Steer toward the brighter arc; the galaxy is on that side',
          W / 2, y0 + VIEW + 24, { size: 16, color: g.u < lockU ? C.oiii : C.star });
        fl.draw(ctx);
      },
    };
    // The dark mass starts near the far edge, opposite the galaxy: left alone,
    // it should never meet the galaxy wandering around the centre.
    const L0 = 1.4;
    g.L = { x: -Math.cos(sa) * L0, y: -Math.sin(sa) * L0 }; g.aim = { ...g.L };
    return g;
  },
};

export default lens;
