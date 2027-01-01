// src/components/game/minigames/testBots.js
//
// TEST ONLY (imported by handsOff.test.js and winnable.test.js, never by the
// game). A harness that runs a game headless, and one scripted player per game
// - ported from the prototype's balance bots
// (docs/superpowers/specs/2027-01-01-anomalies-prototype-bots/). The bots
// play like a decent human: they react on a delay and aim with noise. If a
// bot misses its threshold, fix the bot before touching a game's numbers.
import seedrandom from "seedrandom";

export const DT = 1 / 60;

function makeInput() {
  return { held: new Set(), tap: new Set(), mouse: { x: 640, y: 360 }, moved: false, down: false, clicks: [] };
}

function envFor(input) {
  return {
    held: (c) => input.held.has(c),
    tapped: (c) => input.tap.has(c),
    mouse: input.mouse,
    mouseMoved: () => input.moved,
    pointerDown: () => input.down,
    clicks: () => input.clicks.splice(0),
    wheel: () => 0,
    sfx() {},
    shake() {},
  };
}

// Run one game to its end (or `limit` seconds). `bot` may be null: hands-off.
export function runGame(game, sev, seed, bot = null, limit = 120) {
  const input = makeInput();
  const g = game.create(sev, envFor(input), seedrandom(seed));
  const mem = { sev, rand: seedrandom(`${seed}:bot`) };
  let t = 0;
  while (g.state === "play" && t < limit) {
    input.tap.clear();
    input.moved = false;
    if (bot) bot(g, input, t, mem);
    g.update(DT);
    t += DT;
  }
  return { state: g.state, t, g };
}

const gauss = (rand) => (rand() + rand() + rand() + rand() - 2) * 0.87;

// Gravity well: steer velocity toward the circular orbit at R0 (bot.mjs, 0.15 s reactions).
function gravity(g, s, t, mem) {
  const react = 0.15;
  mem.decided = (mem.decided ?? 0) - DT;
  if (mem.decided > 0 || !g.trail.length) return;
  mem.decided = react;
  s.held.clear();
  const p = g.trail.at(-1), prev = g.trail.at(-2) || p;
  const vx = (p.x - prev.x) / DT, vy = (p.y - prev.y) / DT, r = Math.hypot(p.x, p.y);
  const sgn = Math.sign(p.x * vy - p.y * vx) || 1;
  const tx = (-p.y / r) * sgn, ty = (p.x / r) * sgn, rx = p.x / r, ry = p.y / r;
  const vc = 150.6, k = 1.2;
  const ex = tx * vc - rx * k * (r - 128) - vx, ey = ty * vc - ry * k * (r - 128) - vy;
  if (Math.hypot(ex, ey) > 6) {
    const sp = Math.hypot(vx, vy) || 1, px = vx / sp, py = vy / sp;
    const along = ex * px + ey * py, radial = ex * rx + ey * ry;
    if (Math.abs(along) > 4) s.held.add(along > 0 ? "ArrowUp" : "ArrowDown");
    if (Math.abs(radial) > 4) s.held.add(radial > 0 ? "ArrowRight" : "ArrowLeft");
  }
}

// Pulsar glitch: press on the next visible pulse with 30 ms timing noise (hbot.mjs).
function pulsar(g, s, t, mem) {
  const sigma = 0.03;
  const toNext = (Math.PI - g.phi) / g.omega;
  if (!mem.plan && toNext < 0.35 && !g.upNull) mem.plan = t + toNext + gauss(mem.rand) * sigma + 0.012;
  if (mem.plan && t >= mem.plan) { s.tap.add("Space"); mem.plan = null; mem.cool = t + 0.2; }
  if (mem.cool && t < mem.cool) mem.plan = null;
}

// Einstein ring: follow the galaxy with the mouse, 0.25 s behind (hbot.mjs).
function lens(g, s, t, mem) {
  const lag = 0.25;
  (mem.hist ||= []).push({ t, x: g.s.x, y: g.s.y });
  while (mem.hist.length > 1 && mem.hist[1].t < t - lag) mem.hist.shift();
  const p = mem.hist[0];
  s.mouse.x = 640 + (p.x / 4) * 430;
  s.mouse.y = 386 + (p.y / 4) * 430;
  s.moved = true;
}

// Strange matter: every 0.25 s, spend a charge on a spore's landing cell, else
// the open cell most surrounded by strange matter (sbot.mjs).
function strange(g, s, t, mem) {
  const think = 0.25;
  if (!mem.pts) {
    mem.pts = [];
    for (let y = 150; y < 660; y += 4) for (let x = 380; x < 900; x += 4) {
      const c = g.cellAt(x, y);
      if (c >= 0 && !mem.pts[c]) mem.pts[c] = { x, y };
    }
  }
  mem.cool = (mem.cool ?? 0) - DT;
  if (mem.cool > 0 || g.charges < 1 || !g.snapshot) return;
  mem.cool = think;
  const cells = g.snapshot();
  let best = -1, bestScore = 0;
  for (const sp of g.spores) {
    const j = cells.indexOf(sp.to);
    if (j >= 0 && sp.to.type === 0) { best = j; bestScore = 99; }
  }
  if (best < 0) {
    cells.forEach((c, j) => {
      if (c.type !== 0) return;
      const k = c.n.filter((n) => cells[n].type === 1).length;
      if (!k) return;
      const sc = k + c.p / c.th;
      if (sc > bestScore) { bestScore = sc; best = j; }
    });
  }
  if (best >= 0 && mem.pts[best]) s.clicks.push(mem.pts[best]);
}

