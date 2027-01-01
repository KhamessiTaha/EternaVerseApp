// src/components/game/minigames/games/gravityWell.js
//
// Ported from the approved prototype (docs/superpowers/specs/2027-01-01-anomalies-prototype-games.js).
// Pure: no DOM at module scope, randomness only from the injected rand, so
// node can prove it can't be won hands-off (minigames/handsOff.test.js).
// Tuning numbers are the prototype's; change them only with the balance suites.
import { W, H, C, TAU, clamp, makeRnd, txt, rgba, glow, makeFloaters, makeSparks, makeRings } from '../kit.js';

// ---------------------------------------------------------------------------
// 1. Gravity well, reworked
// ---------------------------------------------------------------------------
const gravity = {
  id: 'gravity', sceneKey: 'GravityWellScene', title: 'Gravity well', color: '#9d8ff0',
  goal: 'Keep the whole dashed orbit inside the green ring.',
  controls: '↑ prograde    ↓ retrograde    ← radial in    → radial out',
  create(sev, env, rand = Math.random) {
    const rnd = makeRnd(rand);
    const cx = W / 2, cy = H / 2 + 36;
    const R0 = 128, Rin = 56 + sev * 2, Rout = 204 - sev * 3, band = 24 - sev * 1.6;
    const soft2 = 144, T = 5.4, DRAG = 0.045;
    const vC0 = (TAU * R0) / T;
    const GM = ((vC0 * vC0) / R0) * (R0 * R0 + soft2);
    const Rm = 250, GMm = GM * (0.03 + sev * 0.004), moonW = TAU / 15;
    const a0 = rand() * TAU;
    const vC = Math.sqrt((GM * R0) / (R0 * R0 + soft2));
    const sf = 1 + (0.22 + sev * 0.015) * (rand() < 0.5 ? -1 : 1);
    const kick = rnd(-0.5, 0.5) * vC * (0.2 + sev * 0.03);
    const p = { x: Math.cos(a0) * R0, y: Math.sin(a0) * R0 };
    const v = {
      x: -Math.sin(a0) * vC * sf + Math.cos(a0) * kick,
      y: Math.cos(a0) * vC * sf + Math.sin(a0) * kick,
    };
    const fl = makeFloaters(), sp = makeSparks(rand), rings = makeRings();
    // Spacetime grid: a lattice pulled toward the hole (and dimpled by the moon).
    const GRID = [];
    for (let gy = -8; gy <= 8; gy++) for (let gx = -14; gx <= 14; gx++) GRID.push({ x: gx * 44, y: gy * 44 });
    const warp = (x, y, mx, my) => {
      const r = Math.hypot(x, y) + 1e-3, pull = 2600 / (r + 40);
      let wx = x - (x / r) * Math.min(pull, r * 0.92), wy = y - (y / r) * Math.min(pull, r * 0.92);
      const dm = Math.hypot(x - mx, y - my) + 1e-3, pm = 180 / (dm + 30);
      wx -= ((x - mx) / dm) * Math.min(pm, dm * 0.8); wy -= ((y - my) / dm) * Math.min(pm, dm * 0.8);
      return [wx, wy];
    };
    const g = {
      meter: 0.4, meterLabel: 'Orbit lock', state: 'play', t: 0,
      stableTime: 0, breaches: 0, kicks: 0, samples: 0, quality: 0,
      moonA: rand() * TAU, ripples: [], nextKick: rnd(3.2, 4.6) - sev * 0.25, cd: 0,
      trail: [], el: null, hint: '', burnT: 0, window: null, wasStable: false,
      update(dt) {
        g.t += dt; fl.update(dt); sp.update(dt); rings.update(dt);
        if (g.cd > 0) g.cd -= dt;
        g.moonA += moonW * dt;
        const mx = Math.cos(g.moonA) * Rm, my = Math.sin(g.moonA) * Rm;
        const r2 = p.x * p.x + p.y * p.y, r = Math.sqrt(r2);
        const aMag = GM / (r2 + soft2);
        let ax = (-aMag * p.x) / r, ay = (-aMag * p.y) / r;
        // Moon: tidal pull (direct minus the pull on the central mass).
        const dxm = mx - p.x, dym = my - p.y, dm = Math.pow(dxm * dxm + dym * dym + 400, 1.5);
        ax += (GMm * dxm) / dm - (GMm * mx) / Math.pow(Rm, 3);
        ay += (GMm * dym) / dm - (GMm * my) / Math.pow(Rm, 3);
        // Thrust, orbit-relative.
        const spd = Math.hypot(v.x, v.y) || 1;
        let tx = 0, ty = 0;
        if (env.held('ArrowUp')) { tx += v.x / spd; ty += v.y / spd; }
        if (env.held('ArrowDown')) { tx -= v.x / spd; ty -= v.y / spd; }
        if (env.held('ArrowRight')) { tx += p.x / r; ty += p.y / r; }
        if (env.held('ArrowLeft')) { tx -= p.x / r; ty -= p.y / r; }
        g.thrusting = tx !== 0 || ty !== 0;
        if (g.thrusting) {
          const l = Math.hypot(tx, ty); ax += (tx / l) * 115; ay += (ty / l) * 115;
          // Exhaust leaves the opposite way, carried with the probe.
          sp.add(cx + p.x, cy + p.y, rand() < 0.5 ? C.sodium : C.star, 1, 40, 0.45, v.x * 0.6 - (tx / l) * 120, v.y * 0.6 - (ty / l) * 120);
          g.burnT -= dt; if (g.burnT <= 0) { g.burnT = 0.14; env.sfx('burn'); }
        } else g.burnT = 0;
        // Drag from the accretion flow: an orbit left alone slowly decays, so
        // holding the lock takes small prograde touch-ups.
        ax -= v.x * DRAG; ay -= v.y * DRAG;
        v.x += ax * dt; v.y += ay * dt; p.x += v.x * dt; p.y += v.y * dt;

        // Gravitational-wave kicks: telegraphed by a ripple from the centre.
        g.nextKick -= dt;
        if (g.nextKick <= 0) { g.ripples.push({ r: 0, hit: false }); g.nextKick = rnd(3.4, 5.2) - sev * 0.3; }
        for (const rp of g.ripples) {
          rp.r += 250 * dt;
          if (!rp.hit && rp.r >= Math.hypot(p.x, p.y)) {
            rp.hit = true; g.kicks++;
            const ka = rand() * TAU, km = 16 + sev * 5;
            v.x += Math.cos(ka) * km; v.y += Math.sin(ka) * km;
            env.sfx('thud'); env.shake(4);
            rings.add(cx + p.x, cy + p.y, C.curator, 4, 34, 0.5, 2);
            fl.add('gravitational wave', cx + p.x, cy + p.y - 26, C.curator, 15);
          }
        }
        g.ripples = g.ripples.filter((rp) => rp.r < 420);

        // Walls.
        const nr = Math.hypot(p.x, p.y);
        const wall = (B, inner) => {
          const nx = p.x / nr, ny = p.y / nr;
          p.x = nx * B; p.y = ny * B;
          const vr = v.x * nx + v.y * ny;
          if ((inner && vr < 0) || (!inner && vr > 0)) { v.x -= vr * nx; v.y -= vr * ny; }
          if (g.cd <= 0) {
            g.cd = 0.8; g.breaches++; g.meter -= 0.12; env.sfx('miss'); env.shake(7);
            sp.add(cx + p.x, cy + p.y, inner ? C.halpha : gravity.color, 14, 140, 0.6);
            fl.add(inner ? 'accretion' : 'escape', cx + p.x, cy + p.y - 24, C.halpha);
          }
        };
        if (nr < Rin) wall(Rin, true); else if (nr > Rout) wall(Rout, false);

        // Orbital elements (Kepler; softening is tiny at these radii).
        const rr = Math.hypot(p.x, p.y), v2 = v.x * v.x + v.y * v.y;
        const E = v2 / 2 - GM / rr;
        const rv = p.x * v.x + p.y * v.y;
        const ex = ((v2 - GM / rr) * p.x - rv * v.x) / GM, ey = ((v2 - GM / rr) * p.y - rv * v.y) / GM;
        const e = Math.hypot(ex, ey);
        const a = E < 0 ? -GM / (2 * E) : Infinity;
        const rpe = a * (1 - e), rap = E < 0 ? a * (1 + e) : Infinity;
        g.el = { a, e, ex, ey, rpe, rap };
        const stable = rpe > R0 - band && rap < R0 + band;
        g.stable = stable;
        const dev = Math.max(R0 - rpe, rap - R0, 0);
        g.samples++; g.quality += clamp(1 - dev / 70, 0, 1);

        if (stable) { g.meter += dt / (5 + sev * 0.8); g.stableTime += dt; }
        else if (g.t > 1.5) g.meter -= dt * 0.025;

        // Guidance: which burn, and whether now is the moment.
        const atApo = rr > a * (1 + e * 0.75), atPeri = rr < a * (1 - e * 0.75);
        g.window = null;
        if (stable) g.hint = 'Orbit locked. Hold it';
        else if (rpe < R0 - band && (rap < R0 + band || R0 - rpe > rap - R0)) { g.hint = atApo ? 'Now: burn ↑ at the far point to lift the low side' : 'Low side too low: wait for the far point, then burn ↑'; if (atApo) g.window = 'far'; }
        else { g.hint = atPeri ? 'Now: burn ↓ at the close point to pull in the high side' : 'High side too high: wait for the close point, then burn ↓'; if (atPeri) g.window = 'close'; }
        if (stable && !g.wasStable) { env.sfx('lock'); rings.add(cx, cy, C.oiii, R0 - 4, R0 + 30, 0.8, 2); }
        g.wasStable = stable;

        g.trail.push({ x: p.x, y: p.y }); if (g.trail.length > 110) g.trail.shift();
        g.meter = clamp(g.meter, 0, 1);
        if (g.meter >= 1) { g.state = 'won'; }
        else if (g.meter <= 0) { g.state = 'lost'; g.reason = 'The orbit never settled. The probe drifted out of reach.'; }
      },
      accuracy() { return Math.round((g.quality / Math.max(1, g.samples)) * 100); },
      stats() { return [['Time locked', `${g.stableTime.toFixed(1)} s`], ['Breaches', g.breaches], ['Waves weathered', g.kicks]]; },
      flavorWin: 'A clean circle. The well has nothing left to pull on.',
      draw(ctx) {
        ctx.save();
        // Warped spacetime grid, fading toward the edges.
        const mxg = Math.cos(g.moonA) * Rm, myg = Math.sin(g.moonA) * Rm;
        const pts = GRID.map((q) => warp(q.x, q.y, mxg, myg));
        ctx.lineWidth = 1;
        const seg = (i, j) => {
          const a = pts[i], b = pts[j], d = Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
          const al = clamp(0.2 - d / 3200, 0, 0.2) * (d < 60 ? d / 60 : 1);
          if (al <= 0.005) return;
          ctx.strokeStyle = rgba(gravity.color, al);
          ctx.beginPath(); ctx.moveTo(cx + a[0], cy + a[1]); ctx.lineTo(cx + b[0], cy + b[1]); ctx.stroke();
        };
        for (let r = 0; r < 17; r++) for (let c = 0; c < 29; c++) {
          const i = r * 29 + c;
          if (c < 28) seg(i, i + 1);
          if (r < 16) seg(i, i + 29);
        }
        // Containment wall, accretion edge, target band.
        ctx.fillStyle = rgba(C.oiii, 0.07);
        ctx.beginPath(); ctx.arc(cx, cy, R0 + band, 0, TAU); ctx.arc(cx, cy, R0 - band, 0, TAU, true); ctx.fill();
        ctx.setLineDash([3, 6]); ctx.strokeStyle = rgba(C.oiii, 0.35); ctx.lineWidth = 1;
        for (const rr of [R0 - band, R0 + band]) { ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.stroke(); }
        ctx.setLineDash([]);
        ctx.strokeStyle = rgba(gravity.color, 0.55); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, Rout, 0, TAU); ctx.stroke();
        ctx.fillStyle = rgba(C.halpha, 0.05); ctx.strokeStyle = rgba(C.halpha, 0.45); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, Rin, 0, TAU); ctx.fill(); ctx.stroke();
        // Moon and its path.
        ctx.setLineDash([1, 7]); ctx.strokeStyle = rgba(C.star3, 0.5);
        ctx.beginPath(); ctx.arc(cx, cy, Rm, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        const mx = cx + Math.cos(g.moonA) * Rm, my = cy + Math.sin(g.moonA) * Rm;
        glow(ctx, mx, my, 26, C.star2, 0.18);
        ctx.fillStyle = '#8d877b'; ctx.beginPath(); ctx.arc(mx, my, 9, 0, TAU); ctx.fill();
        txt(ctx, 'moon', mx, my + 22, { size: 13, color: C.star3 });
        // Black hole: accretion glow and a turning disc.
        glow(ctx, cx, cy, 52, gravity.color, 0.35);
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = rgba(i === 1 ? C.sodium : gravity.color, 0.4 - i * 0.1); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(cx, cy, 30 + i * 7, 9 + i * 2, g.t * 0.25 + i, 0, TAU); ctx.stroke();
        }
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(C.star, 0.6); ctx.lineWidth = 1; ctx.stroke();
        // Ripples.
        for (const rp of g.ripples) {
          ctx.strokeStyle = rgba(C.curator, clamp(0.55 - rp.r / 800, 0, 0.55)); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, rp.r, 0, TAU); ctx.stroke();
        }
        // Predicted orbit.
        const el = g.el;
        if (el && el.a < 900 && el.e < 0.95) {
          const ang = Math.atan2(el.ey, el.ex);
          const b = el.a * Math.sqrt(1 - el.e * el.e);
          const ox = cx - Math.cos(ang) * el.a * el.e, oy = cy - Math.sin(ang) * el.a * el.e;
          const bad = el.rpe < Rin || el.rap > Rout;
          ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5;
          ctx.strokeStyle = g.stable ? rgba(C.oiii, 0.9) : bad ? rgba(C.halpha, 0.8) : rgba(C.sodium, 0.75);
          ctx.beginPath(); ctx.ellipse(ox, oy, el.a, b, ang, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
          // Close point and far point.
          const px = cx + Math.cos(ang) * el.rpe, py = cy + Math.sin(ang) * el.rpe;
          const qx = cx - Math.cos(ang) * el.rap, qy = cy - Math.sin(ang) * el.rap;
          for (const [x, y, l] of [[px, py, 'close'], [qx, qy, 'far']]) {
            const now = g.window === l;
            if (now) {
              const pulse = 0.5 + 0.5 * Math.sin(g.t * 12);
              glow(ctx, x, y, 26, C.sodium, 0.35 + 0.3 * pulse);
              ctx.strokeStyle = rgba(C.sodium, 0.9); ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.arc(x, y, 11 + pulse * 3, 0, TAU); ctx.stroke();
            }
            ctx.fillStyle = now ? C.sodium : C.star2;
            ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-3.5, -3.5, 7, 7); ctx.restore();
            txt(ctx, now ? `${l}: burn now` : l, x, y - 16, { size: 13, color: now ? C.sodium : C.star3, weight: now ? 500 : 400 });
          }
        }
        sp.draw(ctx);
        rings.draw(ctx);
        // Trail, probe, prograde arrow.
        ctx.strokeStyle = rgba(gravity.color, 0.5); ctx.lineWidth = 1.5; ctx.beginPath();
        g.trail.forEach((q, i) => (i ? ctx.lineTo(cx + q.x, cy + q.y) : ctx.moveTo(cx + q.x, cy + q.y)));
        ctx.stroke();
        const X = cx + p.x, Y = cy + p.y;
        glow(ctx, X, Y, 18, g.stable ? C.oiii : C.sodium, 0.45);
        ctx.fillStyle = g.stable ? C.oiii : C.sodium; ctx.beginPath(); ctx.arc(X, Y, 6, 0, TAU); ctx.fill();
        const vs = Math.hypot(v.x, v.y), ux = v.x / vs, uy = v.y / vs;
        ctx.strokeStyle = C.sodium; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(X, Y); ctx.lineTo(X + ux * 30, Y + uy * 30); ctx.stroke();
        if (g.thrusting) glow(ctx, X - ux * 10, Y - uy * 10, 12, C.star, 0.6);
        ctx.restore();
        fl.draw(ctx);
        txt(ctx, g.hint, W / 2, 114, { size: 16, color: g.stable ? C.oiii : C.star });
      },
    };
    return g;
  },
};

export default gravity;
