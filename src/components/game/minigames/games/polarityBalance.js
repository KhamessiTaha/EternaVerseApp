// src/components/game/minigames/games/polarityBalance.js
//
// Polarity balance - real Lorentz-force magnetic confinement, as a pure game.
//
// An electromagnetic anomaly has spat out a charged probe that moves at
// constant speed and won't stop. Your only tool is the containment field's
// polarity: a field perpendicular to the plane bends the probe into a
// cyclotron arc (F = qv x B, r = mv/qB). Left curves one way, right the
// other, neither lets it coast straight. Thread it through the flux nodes
// while the wall stays lethal; the probe can't brake, so plan every arc.
//
// Spec: docs/superpowers/specs/2027-01-01-anomalies-design.md (rules kept;
// hands-off the probe hits the wall and 3 breaches lose).
import { W, H, C, SERIF, TAU, clamp, txt, rgba, glow, makeFloaters, makeSparks, makeRings } from '../kit.js';

const NODE_R = 20;   // flux-node collection radius
const PROBE_R = 7;
const MAX_BREACHES = 3;
const BREACH_CD = 0.7;

const polarity = {
  id: 'polarity', sceneKey: 'PolarityBalanceScene', title: 'Polarity balance', color: '#4ec9e0',
  goal: 'Steer with the field and reach every flux node.',
  controls: '← field out (curve left)    → field in (curve right)    release to coast straight',
  create(sev, env, rand = Math.random) {
    const speed = 150 + sev * 15;          // px/s, constant
    const turnRadius = 44 + sev * 5;       // cyclotron radius
    const omega = speed / turnRadius;      // angular rate under field
    const nodesTarget = 4 + sev;
    const parTime = nodesTarget * 2.2;
    const cx = W / 2, cy = H / 2 + 24, rBound = Math.min(208, H / 2 - 70);
    const fl = makeFloaters(), sp = makeSparks(rand), rings = makeRings();

    const g = {
      meter: 0, meterLabel: 'Flux drained', state: 'play', t: 0,
      probe: { x: 0, y: 0, th: -Math.PI / 2 }, nodePos: { x: 0, y: 0 },
      collected: 0, breaches: 0, breachCd: 0, field: 0, trail: [],
      spawnNode() {
        const a = rand() * TAU;
        // Up to 0.8 R: some nodes hug the wall, making the approach genuinely risky.
        const rr = (0.25 + rand() * 0.55) * rBound;
        g.nodePos = { x: Math.cos(a) * rr, y: Math.sin(a) * rr };
      },
      update(dt) {
        g.t += dt; fl.update(dt); sp.update(dt); rings.update(dt);
        if (g.breachCd > 0) g.breachCd -= dt;
        const p = g.probe;

        // Lorentz steering: polarity sets the turn direction; none = straight.
        const left = env.held('ArrowLeft'), right = env.held('ArrowRight');
        g.field = left && !right ? -1 : right && !left ? 1 : 0;
        p.th += g.field * omega * dt;
        p.x += Math.cos(p.th) * speed * dt;
        p.y += Math.sin(p.th) * speed * dt;

        // Containment wall (lethal), reflected inward so one graze isn't a cascade.
        const r = Math.hypot(p.x, p.y);
        if (r > rBound - PROBE_R) {
          const ang = Math.atan2(p.y, p.x);
          if (g.breachCd <= 0) {
            g.breaches++; g.breachCd = BREACH_CD;
            env.sfx('miss'); env.shake(7);
            const wx = cx + Math.cos(ang) * rBound, wy = cy + Math.sin(ang) * rBound;
            fl.add('containment breach', wx, wy - 24, C.halpha);
            sp.add(wx, wy, C.halpha, 14, 150, 0.6);
          }
          p.x = Math.cos(ang) * (rBound - PROBE_R - 2);
          p.y = Math.sin(ang) * (rBound - PROBE_R - 2);
          p.th = ang + Math.PI + (rand() - 0.5) * 0.4; // head back inward
        }

        // Flux-node collection.
        if (Math.hypot(p.x - g.nodePos.x, p.y - g.nodePos.y) < NODE_R + PROBE_R) {
          g.collected++;
          const nx = cx + g.nodePos.x, ny = cy + g.nodePos.y;
          env.sfx(g.collected === nodesTarget - 1 ? 'milestone' : 'hit');
          fl.add('+flux', nx, ny - 26, C.oiii);
          rings.add(nx, ny, C.oiii, NODE_R, NODE_R + 40, 0.5, 2);
          sp.add(nx, ny, polarity.color, 12, 130, 0.6);
          if (g.collected < nodesTarget) g.spawnNode();
        }

        g.trail.push({ x: p.x, y: p.y });
        if (g.trail.length > 70) g.trail.shift();

        g.meter = clamp(g.collected / nodesTarget, 0, 1);
        if (g.collected >= nodesTarget) g.state = 'won';
        else if (g.breaches >= MAX_BREACHES) { g.state = 'lost'; g.reason = 'The probe escaped confinement. The magnetic reversal ran away.'; }
      },
      accuracy() {
        const late = Math.max(0, g.t - parTime);
        return Math.round(clamp(100 - g.breaches * 15 - late * 1.5, 0, 100));
      },
      stats() {
        return [['Flux nodes', `${g.collected} of ${nodesTarget}`], ['Time', `${g.t.toFixed(1)} s (par ${parTime.toFixed(0)} s)`], ['Breaches', `${g.breaches} of ${MAX_BREACHES}`]];
      },
      flavorWin: 'Flux drained. The field held and the polarity anomaly collapsed.',
      draw(ctx) {
        const p = g.probe, px = cx + p.x, py = cy + p.y;
        const near = Math.hypot(p.x, p.y) > rBound * 0.82;

        // Containment wall, glowing red when the probe is close to escaping.
        ctx.fillStyle = rgba(polarity.color, 0.03);
        ctx.beginPath(); ctx.arc(cx, cy, rBound, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(near ? C.halpha : polarity.color, near ? 0.9 : 0.5); ctx.lineWidth = 2;
        ctx.stroke();

        // Field lines: dots out of the page, crosses into it, faint when off.
        const fa = g.field ? 0.22 : 0.06;
        ctx.strokeStyle = rgba(C.hbeta, fa); ctx.fillStyle = rgba(C.hbeta, fa);
        for (let gy = -rBound + 30; gy < rBound; gy += 52) {
          for (let gx = -rBound + 30; gx < rBound; gx += 52) {
            if (Math.hypot(gx, gy) > rBound - 18) continue;
            const x = cx + gx, y = cy + gy;
            if (g.field > 0) {
              ctx.beginPath(); ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4); ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4); ctx.stroke();
            } else {
              ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU); ctx.fill();
            }
          }
        }

        // Node.
        if (g.state === 'play') {
          const nx = cx + g.nodePos.x, ny = cy + g.nodePos.y;
          glow(ctx, nx, ny, NODE_R + 14, C.oiii, 0.35 + 0.15 * Math.sin(g.t * 5));
          ctx.fillStyle = C.oiii; ctx.beginPath(); ctx.arc(nx, ny, NODE_R * 0.55, 0, TAU); ctx.fill();
        }

        // Trail traces the cyclotron arcs.
        ctx.strokeStyle = rgba(polarity.color, 0.55); ctx.lineWidth = 2;
        ctx.beginPath();
        g.trail.forEach((q, i) => (i ? ctx.lineTo(cx + q.x, cy + q.y) : ctx.moveTo(cx + q.x, cy + q.y)));
        ctx.stroke();
        glow(ctx, px, py, 18, polarity.color, 0.5);
        ctx.fillStyle = C.star; ctx.beginPath(); ctx.arc(px, py, PROBE_R, 0, TAU); ctx.fill();

        txt(ctx, `Nodes ${g.collected} of ${nodesTarget}     Breaches ${g.breaches} of ${MAX_BREACHES}`, W / 2, 124,
          { size: 15, color: g.breaches ? C.star2 : C.star3 });
        const label = g.field < 0 ? '⊙ Field out, curving left' : g.field > 0 ? '⊗ Field in, curving right' : 'No field, coasting straight';
        txt(ctx, label, cx, cy + rBound + 26, { size: 15, color: g.field ? C.hbeta : C.star3 });
        txt(ctx, 'The probe cannot brake. Plan every arc', W / 2, H - 56,
          { font: SERIF, size: 17, italic: true, color: C.star2 });
        sp.draw(ctx); rings.draw(ctx); fl.draw(ctx);
      },
    };
    g.spawnNode();
    return g;
  },
};

export default polarity;
