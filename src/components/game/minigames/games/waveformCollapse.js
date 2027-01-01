// src/components/game/minigames/games/waveformCollapse.js
//
// Waveform collapse - real quantum measurement, as a pure game.
//
// A quantum anomaly has smeared a particle across five position eigenstates.
// Its wave packet is a Gaussian |psi|^2 over the lattice; measuring collapses
// it to one state at random, weighted by that probability. Squeezing the
// packet raises the target's odds, but Heisenberg couples width to momentum:
// a tighter packet drifts faster and is harder to hold on the target.
//
// The fix (spec: docs/superpowers/specs/2027-01-01-anomalies-design.md): it
// had no clock, so hands-off it never ended. Now coherence drains steadily,
// each successful collapse buys some back, and at zero the game is lost.
import { W, H, C, SERIF, clamp, txt, rgba, glow, makeFloaters, makeSparks, makeRings } from '../kit.js';

const N = 5;              // position eigenstates in the lattice
const W_MIN = 0.40;       // tightest packet (~92% peak, fastest drift)
const W_MAX = 1.30;       // widest packet (~32% peak, slowest drift)
const W_REF = 0.9;        // reference width for the uncertainty-speed coupling
const BASE_DRIFT = 1.05;  // slots/sec at reference width, severity 1
const SQUEEZE_RATE = 1.9; // width units/sec while holding up / down
const MEASURE_COOLDOWN = 0.22;
const MAX_MISSES = 4;     // probabilistic misses need variance slack vs a timing game
// Tuned against handsOff.test.js and winnable.test.js.
const COHERENCE_S = 16;   // seconds from full coherence to noise
const REFILL = 0.3;       // coherence back per successful collapse

const SPACING = 96, MAX_BAR_H = 230, BASE_Y = H / 2 + 120;