// Fast radio burst: 0.4 s after a burst appears, tune toward its DM and catch it (hbot.mjs).
function frb(g, s, t, mem) {
  const react = 0.4;
  s.held.clear();
  const vis = g.bursts.filter((b) => !b.done && !b.rfi && b.t0 < t && b.t0 > t - 4).sort((a, b) => a.t0 - b.t0);
  const c = vis[0];
  if (!c) { mem.seen = null; return; }
  if (mem.seen !== c) { mem.seen = c; mem.since = t; }
  if (t - mem.since < react) return;
  const tol = 46 - mem.sev * 5;
  const diff = c.dm - g.D;
  if (Math.abs(diff) < tol * 0.5) {
    if (mem.pressed !== c) { s.tap.add("Space"); mem.pressed = c; }
  } else s.held.add(diff > 0 ? "ArrowUp" : "ArrowDown");
}

// Cascade reaction: go to the core furthest from T = 1 and push it back, in
// short taps (a 0.05 s look), until it's within 0.04.
function cascade(g, s, t, mem) {
  mem.cool = (mem.cool ?? 0) - DT;
  if (mem.cool > 0) return;
  mem.cool = 0.05;
  s.held.clear();
  const cur = g.cores[g.focus];
  if (!mem.working || Math.abs(cur.T - 1) < 0.04) {
    let worst = g.focus, wd = -1;
    g.cores.forEach((c, i) => { const d = Math.abs(c.T - 1); if (d > wd) { wd = d; worst = i; } });
    mem.working = true;
    if (worst !== g.focus) { s.tap.add(worst > g.focus ? "ArrowRight" : "ArrowLeft"); return; }
  }
  const T = g.cores[g.focus].T;
  if (Math.abs(T - 1) >= 0.04) s.held.add(T < 1 ? "ArrowUp" : "ArrowDown");
  else mem.working = false;
}

// Structural realignment: grab the free node furthest from its rest spot, drag
// it there over 0.3 s, let go, pause 0.15 s, repeat.
function structural(g, s, t, mem) {
  if (mem.pause > 0) { mem.pause -= DT; return; }
  if (!mem.job) {
    let best = null, bd = 2;
    for (const n of g.nodes) {
      if (n.anchor) continue;
      const d = Math.hypot(n.x - n.tx, n.y - n.ty);
      if (d > bd) { bd = d; best = n; }
    }
    if (!best) return;
    mem.job = { n: best, fx: best.x, fy: best.y, k: 0 };
    Object.assign(s.mouse, { x: best.x, y: best.y });
    s.clicks.push({ x: best.x, y: best.y });
    s.down = true;
    return;
  }
  const j = mem.job;
  j.k = Math.min(1, j.k + DT / 0.3);
  s.mouse.x = j.fx + (j.n.tx - j.fx) * j.k;
  s.mouse.y = j.fy + (j.n.ty - j.fy) * j.k;
  s.moved = true;
  if (j.k >= 1) {
    if (j.settled) { s.down = false; mem.job = null; mem.pause = 0.15; }
    else j.settled = true;
  }
}

// Waveform collapse: every 0.15 s, steer the packet toward the target, widen
// when it is more than 2 states away, squeeze when close, and measure once
// P(target) passes 0.5.
function waveform(g, s, t, mem) {
  mem.cool = (mem.cool ?? 0) - DT;
  if (mem.cool > 0) return;
  mem.cool = 0.15;
  s.held.clear();
  const d = g.target - g.center;
  if (Math.abs(d) > 0.15) s.held.add(d > 0 ? "ArrowRight" : "ArrowLeft");
  if (Math.abs(d) > 2) s.held.add("ArrowDown");
  else if (Math.abs(d) < 0.8) s.held.add("ArrowUp");
  if (g.probs()[g.target] > 0.75 && t >= (mem.next ?? 0)) { s.tap.add("Space"); mem.next = t + 0.3; }
}

// Expansion containment: hold ↑ when the marker is below where the corridor
// centre will be 0.3 s ahead, ↓ when above.
function expansion(g, s) {
  s.held.clear();
  const ahead = g.center(g.elapsed + 0.3);
  const predicted = g.H + g.v * 0.3;
  s.held.add(predicted < ahead ? "ArrowUp" : "ArrowDown");
}

// Polarity balance: curve toward the node by the sign of cross(v, toNode)
// when the heading is more than 0.15 rad off, coast otherwise. A node inside
// the turning circle can't be reached by turning: coast until it is 2R away
// (or the wall is close), then come round for it.
function polarity(g, s, t, mem) {
  s.held.clear();
  const p = g.probe, n = g.nodePos, R = 44 + mem.sev * 5;
  const vx = Math.cos(p.th), vy = Math.sin(p.th);
  const tx = n.x - p.x, ty = n.y - p.y;
  if (mem.escape) {
    if (Math.hypot(tx, ty) < 2 * R && Math.hypot(p.x, p.y) < 150) return;
    mem.escape = false;
  }
  const ang = Math.atan2(vx * ty - vy * tx, vx * tx + vy * ty);
  if (Math.abs(ang) <= 0.15) return;
  const side = ang < 0 ? -1 : 1;
  // The turn centre sits R to that side of the heading (y down: right is (-vy, vx)).
  const ox = p.x - vy * R * side, oy = p.y + vx * R * side;
  if (Math.hypot(n.x - ox, n.y - oy) < R) { mem.escape = true; return; }
  s.held.add(side < 0 ? "ArrowLeft" : "ArrowRight");
}

export const BOTS = { gravity, pulsar, lens, strange, frb, cascade, structural, waveform, expansion, polarity };
