// src/components/game/minigames/games/structuralRealignment.js
//
// Structural realignment - a mass-spring lattice, as a pure game.
//
// A structural anomaly has tangled a spacetime truss: nodes joined by springs
// (Hooke's law), knocked out of their rest shape. Drag the free nodes until
// every link is back at its rest length. A link glows green near rest, amber
// when stressed, red when badly stretched or compressed.
//
// The fix (spec: docs/superpowers/specs/2027-01-01-anomalies-design.md): the
// springs used to move every node between drags and untangled the lattice by
// themselves. Now only the held node moves; the springs just show stress, a
// dropped node stays put, and the time limit makes hands-off a loss.
import { W, H, C, SERIF, TAU, clamp, makeRnd, txt, rgba, glow, makeFloaters, makeSparks, makeRings } from '../kit.js';

const NODE_R = 11;
const GRAB_R = 28;
const WIN_STRESS = 9;     // mean |len - rest| (px) that counts as aligned
const HOLD_TO_WIN = 0.4;  // seconds it must stay aligned to lock
const LAND_R = 12;        // a node this close to its marker has landed

const structural = {
  id: 'structural', sceneKey: 'StructuralRealignmentScene', title: 'Structural realignment', color: '#7d8ba8',
  goal: 'Drag the nodes until every link turns green.',
  controls: 'Drag the free nodes with the mouse',
  create(sev, env, rand = Math.random) {
    const rnd = makeRnd(rand);
    const cx = W / 2, cy = H / 2 + 24, R = 128;
    const m = Math.min(7, 3 + sev);
    const timeLimit = 32 - sev * 2;
    const scramble = 45 + sev * 12;
    // Guidance ramp: low severity shows where every node belongs.
    const showGhosts = sev <= 3, showConnectors = sev <= 2;
    const fl = makeFloaters(), sp = makeSparks(rand), rings = makeRings();

    // A triangulated ring-and-hub truss; rest lengths come from the target.
    const target = [];
    for (let i = 0; i < m; i++) {
      const a = (i / m) * TAU - Math.PI / 2;
      target.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R });
    }
    target.push({ x: cx, y: cy });
    const hub = m, anchorA = 0, anchorB = Math.floor(m / 2);
    const nodes = target.map((t, i) => {
      const anchor = i === anchorA || i === anchorB;
      let x = t.x, y = t.y;
      if (!anchor) {
        const ang = rand() * TAU, mag = scramble * rnd(0.5, 1);
        x = clamp(cx + Math.cos(ang) * (R * 0.4) + Math.cos(ang) * mag, 120, W - 120);
        y = clamp(cy + Math.sin(ang) * (R * 0.4) + Math.sin(ang) * mag, 170, H - 90);
      }
      return { x, y, anchor, tx: t.x, ty: t.y };
    });
    const edges = [];
    const addEdge = (a, b) => edges.push({ a, b, rest: Math.hypot(target[a].x - target[b].x, target[a].y - target[b].y) });
    for (let i = 0; i < m; i++) { addEdge(i, (i + 1) % m); addEdge(i, hub); addEdge(i, (i + 2) % m); }
    const errOf = (e) => Math.abs(Math.hypot(nodes[e.b].x - nodes[e.a].x, nodes[e.b].y - nodes[e.a].y) - e.rest);

    const g = {
      meter: 1, meterLabel: 'Time remaining', state: 'play', t: 0,
      nodes, edges, drag: -1, stress: Infinity, alignedTime: 0, green: 0, wasAllGreen: false,
      update(dt) {
        g.t += dt; fl.update(dt); sp.update(dt); rings.update(dt);

        for (const c of env.clicks()) {
          let best = -1, bestD = GRAB_R;
          nodes.forEach((n, i) => {
            if (n.anchor) return;
            const d = Math.hypot(c.x - n.x, c.y - n.y);
            if (d < bestD) { bestD = d; best = i; }
          });
          if (best >= 0) { g.drag = best; env.sfx('tick'); }
        }
        if (g.drag >= 0 && !env.pointerDown()) {
          const n = nodes[g.drag];
          if (Math.hypot(n.x - n.tx, n.y - n.ty) < LAND_R) {
            env.sfx('snap'); rings.add(n.x, n.y, C.oiii, NODE_R, NODE_R + 26, 0.45, 2);
          }
          g.drag = -1;
        }
        if (g.drag >= 0) {
          const n = nodes[g.drag];
          n.x = clamp(env.mouse.x, 40, W - 40);
          n.y = clamp(env.mouse.y, 110, H - 60);
        }

        let sum = 0, green = 0;
        for (const e of edges) { const err = errOf(e); sum += err; if (err < 8) green++; }
        g.stress = sum / edges.length;
        g.green = green;
        const allGreen = green === edges.length;
        if (allGreen && !g.wasAllGreen) { env.sfx('lock'); sp.add(cx, cy, C.oiii, 20, 140, 0.8); }
        g.wasAllGreen = allGreen;

        if (g.stress < WIN_STRESS) g.alignedTime += dt; else g.alignedTime = 0;
        g.meter = clamp(1 - g.t / timeLimit, 0, 1);
        if (g.alignedTime >= HOLD_TO_WIN) g.state = 'won';
        else if (g.meter <= 0) { g.state = 'lost'; g.reason = 'The truss never found its rest shape. It collapsed under the strain.'; }
      },
      accuracy() {
        if (g.state !== 'won') return Math.round((g.green / edges.length) * 100);
        const par = timeLimit * 0.5;
        return Math.round(clamp(100 - Math.max(0, g.t - par) * 4, 0, 100));
      },
      stats() {
        return [['Links aligned', `${g.green} of ${edges.length}`], ['Time', `${g.t.toFixed(1)} s`]];
      },
      flavorWin: 'The lattice relaxed to its rest shape. The structure holds.',
      draw(ctx) {
        if (showGhosts) {
          for (const n of nodes) {
            if (n.anchor) continue;
            ctx.strokeStyle = rgba(C.sodium, 0.4); ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(n.tx, n.ty, NODE_R + 3, 0, TAU); ctx.stroke();
          }
        }
        if (showConnectors) {
          for (const n of nodes) {
            if (n.anchor) continue;
            const landed = Math.hypot(n.x - n.tx, n.y - n.ty) < LAND_R;
            ctx.strokeStyle = rgba(landed ? C.oiii : C.sodium, landed ? 0.55 : 0.3); ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(n.tx, n.ty); ctx.stroke();
          }
        }
        for (const e of edges) {
          const err = errOf(e), A = nodes[e.a], B = nodes[e.b];
          ctx.strokeStyle = rgba(err < 8 ? C.oiii : err < 34 ? C.sodium : C.halpha, 0.85); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        }
        nodes.forEach((n, i) => {
          const held = i === g.drag;
          if (held) glow(ctx, n.x, n.y, NODE_R + 18, structural.color, 0.5);
          ctx.fillStyle = n.anchor ? C.sodium : C.raised;
          ctx.beginPath(); ctx.arc(n.x, n.y, NODE_R, 0, TAU); ctx.fill();
          ctx.strokeStyle = n.anchor || held ? C.sodium : rgba(structural.color, 0.8); ctx.lineWidth = 2;
          ctx.stroke();
        });
        const pct = Math.round((g.green / edges.length) * 100);
        txt(ctx, `Links aligned ${g.green} of ${edges.length}`, W / 2, 124,
          { size: 15, color: pct === 100 ? C.oiii : pct > 60 ? C.sodium : C.star2 });
        txt(ctx, showGhosts ? 'Each free node belongs on a ringed marker' : 'No markers. Green is at rest, red is badly stressed',
          W / 2, H - 70, { font: SERIF, size: 17, italic: true, color: C.star2 });
        sp.draw(ctx); rings.draw(ctx); fl.draw(ctx);
      },
    };
    return g;
  },
};

export default structural;