const waveform = {
  id: 'waveform', sceneKey: 'WaveformCollapseScene', title: 'Waveform collapse', color: C.oiii,
  goal: 'Collapse the packet into the gold target state before it decoheres.',
  controls: '← → steer    ↑ squeeze (riskier)    ↓ widen    Space measure',
  create(sev, env, rand = Math.random) {
    const target = 5 + sev;
    const startX = W / 2 - ((N - 1) / 2) * SPACING;
    const slotX = (i) => startX + i * SPACING;
    const fl = makeFloaters(), sp = makeSparks(rand), rings = makeRings();

    const g = {
      meter: 0, meterLabel: 'Collapses', state: 'play', t: 0,
      center: 1 + rand() * (N - 2), width: W_MAX, dir: rand() < 0.5 ? -1 : 1, target: 0,
      coherence: 1, collapses: 0, misses: 0, cooldown: 0, samples: [], flash: 0, lastHit: -1,
      // |psi|^2 over the lattice: a normalized Gaussian centred on g.center.
      probs() {
        const p = [];
        let sum = 0;
        for (let i = 0; i < N; i++) {
          const d = i - g.center;
          const v = Math.exp(-(d * d) / (2 * g.width * g.width));
          p.push(v); sum += v;
        }
        return p.map((v) => v / sum);
      },
      pickTarget() {
        // A new eigenstate to hit, never the one the packet is already sitting on.
        let t;
        do { t = Math.floor(rand() * N); } while (t === Math.round(g.center));
        return t;
      },
      measure() {
        g.cooldown = MEASURE_COOLDOWN;
        const p = g.probs();
        const pt = p[g.target];
        g.samples.push(pt);
        let roll = rand(), collapsed = N - 1;
        for (let i = 0; i < N; i++) { roll -= p[i]; if (roll <= 0) { collapsed = i; break; } }
        const x = slotX(collapsed), y = BASE_Y - MAX_BAR_H - 24;
        g.flash = 1; g.lastHit = collapsed;
        if (collapsed === g.target) {
          g.collapses++;
          g.coherence = Math.min(1, g.coherence + REFILL);
          env.sfx(g.collapses === target - 1 ? 'milestone' : 'hit');
          fl.add(`|${collapsed}⟩  ${Math.round(pt * 100)}%`, x, y, C.oiii);
          rings.add(x, BASE_Y - MAX_BAR_H / 2, C.oiii, 12, 90, 0.5, 2);
          sp.add(x, BASE_Y - pt * MAX_BAR_H, C.sodium, 12, 120, 0.6);
          if (g.collapses >= target) { g.state = 'won'; return; }
          g.target = g.pickTarget();
        } else {
          g.misses++;
          env.sfx('miss'); env.shake(5);
          fl.add(`|${collapsed}⟩  decohered`, x, y, C.halpha);
          sp.add(x, BASE_Y - 40, C.halpha, 10, 110, 0.6);
          // Measurement disturbs the system: the packet re-spreads and re-seeds.
          g.width = W_MAX;
          g.center = 1 + rand() * (N - 2);
          if (g.misses >= MAX_MISSES) { g.state = 'lost'; g.reason = 'Repeated bad measurements decohered the system into noise.'; }
        }
      },
      update(dt) {
        g.t += dt; fl.update(dt); sp.update(dt); rings.update(dt);
        g.flash = Math.max(0, g.flash - dt * 4);
        if (g.cooldown > 0) g.cooldown -= dt;

        // Squeeze / widen (Heisenberg: width sets both peak height AND drift speed).
        if (env.held('ArrowUp')) g.width = Math.max(W_MIN, g.width - SQUEEZE_RATE * dt);
        if (env.held('ArrowDown')) g.width = Math.min(W_MAX, g.width + SQUEEZE_RATE * dt);
        if (env.held('ArrowLeft')) g.dir = -1;
        if (env.held('ArrowRight')) g.dir = 1;

        const speed = BASE_DRIFT * (1 + sev * 0.16) * (W_REF / g.width);
        g.center += g.dir * speed * dt;
        // Reflect off the lattice walls (particle in a box).
        const lo = 0.15, hi = N - 1 - 0.15;
        if (g.center < lo) { g.center = lo; g.dir = 1; }
        else if (g.center > hi) { g.center = hi; g.dir = -1; }

        if (env.tapped('Space') && g.cooldown <= 0) g.measure();
        if (g.state !== 'play') { g.meter = clamp(g.collapses / target, 0, 1); return; }

        g.coherence = Math.max(0, g.coherence - dt / COHERENCE_S);
        g.meter = clamp(g.collapses / target, 0, 1);
        if (g.coherence <= 0) { g.state = 'lost'; g.reason = 'The superposition decohered into noise.'; }
      },
      accuracy() {
        if (!g.samples.length) return 0;
        return Math.round(clamp(g.samples.reduce((a, b) => a + b, 0) / g.samples.length, 0, 1) * 100);
      },
      stats() {
        return [['Collapsed', `${g.collapses} of ${target}`], ['Decoherences', `${g.misses} of ${MAX_MISSES}`], ['Coherence left', `${Math.round(g.coherence * 100)}%`]];
      },
      flavorWin: 'Wavefunction pinned to the target eigenstate. The superposition resolved.',
      draw(ctx) {
        const p = g.probs();
        const pt = p[g.target];
        const peak = Math.max(...p);

        // Target column: a gold frame that brightens as its odds rise.
        const tx = slotX(g.target);
        glow(ctx, tx, BASE_Y - MAX_BAR_H / 2, 120, C.sodium, 0.08 + pt * 0.18);
        ctx.strokeStyle = rgba(C.sodium, 0.3 + pt * 0.7); ctx.lineWidth = 2;
        ctx.strokeRect(tx - (SPACING - 14) / 2, BASE_Y - MAX_BAR_H, SPACING - 14, MAX_BAR_H);

        for (let i = 0; i < N; i++) {
          const x = slotX(i), h = p[i] * MAX_BAR_H, isT = i === g.target;
          ctx.fillStyle = rgba(isT ? C.sodium : C.oiii, isT ? 0.9 : 0.55);
          ctx.fillRect(x - (SPACING - 24) / 2, BASE_Y - h, SPACING - 24, h);
          if (g.flash > 0 && i === g.lastHit) {
            ctx.fillStyle = rgba(C.star, 0.5 * g.flash);
            ctx.fillRect(x - (SPACING - 24) / 2, BASE_Y - MAX_BAR_H, SPACING - 24, MAX_BAR_H);
          }
          txt(ctx, `|${i}⟩`, x, BASE_Y + 18, { size: 15, color: isT ? C.sodium : C.star3 });
        }
        ctx.fillStyle = C.line2; ctx.fillRect(startX - SPACING / 2, BASE_Y, SPACING * N, 1);

        // The smooth |psi|^2 envelope over the bars.
        ctx.strokeStyle = rgba(C.star, 0.45); ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let s = 0; s <= 120; s++) {
          const slot = (s / 120) * (N - 1), d = slot - g.center;
          const y = BASE_Y - Math.exp(-(d * d) / (2 * g.width * g.width)) * peak * MAX_BAR_H;
          if (s === 0) ctx.moveTo(slotX(slot), y); else ctx.lineTo(slotX(slot), y);
        }
        ctx.stroke();

        // Coherence: a thin bar that frays toward noise as it drains.
        const cw = 360, cx0 = W / 2 - cw / 2, cy = 168;
        const low = g.coherence < 0.3;
        ctx.fillStyle = C.line2; ctx.fillRect(cx0, cy, cw, 4);
        ctx.fillStyle = low ? C.halpha : C.oiii; ctx.fillRect(cx0, cy, cw * g.coherence, 4);
        if (low) {
          for (let i = 0; i < 14; i++) {
            const nx = cx0 + Math.random() * cw * Math.max(0.05, g.coherence);
            ctx.fillStyle = rgba(C.halpha, 0.5); ctx.fillRect(nx, cy - 3 + Math.random() * 10, 2, 2);
          }
        }
        txt(ctx, `Coherence ${Math.round(g.coherence * 100)}%`, W / 2, cy + 20, { size: 14, color: low ? C.halpha : C.star3 });

        txt(ctx, `Collapsed ${g.collapses} of ${target}     Decohered ${g.misses} of ${MAX_MISSES}`, W / 2, 124,
          { size: 15, color: g.misses ? C.star2 : C.star3 });
        txt(ctx, `P(target |${g.target}⟩) = ${Math.round(pt * 100)}%   width ${g.width.toFixed(2)}`, W / 2, BASE_Y + 52,
          { size: 15, color: pt > 0.6 ? C.oiii : pt > 0.35 ? C.sodium : C.star2 });
        txt(ctx, 'A tighter packet is likelier, but it drifts faster', W / 2, H - 70,
          { font: SERIF, size: 17, italic: true, color: C.star2 });
        sp.draw(ctx); rings.draw(ctx); fl.draw(ctx);
      },
    };
    g.target = g.pickTarget();
    return g;
  },
};

export default waveform;
