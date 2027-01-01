// src/components/game/minigames/games/cascadeReaction.js
//
// Cascade reaction - real thermonuclear-runaway management, as a pure game.
//
// A stellar anomaly is a row of fusion cores that have lost their thermostat.
// Each core sits at an UNSTABLE equilibrium: fusion power is ferociously
// temperature-sensitive (P ~ T^5 against T^4 cooling), so any excursion runs
// away - hotter, more fusion, detonation; cooler, fusion falters, quench.
// Fusion noise keeps knocking each core off balance. You can only work the
// FOCUSED core, so the game is attention scheduling.
//
// The fix (spec: docs/superpowers/specs/2027-01-01-anomalies-design.md): it
// used to be a survival clock an idle player often outlasted. Now a meter
// fills only while EVERY core is in the green band and drains otherwise, cores
// start displaced, and a breached core re-ignites just outside the band.
import { W, H, C, SERIF, TAU, clamp, makeRnd, txt, rgba, glow, makeFloaters, makeSparks, makeRings } from '../kit.js';

const N_EXP = 5;              // fusion power exponent (T^5) vs T^4 cooling
const DET = 2.0;              // detonation temperature (supernova breach)
const QUENCH = 0.35;          // quench temperature (core-collapse breach)
export const BAND = [0.82, 1.18]; // the stable green band around the ideal T = 1
const CTRL = 1.8;             // control authority per second
const NOISE = 0.13;           // fusion fluctuation amplitude
const MAX_BREACHES = 3;
// Tuned against handsOff.test.js and winnable.test.js.
const FILL_S = 9;             // seconds of all-in-band to fill from empty (+0.6 s per severity)
const DRAIN_PER_S = 0.03;     // drain while any core is out of band
const GRACE_S = 1.5;          // no drain while the player finds the keys

