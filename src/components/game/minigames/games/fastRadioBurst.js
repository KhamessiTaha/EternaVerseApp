// src/components/game/minigames/games/fastRadioBurst.js
//
// Ported from the approved prototype (docs/superpowers/specs/2027-01-01-anomalies-prototype-games.js).
// Pure: no DOM at module scope, randomness only from the injected rand, so
// node can prove it can't be won hands-off (minigames/handsOff.test.js).
// Tuning numbers are the prototype's; change them only with the balance suites.
import { W, C, TAU, clamp, makeRnd, txt, rgba, glow, makeFloaters, makeCanvas } from '../kit.js';

// ---------------------------------------------------------------------------
// 5. Fast radio burst: de-dispersion
// ---------------------------------------------------------------------------
const frb = {
  id: 'frb', sceneKey: 'FastRadioBurstScene', title: 'Fast radio burst', color: '#ff9a76',
  goal: 'Straighten each sweep, then catch it before it scrolls away.',
  controls: '↑ ↓ or the mouse wheel to tune dispersion    Space to catch a straightened burst',
  create(sev, env, rand = Math.random) {
    const rnd = makeRnd(rand);
    const x0 = 150, y0 = 178, PW = 960, PH = 380, NC = 64, NT = 240, DTC = 1 / 60, SPAN = NT * DTC;
    const fTop = 1.6, fBot = 1.2;
    const fac = Array.from({ length: NC }, (_, c) => { const f = fTop - (c / (NC - 1)) * (fTop - fBot); return 1 / (f * f) - 1 / (fTop * fTop); });
    const delay = (c, dm) => 0.00415 * dm * fac[c];
    const noise = Array.from({ length: NC }, () => Float32Array.from({ length: 1024 }, () => -Math.log(1 - rand() * 0.999) * 0.22));
    const stripes = sev >= 3 ? Array.from({ length: sev - 1 }, () => (rand() * NC) | 0) : [];
    const tol = 46 - sev * 5;
    const fl = makeFloaters();
    let canvas = null, img = null;
    const g = {
      meter: 0.2, meterLabel: 'Signal captured', state: 'play', t: 0, D: 0, holdT: 0,
      bursts: [], nextBurst: 1.0, caught: 0, lost: 0, smeared: 0, fooled: 0, quality: 0,
      candidate() {
        let best = null;
        for (const b of g.bursts) if (!b.done && b.t0 > g.t - SPAN && b.t0 < g.t) if (!best || Math.abs(b.dm - g.D) < Math.abs(best.dm - g.D)) best = b;
        return best;
      },
      update(dt) {
        g.t += dt; fl.update(dt);
        const up = env.held('ArrowUp'), dn = env.held('ArrowDown');
        if (up || dn) { g.holdT += dt; const rate = 160 + Math.min(g.holdT, 1.2) * 520; g.D += (up ? 1 : -1) * rate * dt; } else g.holdT = 0;
        g.D -= env.wheel() * 0.9;
        g.D = clamp(g.D, 0, 2000);
        g.nextBurst -= dt;
        if (g.nextBurst <= 0) {
          g.nextBurst = rnd(2.3, 3.3) - sev * 0.15;
          g.bursts.push({ t0: g.t + 0.25, dm: rnd(250, 1750), amp: rnd(1.5, 2.1) - sev * 0.13, sc: rand() * TAU, snapped: false });
          if (sev >= 2 && rand() < 0.25 + sev * 0.08) g.bursts.push({ t0: g.t + rnd(0.6, 1.2), dm: 0, amp: 1.7, rfi: true, sc: 0 });
        }
        g.flashes = (g.flashes || []).filter((f) => (f.t += dt) < 0.5);
        const cand = g.candidate();
        for (const b of g.bursts) {
          if (!b.heard && b.t0 <= g.t) {
            // You hear the sweep as smeared as it looks: the chirp shortens as the dial closes in.
            b.heard = true;
            if (b.rfi) env.sfx('buzz'); else env.sfx('chirp', clamp(Math.abs(b.dm - g.D) / 2000, 0.03, 0.6));
          }
          const aligned = Math.abs(b.dm - g.D) <= tol;
          if (!b.rfi && aligned && !b.snapped && !b.done && b.t0 < g.t) { b.snapped = true; env.sfx('snap'); }
          if (!aligned) b.snapped = false;
        }
        if (env.tapped('Space')) {
          const b = cand;
          const bx = b ? x0 + PW - ((g.t - b.t0) / SPAN) * PW : W / 2;
          if (!b) { env.sfx('miss'); g.smeared++; g.meter -= 0.04; fl.add('nothing on screen', x0 + PW / 2, y0 - 16, C.halpha, 15); }
          else if (Math.abs(b.dm - g.D) <= tol) {
            b.done = true;
            if (b.rfi) { g.fooled++; g.meter -= 0.07; env.sfx('miss'); fl.add('interference, not a burst', bx, y0 - 16, C.halpha, 15); }
            else {
              const q = 1 - Math.abs(b.dm - g.D) / tol; g.caught++; g.quality += q; g.meter += 0.17 + 0.12 * q; env.sfx('hit');
              fl.add(q > 0.7 ? 'clean capture' : 'captured', bx, y0 - 16, C.oiii, 18);
              g.flashes.push({ x: bx, t: 0 });
              g.log = [{ dm: Math.round(b.dm), clean: q > 0.7 }, ...(g.log || [])].slice(0, 5);
            }
          } else { g.smeared++; g.meter -= 0.06; env.sfx('miss'); fl.add('still smeared', bx, y0 - 16, C.halpha, 15); }
        }
        for (const b of g.bursts) {
          if (!b.done && b.t0 < g.t - SPAN) {
            b.done = true;
            if (!b.rfi) { g.lost++; g.meter -= 0.11; fl.add('burst lost', x0 + 40, y0 - 16, C.halpha, 15); env.sfx('thud'); }
          }
        }
        g.bursts = g.bursts.filter((b) => b.t0 > g.t - SPAN - 3);
        g.meter = clamp(g.meter, 0, 1);
        if (g.meter >= 1) g.state = 'won';
        else if (g.meter <= 0) { g.state = 'lost'; g.reason = 'Too many bursts slipped past. The source went quiet.'; }
      },
      accuracy() { const n = g.caught + g.lost + g.smeared + g.fooled; return n ? Math.min(100, Math.round(((g.quality) / n) * 100 + (g.caught / n) * 20)) : 0; },
      stats() { return [['Bursts caught', g.caught], ['Lost', g.lost], ['Smeared or fooled', g.smeared + g.fooled]]; },
      flavorWin: 'Every burst straightened and caught. Somewhere out there, a magnetar is still shouting.',
      draw(ctx, now) {
        if (!canvas) {
          if (typeof document === 'undefined') return;
          canvas = makeCanvas(NT, NC);
          img = canvas.getContext('2d').createImageData(NT, NC);
        }
        const d = img.data;
        const live = g.bursts.filter((b) => b.t0 > g.t - SPAN - 2.5 && b.t0 < g.t + 2.5);
        for (let c = 0; c < NC; c++) {
          const nz = noise[c], stripe = stripes.includes(c) ? 0.9 + 0.3 * Math.sin(now * 3 + c) : 0;
          for (let col = 0; col < NT; col++) {
            const t = g.t - (NT - 1 - col) * DTC;
            let v = nz[((Math.floor(t / DTC) % 1024) + 1024) % 1024] + stripe * 0.6;
            let hot = 0;
            for (const b of live) {
              const res = delay(c, b.dm - g.D);
              const x = t - b.t0 - res;
              if (x > -0.08 && x < 0.08) {
                const scint = b.rfi ? 1 : 0.6 + 0.4 * Math.sin(c * 0.45 + b.sc);
                const e = b.amp * scint * Math.exp(-(x * x) / (2 * 0.013 * 0.013));
                v += e;
                if (!b.rfi && Math.abs(b.dm - g.D) <= tol) hot = Math.max(hot, e);
              }
            }
            const o = (c * NT + col) * 4;
            // Colour map: void -> deep blue -> hbeta -> starlight; straightened bursts go sodium.
            const k = clamp(v / 1.6, 0, 1);
            let R = 5 + k * 120 + k * k * 110, G = 6 + k * 150 + k * k * 76, B = 11 + k * 230;
            if (hot > 0.3) { const h = clamp(hot / 1.6, 0, 1); R = R * (1 - h) + 245 * h; G = G * (1 - h) + 186 * h; B = B * (1 - h) + 78 * h; }
            d[o] = Math.min(255, R); d[o + 1] = Math.min(255, G); d[o + 2] = Math.min(255, B); d[o + 3] = 255;
          }
        }
        canvas.getContext('2d').putImageData(img, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(canvas, x0, y0, PW, PH);
        ctx.strokeStyle = rgba(C.star3, 0.55); ctx.lineWidth = 1; ctx.strokeRect(x0 - 0.5, y0 - 0.5, PW + 1, PH + 1);
        // Capture flash: the caught burst's column lights up and fades.
        for (const f of g.flashes || []) {
          const k = f.t / 0.5, grd = ctx.createLinearGradient(f.x - 30, 0, f.x + 30, 0);
          grd.addColorStop(0, rgba(C.sodium, 0)); grd.addColorStop(0.5, rgba(C.sodium, 0.45 * (1 - k))); grd.addColorStop(1, rgba(C.sodium, 0));
          ctx.fillStyle = grd; ctx.fillRect(f.x - 30, y0, 60, PH);
        }
        ctx.restore();
        // Catch log: the dispersion of each burst you straightened, newest first.
        if (g.log && g.log.length) {
          txt(ctx, 'Caught', x0, y0 + PH + 66, { size: 13, color: C.star3, align: 'left' });
          g.log.forEach((e, i) => txt(ctx, `DM ${e.dm}${e.clean ? ', clean' : ''}`, x0 + 60 + i * 130, y0 + PH + 66, { size: 14, color: i ? C.star2 : C.sodium, align: 'left', alpha: 1 - i * 0.15 }));
        }
        txt(ctx, '1.6 GHz', x0 - 10, y0 + 6, { size: 13, color: C.star3, align: 'right' });
        txt(ctx, '1.2 GHz', x0 - 10, y0 + PH - 6, { size: 13, color: C.star3, align: 'right' });
        txt(ctx, 'frequency', x0 - 10, y0 + PH / 2, { size: 13, color: C.star3, align: 'right' });
        txt(ctx, '4 seconds ago', x0, y0 + PH + 14, { size: 13, color: C.star3, align: 'left' });
        txt(ctx, 'now', x0 + PW, y0 + PH + 14, { size: 13, color: C.star3, align: 'right' });
        // Dispersion dial.
        const dx = x0 + PW + 52, dTop = y0, dBot = y0 + PH;
        ctx.strokeStyle = C.line2; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(dx, dTop); ctx.lineTo(dx, dBot); ctx.stroke();
        for (let k = 0; k <= 4; k++) { const y = dBot - (k / 4) * PH; ctx.fillStyle = C.star3; ctx.fillRect(dx - 8, y, 5, 1); txt(ctx, `${k * 500}`, dx - 12, y, { size: 13, color: C.star3, align: 'right' }); }
        const my = dBot - (g.D / 2000) * PH;
        const cand = g.candidate();
        const good = cand && !cand.rfi && Math.abs(cand.dm - g.D) <= tol;
        glow(ctx, dx, my, 16, good ? C.sodium : frb.color, 0.6);
        ctx.fillStyle = good ? C.sodium : frb.color; ctx.fillRect(dx - 10, my - 2, 20, 4);
        txt(ctx, 'dispersion', dx, dTop - 16, { size: 13, color: C.star3 });
        txt(ctx, `DM ${Math.round(g.D)}`, dx + 16, my, { size: 15, color: good ? C.sodium : C.star, align: 'left', weight: 500 });
        txt(ctx, good ? 'Straight. Catch it: Space' : 'Tune until the sweep stands up straight',
          x0 + PW / 2, y0 + PH + 40, { size: 16, color: good ? C.sodium : C.star });
        fl.draw(ctx);
      },
    };
    return g;
  },
};

export default frb;
