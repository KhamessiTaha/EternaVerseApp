// src/components/game/minigames/games/pulsarGlitch.js
//
// Ported from the approved prototype (docs/superpowers/specs/2027-01-01-anomalies-prototype-games.js).
// Pure: no DOM at module scope, randomness only from the injected rand, so
// node can prove it can't be won hands-off (minigames/handsOff.test.js).
// Tuning numbers are the prototype's; change them only with the balance suites.
import { W, H, C, SERIF, TAU, clamp, makeRnd, txt, rgba, glow, makeFloaters, makeSparks, makeRings } from '../kit.js';

// ---------------------------------------------------------------------------
// 2. Pulsar glitch
// ---------------------------------------------------------------------------
const pulsar = {
  id: 'pulsar', sceneKey: 'PulsarGlitchScene', title: 'Pulsar glitch', color: '#a9cbff',
  goal: 'Press as each beam crosses the dish. Staying silent costs you too.',
  controls: 'Space on each pulse, as the beam crosses your dish',
  create(sev, env, rand = Math.random) {
    const rnd = makeRnd(rand);
    const cx = W / 2, cy = H / 2 - 6, R = 186, dishA = -Math.PI / 2;
    const baseInterval = 0.92 - sev * 0.07;
    const fl = makeFloaters(), sp = makeSparks(rand), rings = makeRings();
    const dxp = cx + Math.cos(dishA) * R, dyp = cy + Math.sin(dishA) * R;
    const crackLines = () => Array.from({ length: 7 }, () => {
      let a = rand() * TAU, r = 10; const pts = [[cx + Math.cos(a) * r, cy + Math.sin(a) * r]];
      for (let k = 0; k < 5; k++) { a += rnd(-0.5, 0.5); r += rnd(12, 26); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      return pts;
    });
    const g = {
      cracks: null, toNext: 1,
      meter: 0.25, meterLabel: 'Phase lock', state: 'play', t: 0,
      omega: Math.PI / baseInterval, baseOmega: Math.PI / baseInterval,
      theta: dishA - Math.PI * 0.35, phi: 0, pulses: [], presses: [], upNull: false, preclaim: null,
      streak: 0, best: 0, perfect: 0, good: 0, missed: 0, offbeat: 0,
      nextGlitch: rnd(6.5, 9) - sev * 0.45, glitchFlash: 0, dishFlash: 0, glitches: 0,
      listen: 2.6,
      update(dt) {
        g.t += dt; fl.update(dt); sp.update(dt); rings.update(dt);
        g.dishFlash = Math.max(0, g.dishFlash - dt * 3); g.glitchFlash = Math.max(0, g.glitchFlash - dt * 1.5);
        const prevPhi = ((g.theta - dishA) % Math.PI + Math.PI) % Math.PI;
        g.theta += g.omega * dt;
        g.phi = ((g.theta - dishA) % Math.PI + Math.PI) % Math.PI;
        // Glitch recovery: part of the spin-up relaxes away.
        g.omega += (g.baseOmega - g.omega) * 0.08 * dt;
        if (g.phi < prevPhi) {
          const pulse = { t: g.t - g.phi / g.omega, isNull: g.upNull, claimed: false, judged: false };
          if (g.preclaim && !pulse.isNull) { pulse.claimed = true; pulse.judged = true; }
          g.preclaim = null;
          g.pulses.push(pulse);
          if (!pulse.isNull) { env.sfx('tick'); g.dishFlash = 1; }
          g.upNull = g.t > g.listen && sev >= 2 && !pulse.isNull && rand() < 0.05 + sev * 0.03;
        }
        const toNext = (Math.PI - g.phi) / g.omega;
        g.toNext = toNext;

        if (g.t > g.listen) {
          g.nextGlitch -= dt;
          if (g.nextGlitch <= 0) {
            g.omega *= 1 + rnd(0.07, 0.11 + sev * 0.02); g.baseOmega = g.baseOmega * 0.6 + g.omega * 0.4;
            g.nextGlitch = rnd(6, 8.5) - sev * 0.5; g.glitchFlash = 1; g.glitches++;
            env.sfx('glitch'); env.shake(5);
            g.cracks = crackLines(); sp.add(cx, cy, C.curator, 22, 220, 0.9);
            fl.add('starquake: the spin jumped', cx, cy + R * 0.5, C.curator, 18);
          }
        }

        const fillK = 1 - (sev - 1) * 0.07;
        if (env.tapped('Space')) {
          const last = [...g.pulses].reverse().find((q) => !q.judged || q.isNull);
          const lateErr = last && !last.claimed && g.t - last.t < 0.2 ? g.t - last.t : Infinity;
          let err, targetNull, mark;
          if (lateErr < toNext) { err = lateErr; targetNull = last.isNull; if (!last.isNull) { last.claimed = true; last.judged = true; } }
          else { err = toNext; targetNull = g.upNull; if (!targetNull && err <= 0.1) g.preclaim = true; }
          if (targetNull && err <= 0.12) { mark = 'miss'; fl.add('nothing there, it skipped', cx + 150, cy - R + 24, C.halpha, 16); }
          else if (err <= 0.035) mark = 'perfect';
          else if (err <= 0.08) mark = 'good';
          else mark = 'miss';
          if (mark === 'perfect') { g.perfect++; g.streak++; g.meter += 0.055 * fillK * (1 + Math.min(g.streak, 10) * 0.03); env.sfx('hit'); fl.add('perfect', cx + 150, cy - R + 24, C.oiii); rings.add(dxp, dyp, C.oiii, 8, 70, 0.55, 2.5); sp.add(dxp, dyp, C.oiii, 10, 120, 0.5); }
          else if (mark === 'good') { g.good++; g.streak++; g.meter += 0.035 * fillK; env.sfx('hit2'); fl.add('good', cx + 150, cy - R + 24, C.sodium); rings.add(dxp, dyp, C.sodium, 8, 50, 0.45, 2); }
          else { g.offbeat++; g.streak = 0; if (g.t > g.listen) g.meter -= 0.045; env.sfx('miss'); if (!targetNull) fl.add('off the beat', cx + 150, cy - R + 24, C.halpha); }
          if ((mark === 'perfect' || mark === 'good') && g.streak % 8 === 0) {
            env.sfx('milestone'); rings.add(cx, cy, C.oiii, 20, R + 40, 0.9, 2);
            fl.add(`${g.streak} in a row`, cx, cy + 64, C.oiii, 22);
          }
          g.best = Math.max(g.best, g.streak);
          g.presses.push({ t: g.t, mark });
        }
        for (const q of g.pulses) {
          if (!q.judged && !q.isNull && g.t - q.t > 0.14) {
            q.judged = true;
            if (g.t > g.listen) { g.missed++; g.streak = 0; g.meter -= 0.05; fl.add('missed pulse', cx + 150, cy - R + 24, C.halpha, 16); }
          }
          if (q.isNull && g.t - q.t > 0.14) q.judged = true;
        }
        while (g.pulses.length > 30) g.pulses.shift();
        while (g.presses.length > 30) g.presses.shift();
        g.meter = clamp(g.meter, 0, 1);
        if (g.meter >= 1) g.state = 'won';
        else if (g.meter <= 0) { g.state = 'lost'; g.reason = 'The lock slipped. The pulsar spun out of phase with the dish.'; }
      },
      accuracy() { const tot = g.perfect + g.good + g.missed + g.offbeat; return tot ? Math.round(((g.perfect + g.good * 0.6) / tot) * 100) : 0; },
      stats() { return [['Perfect', g.perfect], ['Good', g.good], ['Missed or off the beat', g.missed + g.offbeat], ['Longest lock', g.best], ['Glitches ridden', g.glitches]]; },
      flavorWin: 'Phase-locked. Every pulse lands on the dish like a heartbeat.',
      draw(ctx, now) {
        ctx.save();
        // Dish track and dish.
        ctx.strokeStyle = rgba(C.star3, 0.25); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
        const dx = cx + Math.cos(dishA) * R, dy = cy + Math.sin(dishA) * R;
        ctx.strokeStyle = rgba(pulsar.color, 0.35 + g.dishFlash * 0.65); ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx, cy, R, dishA - 0.09, dishA + 0.09); ctx.stroke();
        glow(ctx, dx, dy, 40, pulsar.color, 0.15 + g.dishFlash * 0.5);
        ctx.fillStyle = C.star2;
        ctx.beginPath(); ctx.moveTo(dx - 10, dy - 24); ctx.lineTo(dx + 10, dy - 24); ctx.lineTo(dx, dy - 10); ctx.closePath(); ctx.fill();
        txt(ctx, 'your dish', dx, dy - 36, { size: 13, color: C.star3 });
        // Approach cue: two brackets close on the dish as the beam nears. Fades out with severity.
        const cueA = [1, 0.8, 0.5, 0.18, 0][sev - 1] * (g.upNull ? 0.25 : 1);
        const lead = 0.45;
        if (cueA > 0 && g.toNext < lead) {
          const k = g.toNext / lead, spread = 0.09 + k * 0.5;
          ctx.strokeStyle = rgba(pulsar.color, cueA * (1 - k) * 0.9); ctx.lineWidth = 3;
          for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx, cy, R, dishA + s * spread - 0.04, dishA + s * spread + 0.04); ctx.stroke(); }
        }
        // Beams. A coming null pulse arrives almost dark.
        const vis = sev >= 4 ? 0.42 + 0.2 * Math.sin(now * 23) * Math.sin(now * 7) : 1;
        for (let k = 0; k < 2; k++) {
          const a = g.theta + k * Math.PI;
          const rel = ((a - dishA) % TAU + TAU) % TAU;
          const approaching = rel > TAU - 1.2 || rel < 0.1;
          const dim = approaching && g.upNull ? 0.12 : 1;
          const BL = R + 56, grd = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * BL, cy + Math.sin(a) * BL);
          grd.addColorStop(0, rgba(pulsar.color, 0.75 * vis * dim)); grd.addColorStop(1, rgba(pulsar.color, 0));
          ctx.fillStyle = grd; ctx.beginPath(); ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, BL, a - 0.11, a + 0.11); ctx.closePath(); ctx.fill();
        }
        // Magnetosphere loops turning with the star.
        ctx.strokeStyle = rgba(pulsar.color, 0.18); ctx.lineWidth = 1;
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath(); ctx.ellipse(cx, cy, 20 + i * 14, 8 + i * 5, g.theta + Math.PI / 2, 0, TAU); ctx.stroke();
        }
        glow(ctx, cx, cy, 44 + g.dishFlash * 10, pulsar.color, 0.5);
        ctx.fillStyle = C.star; ctx.beginPath(); ctx.arc(cx, cy, 8, 0, TAU); ctx.fill();
        if (g.glitchFlash > 0) {
          ctx.fillStyle = rgba(C.curator, g.glitchFlash * 0.12); ctx.fillRect(0, 0, W, H);
          if (g.cracks) {
            ctx.strokeStyle = rgba(C.curator, g.glitchFlash * 0.9); ctx.lineWidth = 1.5;
            for (const pts of g.cracks) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
          }
        }
        sp.draw(ctx); rings.draw(ctx);
        ctx.restore();
        // Readouts.
        txt(ctx, `Pulse every ${(Math.PI / g.omega).toFixed(2)} s`, cx - R - 70, cy, { size: 15, color: C.star2, align: 'right' });
        if (g.streak > 1) txt(ctx, `Lock ${g.streak}`, cx + R + 70, cy, { size: 20, color: C.oiii, align: 'left', weight: 500 });
        if (g.t < g.listen) txt(ctx, 'Listen for the rhythm', cx, cy + 60, { size: 18, color: C.star, font: SERIF, italic: true, alpha: 0.9 });
        fl.draw(ctx);
        // Pulse profile strip: spikes are pulses, marks below are your presses.
        const sx = W / 2 - 360, sw = 720, sy = H - 104, span = 3;
        ctx.strokeStyle = rgba(C.star3, 0.4); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + sw, sy); ctx.stroke();
        ctx.strokeStyle = rgba(pulsar.color, sev >= 5 ? 0.5 : 0.85); ctx.lineWidth = 1.5; ctx.beginPath();
        for (let i = 0; i <= 240; i++) {
          const tt = g.t - span + (i / 240) * span;
          let y = 0;
          for (const q of g.pulses) if (!q.isNull) y += Math.exp(-((tt - q.t) ** 2) / (2 * 0.012 ** 2));
          const x = sx + (i / 240) * sw;
          i ? ctx.lineTo(x, sy - y * 34) : ctx.moveTo(x, sy - y * 34);
        }
        ctx.stroke();
        for (const pr of g.presses) {
          const x = sx + ((pr.t - (g.t - span)) / span) * sw;
          if (x < sx) continue;
          ctx.fillStyle = pr.mark === 'perfect' ? C.oiii : pr.mark === 'good' ? C.sodium : C.halpha;
          ctx.fillRect(x - 1.5, sy + 6, 3, 12);
        }
        txt(ctx, 'pulses', sx - 14, sy - 14, { size: 13, color: C.star3, align: 'right' });
        txt(ctx, 'your presses', sx - 14, sy + 12, { size: 13, color: C.star3, align: 'right' });
      },
    };
    return g;
  },
};

export default pulsar;