const cascade = {
  id: 'cascade', sceneKey: 'CascadeReactionScene', title: 'Cascade reaction', color: C.sodium,
  goal: 'Hold every core in the green band at once.',
  controls: '← → pick a core    ↑ ignite (hotter)    ↓ vent (cooler)',
  create(sev, env, rand = Math.random) {
    const rnd = makeRnd(rand);
    const randn = () => (rand() + rand() + rand() + rand() - 2) * 0.7; // ~gaussian, sd ~1
    const coolK = 0.34 + sev * 0.06;
    const n = Math.min(5, 2 + sev);
    const fillS = FILL_S + sev * 0.6;
    const net = (T) => coolK * (Math.pow(T, N_EXP) - Math.pow(T, 4));
    const fl = makeFloaters(), sp = makeSparks(rand), rings = makeRings();

    const spacing = Math.min(170, (W - 240) / n);
    const x0 = W / 2 - ((n - 1) / 2) * spacing;
    const starY = 238, trackTop = 290, trackH = 250, trackBot = trackTop + trackH;
    const tempToY = (T) => trackBot - ((T - QUENCH) / (DET - QUENCH)) * trackH;

    const g = {
      meter: 0.3, meterLabel: 'Core balance', state: 'play', t: 0,
      cores: Array.from({ length: n }, () => ({ T: 1 + (rand() < 0.5 ? -1 : 1) * rnd(0.07, 0.15), cd: 0 })),
      focus: 0, breaches: 0, samples: 0, inBandSum: 0, heldTime: 0, allIn: false,
      update(dt) {
        g.t += dt; fl.update(dt); sp.update(dt); rings.update(dt);
        if (env.tapped('ArrowLeft')) { g.focus = (g.focus - 1 + n) % n; env.sfx('tick'); }
        if (env.tapped('ArrowRight')) { g.focus = (g.focus + 1) % n; env.sfx('tick'); }

        let inBand = 0;
        g.cores.forEach((core, i) => {
          if (core.cd > 0) core.cd -= dt;
          let control = 0;
          if (i === g.focus) {
            if (env.held('ArrowUp')) control += CTRL;
            if (env.held('ArrowDown')) control -= CTRL;
          }
          core.T += (net(core.T) + control) * dt + NOISE * randn() * Math.sqrt(dt);
          if (core.T >= DET || core.T <= QUENCH) {
            const detonated = core.T >= DET;
            if (core.cd <= 0) {
              core.cd = 0.8; g.breaches++;
              env.sfx('miss'); env.shake(7);
              const x = x0 + i * spacing;
              sp.add(x, starY, detonated ? C.star : C.halpha, 16, 160, 0.7);
              rings.add(x, starY, C.halpha, 10, 70, 0.6, 2);
              fl.add(detonated ? 'detonation' : 'quenched', x, starY - 56, C.halpha);
            }
            // Re-ignite just outside the band: a fresh core is already running away.
            core.T = detonated ? BAND[1] + 0.04 : BAND[0] - 0.04;
          } else if (core.T >= BAND[0] && core.T <= BAND[1]) {
            inBand++;
          }
        });

        const all = inBand === n;
        if (all && !g.allIn) { env.sfx('lock'); rings.add(W / 2, trackTop + trackH / 2, C.oiii, 20, 160, 0.7, 2); }
        g.allIn = all;
        g.samples++; g.inBandSum += inBand / n;
        if (all) { g.meter += dt / fillS; g.heldTime += dt; }
        else if (g.t > GRACE_S) g.meter -= dt * DRAIN_PER_S;

        g.meter = clamp(g.meter, 0, 1);
        if (g.breaches >= MAX_BREACHES) { g.state = 'lost'; g.reason = 'A core crossed the runaway threshold and took the chain with it.'; }
        else if (g.meter >= 1) g.state = 'won';
        else if (g.meter <= 0) { g.state = 'lost'; g.reason = 'The cores never held together long enough. The cascade ran on.'; }
      },
      accuracy() { return Math.round(clamp(g.inBandSum / Math.max(1, g.samples), 0, 1) * 100); },
      stats() {
        return [['Cores', n], ['All in band', `${g.heldTime.toFixed(1)} s`], ['Breaches', `${g.breaches} of ${MAX_BREACHES}`]];
      },
      flavorWin: 'Every core held below runaway. The cascade never ignited.',
      draw(ctx) {
        // The core the eye should go to: nearest a breach, and not focused.
        let crit = -1, worst = 0.24;
        g.cores.forEach((c, i) => { const d = Math.abs(c.T - 1); if (d > worst) { worst = d; crit = i; } });

        g.cores.forEach((core, i) => {
          const x = x0 + i * spacing, T = core.T;
          const inBand = T >= BAND[0] && T <= BAND[1];
          const critical = T >= 1.6 || T <= 0.5;
          const state = inBand ? C.oiii : critical ? C.halpha : C.sodium;
          // Thermometer track, green band, detonation and quench caps.
          ctx.fillStyle = C.line2; ctx.fillRect(x - 3, trackTop, 6, trackH);
          const bt = tempToY(BAND[1]), bb = tempToY(BAND[0]);
          ctx.fillStyle = rgba(C.oiii, g.allIn ? 0.3 : 0.16); ctx.fillRect(x - 8, bt, 16, bb - bt);
          ctx.fillStyle = rgba(C.halpha, 0.7);
          ctx.fillRect(x - 11, tempToY(DET) - 1, 22, 2); ctx.fillRect(x - 11, tempToY(QUENCH) - 1, 22, 2);
          // Temperature tick.
          ctx.fillStyle = state; ctx.fillRect(x - 12, clamp(tempToY(T), trackTop, trackBot) - 1.5, 24, 3);
          txt(ctx, `${i + 1}`, x, trackBot + 18, { size: 14, color: C.star3 });
          // The star: size and colour from its temperature.
          const k = clamp((T - QUENCH) / (DET - QUENCH), 0, 1);
          const r = 9 + k * 28;
          const col = T <= 1 ? C.halpha : T < 1.4 ? C.sodium : C.star;
          glow(ctx, x, starY, r + 22, col, 0.35);
          if (i === crit && crit !== g.focus) glow(ctx, x, starY, r + 30, C.halpha, 0.2 + 0.25 * (0.5 + 0.5 * Math.sin(g.t * 9)));
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, starY, r, 0, TAU); ctx.fill();
          ctx.strokeStyle = rgba(state, inBand ? 0.5 : 0.95); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, starY, r + 8, 0, TAU); ctx.stroke();
        });

        // Focus bracket.
        const fx = x0 + g.focus * spacing;
        ctx.strokeStyle = rgba(C.sodium, 0.85); ctx.lineWidth = 2;
        ctx.strokeRect(fx - spacing / 2 + 8, starY - 60, spacing - 16, trackBot - starY + 92);

        txt(ctx, `Breaches ${g.breaches} of ${MAX_BREACHES}`, W / 2, 124, { size: 15, color: g.breaches ? C.halpha : C.star3 });
        txt(ctx, g.allIn ? 'Every core in band. Keep them there' : 'Unwatched cores run away on their own',
          W / 2, H - 76, { font: SERIF, size: 17, italic: true, color: g.allIn ? C.oiii : C.star2 });
        sp.draw(ctx); rings.draw(ctx); fl.draw(ctx);
      },
    };
    return g;
  },
};

export default cascade;
