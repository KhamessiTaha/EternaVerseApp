// src/components/game/minigames/games/expansionContainment.js
//
// Expansion containment - real cosmic-expansion-history tracking, as a pure game.
//
// A cosmological anomaly is dragging the universe's expansion rate off its
// physical track. The scrolling corridor is the target expansion history H(t):
// it decelerates while matter dominates, then accelerates as dark energy takes
// over. Your marker is the actual expansion rate, steered with momentum:
// up injects dark energy (the marker curves up), down withdraws it and matter
// gravity pulls it down. The corridor moves, so you have to lead it.
// The marker red/blue-shifts with its rate of change (real Doppler).
//
// Spec: docs/superpowers/specs/2027-01-01-anomalies-design.md (rules kept;
// hands-off the marker falls out of the corridor and 3 breaches lose).
import { W, H, C, SERIF, TAU, clamp, txt, rgba, glow, makeFloaters, makeSparks, makeRings } from '../kit.js';

const G = 22;      // matter gravity (constant downward pull on expansion rate)
const CTRL = 95;   // dark-energy thrust authority
const RANGE = 120; // clamp on the expansion-rate axis (gauge units)
const PX_PER_SEC = 95;
const MAX_BREACHES = 3;
const BREACH_CD = 0.7;

const expansion = {
  id: 'expansion', sceneKey: 'ExpansionContainmentScene', title: 'Expansion containment', color: '#5b8dd9',
  goal: 'Keep the expansion rate inside the corridor.',
  controls: '↑ inject dark energy (accelerate)    ↓ withdraw (let gravity decelerate)',
  create(sev, env, rand = Math.random) {
    const corridorW = 74 - sev * 7;   // narrows with severity
    const wig = 0.55 + sev * 0.10;     // era swing frequency
    const amp = 34 + sev * 3;          // era swing amplitude
    const survival = 13 + sev;
    const cyMid = H / 2 + 24, yScale = (H * 0.30) / RANGE, markerX = W * 0.32;
    const mapY = (h) => cyMid - h * yScale;
    const fl = makeFloaters(), sp = makeSparks(rand), rings = makeRings();

    const g = {
      meter: 0, meterLabel: 'Cosmic time', state: 'play', t: 0,
      elapsed: 0, H: 0, v: 0, breaches: 0, breachCd: 0, samples: 0, inSum: 0, inCorridor: true, trail: [],
      // Target expansion rate at cosmic time tau: a slow era swing (matter
      // decel -> dark-energy accel) plus finer structure, in gauge units.
      center(tau) {
        const era = 26 * Math.sin(tau * 0.28 - 1.2);
        return era + amp * 0.6 * Math.sin(tau * wig) + amp * 0.5 * Math.sin(tau * wig * 1.7 + 1);
      },
      update(dt) {
        g.t += dt; g.elapsed += dt; fl.update(dt); sp.update(dt); rings.update(dt);
        if (g.breachCd > 0) g.breachCd -= dt;

        let u = 0;
        if (env.held('ArrowUp')) u += CTRL;
        if (env.held('ArrowDown')) u -= CTRL;
        g.v += (-G + u) * dt;
        g.H += g.v * dt;
        if (g.H > RANGE) { g.H = RANGE; g.v = 0; } else if (g.H < -RANGE) { g.H = -RANGE; g.v = 0; }

        const c = g.center(g.elapsed);
        const inside = Math.abs(g.H - c) <= corridorW / 2;
        if (inside && !g.inCorridor) env.sfx('tick');
        g.inCorridor = inside;
        if (!inside && g.breachCd <= 0) {
          g.breaches++; g.breachCd = BREACH_CD;
          env.sfx('miss'); env.shake(6);
          const y = mapY(g.H);
          fl.add('metric stress', markerX, y - 30, C.halpha);
          rings.add(markerX, y, C.halpha, 8, 60, 0.5, 2);
          sp.add(markerX, y, C.halpha, 10, 120, 0.6);
        }
        g.samples++; if (inside) g.inSum++;
        g.trail.push(g.H);
        if (g.trail.length > 90) g.trail.shift();

        g.meter = clamp(g.elapsed / survival, 0, 1);
        if (g.breaches >= MAX_BREACHES) { g.state = 'lost'; g.reason = 'Expansion tore off its track. Runaway metric distortion.'; }
        else if (g.elapsed >= survival) g.state = 'won';
      },
      accuracy() { return Math.round(clamp(g.inSum / Math.max(1, g.samples), 0, 1) * 100); },
      stats() {
        return [['History tracked', `${Math.min(g.elapsed, survival).toFixed(1)} of ${survival} s`], ['On track', `${g.accuracy()}%`], ['Breaches', `${g.breaches} of ${MAX_BREACHES}`]];
      },
      flavorWin: 'Expansion held to its history. The metric relaxed back onto ΛCDM.',
      draw(ctx) {
        const half = corridorW / 2;
        // The scrolling corridor: screen x maps to cosmic time around "now".
        const up = [], lo = [];
        for (let x = 0; x <= W; x += 8) {
          const cc = g.center(g.elapsed + (x - markerX) / PX_PER_SEC);
          up.push([x, mapY(cc + half)]); lo.push([x, mapY(cc - half)]);
        }
        ctx.fillStyle = rgba(expansion.color, 0.14);
        ctx.beginPath(); ctx.moveTo(up[0][0], up[0][1]);
        for (const [x, y] of up) ctx.lineTo(x, y);
        for (let i = lo.length - 1; i >= 0; i--) ctx.lineTo(lo[i][0], lo[i][1]);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(expansion.color, 0.5); ctx.lineWidth = 1;
        for (const edge of [up, lo]) {
          ctx.beginPath();
          edge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(expansion.color, 0.3); ctx.setLineDash([4, 6]);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 8) {
          const y = mapY(g.center(g.elapsed + (x - markerX) / PX_PER_SEC));
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke(); ctx.setLineDash([]);

        // "Now" line and the marker's recent path.
        ctx.fillStyle = rgba(C.star3, 0.35); ctx.fillRect(markerX, cyMid - H * 0.31, 1, H * 0.62);
        ctx.strokeStyle = rgba(C.star, 0.35); ctx.lineWidth = 2;
        ctx.beginPath();
        g.trail.forEach((h, i) => {
          const x = markerX - (g.trail.length - 1 - i) * (PX_PER_SEC / 60);
          if (i === 0) ctx.moveTo(x, mapY(h)); else ctx.lineTo(x, mapY(h));
        });
        ctx.stroke();

        // Marker: Doppler tint from its rate of change (fast expansion reddens).
        const my = mapY(g.H);
        const p = clamp(g.v / 120, -1, 1);
        const tint = g.inCorridor ? (p > 0.15 ? C.halpha : p < -0.15 ? C.hbeta : C.star) : C.halpha;
        glow(ctx, markerX, my, 26, g.inCorridor ? expansion.color : C.halpha, 0.45);
        ctx.fillStyle = tint; ctx.beginPath(); ctx.arc(markerX, my, 8, 0, TAU); ctx.fill();

        txt(ctx, `Breaches ${g.breaches} of ${MAX_BREACHES}`, W / 2, 124, { size: 15, color: g.breaches ? C.halpha : C.star3 });
        txt(ctx, 'The corridor moves. Lead it, do not chase it', W / 2, H - 70,
          { font: SERIF, size: 17, italic: true, color: C.star2 });
        sp.draw(ctx); rings.draw(ctx); fl.draw(ctx);
      },
    };
    g.H = g.center(0);
    return g;
  },
};

export default expansion;
