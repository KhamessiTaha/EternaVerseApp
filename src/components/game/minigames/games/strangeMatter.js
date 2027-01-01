// src/components/game/minigames/games/strangeMatter.js
//
// Ported from the approved prototype (docs/superpowers/specs/2027-01-01-anomalies-prototype-games.js).
// Pure: no DOM at module scope, randomness only from the injected rand, so
// node can prove it can't be won hands-off (minigames/handsOff.test.js).
// Tuning numbers are the prototype's; change them only with the balance suites.
import { W, H, C, TAU, clamp, makeRnd, txt, rgba, glow, makeFloaters, makeSparks, makeRings } from '../kit.js';

// ---------------------------------------------------------------------------
// 4. Strange matter (strangelet bloom) on a hex grid
// ---------------------------------------------------------------------------
const strange = {
  id: 'strange', sceneKey: 'StrangeMatterScene', title: 'Strange matter', color: '#e487e0',
  goal: 'Wall the bloom in completely before it touches the red edge.',
  controls: 'Click a cell to quench it (uses a charge; charges refill)',
  create(sev, env, rand = Math.random) {
    const rnd = makeRnd(rand);
    const cx = W / 2, cy = H / 2 + 36, RB = 7, S = 19;
    const cells = [], index = new Map();
    for (let q = -RB; q <= RB; q++) for (let r = -RB; r <= RB; r++) {
      const s = -q - r; if (Math.abs(s) > RB) continue;
      const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      index.set(`${q},${r}`, cells.length);
      cells.push({ q, r, dist, edge: dist === RB, x: cx + S * Math.sqrt(3) * (q + r / 2), y: cy + S * 1.5 * r, type: 0, p: 0, th: rnd(1, 1.7), ph: rand() * TAU, age: 0 });
    }
    const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    for (const c of cells) c.n = DIRS.map(([dq, dr]) => index.get(`${c.q + dq},${c.r + dr}`)).filter((i) => i !== undefined);
    const seeds = sev <= 4 ? [[0, 0]] : [[-2, 0], [2, -1]];
    const blob = [2, 3, 4, 5, 2][sev - 1];
    for (const [q, r] of seeds) {
      const grown = [cells[index.get(`${q},${r}`)]];
      grown[0].type = 1;
      while (grown.length < blob) {
        const from = grown[(rand() * grown.length) | 0];
        const open = from.n.map((j) => cells[j]).filter((c) => c.type === 0);
        if (open.length) { const c = open[(rand() * open.length) | 0]; c.type = 1; grown.push(c); }
      }
    }
    const rate = 0.4 + sev * 0.05, total = cells.length, calm = sev >= 5 ? 2.6 : 1.2;
    const fl = makeFloaters(), sp = makeSparks(rand), rings = makeRings();
    const g = {
      meter: 0, meterLabel: 'Front sealed', state: 'play', t: 0, charges: 4, maxCharges: 8,
      regen: 0, regenT: 0.56 - sev * 0.01, spores: [], nextSpore: rnd(4, 6), hover: -1, quenched: 0,
      collapse: 0, saved: 1, strangeFrac: 0,
      snapshot() { return cells; },
      cellAt(x, y) {
        const px = x - cx, py = y - cy;
        const qf = ((Math.sqrt(3) / 3) * px - py / 3) / S, rf = ((2 / 3) * py) / S, sf = -qf - rf;
        let q = Math.round(qf), r = Math.round(rf); const s = Math.round(sf);
        const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
        if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
        const i = index.get(`${q},${r}`); return i === undefined ? -1 : i;
      },
      update(dt) {
        g.t += dt; fl.update(dt); sp.update(dt); rings.update(dt);
        if (g.collapse > 0) {
          g.collapse += dt;
          if (rand() < dt * 30) { const s = cells.filter((c) => c.type === 1); if (s.length) { const c = s[(rand() * s.length) | 0]; sp.add(c.x, c.y, rand() < 0.5 ? strange.color : C.star, 3, 70, 0.9, 0, -40); } }
          if (g.collapse > 1.3) g.state = 'won';
          return;
        }
        g.hover = g.cellAt(env.mouse.x, env.mouse.y);
        g.regen += dt;
        if (g.regen >= g.regenT) { g.regen = 0; if (g.charges < g.maxCharges) g.charges++; }
        for (const ck of env.clicks()) {
          const i = g.cellAt(ck.x, ck.y);
          if (i < 0) continue;
          const c = cells[i];
          if (c.type !== 0) continue;
          if (g.charges < 1) { env.sfx('miss'); fl.add('no charge yet', c.x, c.y - 20, C.halpha, 15); continue; }
          c.type = 2; c.age = 0; g.charges--; g.quenched++; env.sfx('quench');
          rings.add(c.x, c.y, C.hbeta, 4, S * 1.8, 0.4, 2); sp.add(c.x, c.y, C.hbeta, 6, 60, 0.45);
        }
        if (g.t > calm) {
          for (const c of cells) {
            if (c.type !== 0) continue;
            let k = 0; for (const j of c.n) if (cells[j].type === 1) k++;
            if (k) { c.p += rate * k * dt; if (c.p >= c.th) { c.type = 1; c.age = 0; sp.add(c.x, c.y, strange.color, 3, 40, 0.4); } }
          }
          if (sev >= 3) {
            g.nextSpore -= dt;
            if (g.nextSpore <= 0) {
              g.nextSpore = rnd(6, 8) - (sev - 3) * 0.7;
              const front = cells.filter((c) => c.type === 1 && c.n.some((j) => cells[j].type === 0));
              if (front.length) {
                const from = front[(rand() * front.length) | 0];
                const far = cells.filter((c) => c.type === 0 && c.dist <= RB - 3 && Math.hypot(c.x - from.x, c.y - from.y) > S * 3 && Math.hypot(c.x - from.x, c.y - from.y) < S * 5.5);
                if (far.length) { const to = far[(rand() * far.length) | 0]; g.spores.push({ from, to, t: 0 }); env.sfx('spore'); }
              }
            }
          }
        }
        for (const sp of g.spores) {
          sp.t += dt / 1.6;
          if (sp.t >= 1 && !sp.done) {
            sp.done = true;
            if (sp.to.type === 0) { sp.to.type = 1; sp.to.age = 0; env.shake(3); fl.add('spore landed', sp.to.x, sp.to.y - 20, C.halpha, 15); }
            else fl.add('spore quenched', sp.to.x, sp.to.y - 20, C.oiii, 15);
          }
        }
        g.spores = g.spores.filter((s) => !s.done);
        for (const c of cells) c.age += dt;
        let open = 0, sealed = 0, nStrange = 0, edgeHit = false;
        for (const c of cells) {
          if (c.type !== 1) continue;
          nStrange++; if (c.edge) edgeHit = true;
          for (const j of c.n) { const t2 = cells[j].type; if (t2 === 0) open++; else if (t2 === 2) sealed++; }
        }
        g.meter = sealed + open ? sealed / (sealed + open) : 0;
        g.strangeFrac = nStrange / total;
        if (edgeHit) { g.state = 'lost'; g.reason = 'It reached the containment wall. Everything beyond is strange matter now.'; }
        else if (g.strangeFrac > 0.4) { g.state = 'lost'; g.reason = 'Too much converted. The bloom is feeding itself faster than you can wall it in.'; }
        else if (open === 0 && g.spores.length === 0 && g.t > calm) {
          g.collapse = 0.001; g.meter = 1; env.sfx('win');
          g.saved = cells.filter((c) => c.type !== 1).length / total;
        }
      },
      accuracy() { return Math.round(clamp((g.saved - 0.55) / 0.4, 0, 1) * 100); },
      stats() { const saved = g.state === 'won' ? g.saved : 1 - g.strangeFrac; return [['Matter saved', `${Math.round(saved * 100)}%`], ['Cells quenched', g.quenched]]; },
      flavorWin: 'Walled in and starved. The strangelet decays back into ordinary quarks.',
      draw(ctx, now) {
        const hex = (x, y, s) => { ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = (Math.PI / 3) * k + Math.PI / 6; k ? ctx.lineTo(x + s * Math.cos(a), y + s * Math.sin(a)) : ctx.moveTo(x + s * Math.cos(a), y + s * Math.sin(a)); } ctx.closePath(); };
        ctx.save();
        cells.forEach((c, i) => {
          const shrink = c.type === 1 ? (g.collapse > 0 ? 1 - clamp(g.collapse / 1.2, 0, 1) * 0.7 : 1) * (1 + 0.22 * Math.max(0, 1 - c.age * 5)) : 1;
          hex(c.x, c.y, (S - 1.2) * shrink);
          if (c.type === 1) {
            const fade = g.collapse > 0 ? clamp(1 - g.collapse / 1.1, 0, 1) : 1;
            const fl2 = 0.65 + 0.35 * Math.sin(now * 5 + c.ph);
            ctx.fillStyle = rgba(strange.color, (0.35 + 0.35 * fl2) * fade * Math.min(1, c.age * 4)); ctx.fill();
            ctx.strokeStyle = rgba(strange.color, 0.9 * fade); ctx.lineWidth = 1.2; ctx.stroke();
            hex(c.x, c.y, (S - 1.2) * 0.42 * shrink); ctx.fillStyle = rgba(C.star, 0.55 * fl2 * fade); ctx.fill();
          } else if (c.type === 2) {
            ctx.fillStyle = rgba(C.hbeta, 0.28 + 0.2 * Math.exp(-c.age * 3)); ctx.fill();
            ctx.strokeStyle = rgba(C.hbeta, 0.9); ctx.lineWidth = 1.5; ctx.stroke();
          } else {
            ctx.fillStyle = C.raised; ctx.fill();
            if (c.p > 0) { ctx.fillStyle = rgba(strange.color, 0.5 * clamp(c.p / c.th, 0, 1)); ctx.fill(); }
            ctx.strokeStyle = c.edge ? rgba(C.halpha, 0.45) : C.line2; ctx.lineWidth = 1; ctx.stroke();
          }
          if (i === g.hover && c.type === 0 && g.state === 'play') { hex(c.x, c.y, S - 1.2); ctx.strokeStyle = C.star; ctx.lineWidth = 2; ctx.stroke(); }
        });
        for (const sp of g.spores) {
          const mx = (sp.from.x + sp.to.x) / 2, my = (sp.from.y + sp.to.y) / 2 - 60;
          ctx.setLineDash([3, 5]); ctx.strokeStyle = rgba(strange.color, 0.6); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(sp.from.x, sp.from.y); ctx.quadraticCurveTo(mx, my, sp.to.x, sp.to.y); ctx.stroke(); ctx.setLineDash([]);
          const k = sp.t, bx = (1 - k) ** 2 * sp.from.x + 2 * (1 - k) * k * mx + k * k * sp.to.x, by = (1 - k) ** 2 * sp.from.y + 2 * (1 - k) * k * my + k * k * sp.to.y;
          glow(ctx, bx, by, 14, strange.color, 0.8);
          hex(sp.to.x, sp.to.y, S - 1.2); ctx.strokeStyle = rgba(C.halpha, 0.5 + 0.5 * Math.sin(now * 14)); ctx.lineWidth = 2; ctx.stroke();
        }
        sp.draw(ctx); rings.draw(ctx);
        ctx.restore();
        // Charges.
        const x0 = W / 2 - 315, y0 = cy;
        txt(ctx, 'Quench charges', x0, y0 - 40, { size: 13, color: C.star3, align: 'right' });
        for (let k = 0; k < g.maxCharges; k++) {
          ctx.save(); ctx.translate(x0 - 10 - (g.maxCharges - 1 - k) * 0, y0 - 14 + k * 0); ctx.restore();
          const yy = y0 - 18 + k * 18;
          ctx.save(); ctx.translate(x0 - 8, yy); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = k < g.charges ? C.hbeta : 'transparent'; ctx.strokeStyle = rgba(C.hbeta, 0.6); ctx.lineWidth = 1;
          ctx.fillRect(-5, -5, 10, 10); ctx.strokeRect(-5, -5, 10, 10); ctx.restore();
        }
        txt(ctx, `${Math.round(g.strangeFrac * 100)}% converted`, W / 2 + 315, y0, { size: 15, color: g.strangeFrac > 0.28 ? C.halpha : C.star2, align: 'left' });
        txt(ctx, 'the red ring is the wall', W / 2 + 315, y0 + 22, { size: 13, color: C.star3, align: 'left' });
        fl.draw(ctx);
      },
    };
    return g;
  },
};

export default strange;
