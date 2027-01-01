// src/components/game/lore/derelictInterior.js
//
// Inside a derelict: a dark cross-section of the hulk, flown in an EVA suit.
// Your headlamp follows the mouse; rooms you've been through stay dimly lit.
// Three terminals hold the crew's logs, crates hold salvage, and the black box
// waits on the bridge. It's heavy, so carrying it out is the real run.
// Air drains the whole time; breaches pull at you and drink it faster; arcing
// conduits and drifting debris wear down your suit. Run out of either and
// the tether hauls you back: you keep the crates and the logs, not the box.
// Going AFK gains nothing.
//
// A pure module with the minigame contract (minigames/games/*.js), hosted by
// scenes/DerelictScene.js. No DOM at module scope, so node runs it.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
import { W, H, TAU, C, SERIF, clamp, makeRnd, txt, rgba, glow, makeSparks, makeFloaters, makeCanvas } from "../minigames/kit.js";

export const MAX_SPEED = 260;
export const CARRY_SLOW = 0.7;
const THRUST = 560;
const DRAG = 1.8;
const R = 12; // the drone's radius
const REACH = 52; // how close Space works
const LAMP_R = 380;
const LAMP_HALF = 0.55;
const BREACH_PULL = 340;
const ARC_HIT = 0.2;
const DEBRIS_HIT = 0.08;
const GRACE = 0.9;

const ROOM_TYPES = [
  ["quarters", "Crew quarters"], ["cargo", "Cargo hold"], ["engine", "Engine room"], ["lab", "Laboratory"],
  ["galley", "Galley"], ["chapel", "Chapel"], ["archive", "Archive"], ["medbay", "Medical bay"],
];

export function insideAny(rects, x, y) {
  for (const r of rects) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
  return false;
}

// The drone fits where every point on its rim is inside the ship.
const RIM = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * TAU) * R, Math.sin((i / 8) * TAU) * R]);
const fits = (rects, x, y) => RIM.every(([dx, dy]) => insideAny(rects, x + dx, y + dy));

const inRoom = (room, x, y, m = 0) => x >= room.x + m && x <= room.x + room.w - m && y >= room.y + m && y <= room.y + room.h - m;

/** The hulk's floor plan, from `rand` alone: a chain of rooms plus side rooms. */
export function buildLayout(rand, sev = 2) {
  const rnd = makeRnd(rand);
  const mainCount = 5 + (rand() < 0.5 ? 1 : 0);
  const types = [...ROOM_TYPES];
  for (let i = types.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [types[i], types[j]] = [types[j], types[i]];
  }
  const rooms = [];
  const corridors = [];
  let x = 0;
  let prevCy = 0;
  for (let i = 0; i < mainCount; i++) {
    const airlock = i === 0;
    const bridge = i === mainCount - 1;
    const [type, label] = airlock ? ["airlock", "Airlock"] : bridge ? ["bridge", "Bridge"] : types.pop();
    const w = Math.round(airlock ? 200 : bridge ? 380 : rnd(300, 420));
    const h = Math.round(airlock ? 190 : rnd(220, 300));
    const cy = airlock ? 0 : Math.round(rnd(-50, 50));
    if (i > 0) {
      const gap = Math.round(rnd(90, 150));
      const ccy = Math.round((prevCy + cy) / 2);
      corridors.push({ x: x - 10, y: ccy - 45, w: gap + 20, h: 90 });
      x += gap;
    }
    rooms.push({ x, y: cy - Math.round(h / 2), w, h, type, label });
    x += w;
    prevCy = cy;
  }

  // Side rooms, off the middle of the chain, above or below by a shaft.
  const sideCount = mainCount === 5 ? 2 : 1 + (sev >= 4 && rand() < 0.5 ? 1 : 0);
  const hosts = [];
  for (let i = 1; i < mainCount - 1; i++) hosts.push(i);
  for (let s = 0; s < sideCount && hosts.length; s++) {
    const hi = hosts.splice(Math.floor(rand() * hosts.length), 1)[0];
    const host = rooms[hi];
    const up = rand() < 0.5;
    const sx = Math.round(host.x + host.w / 2 + rnd(-40, 40));
    const [type, label] = types.pop();
    const sw = Math.round(rnd(260, 320));
    const sh = Math.round(rnd(190, 230));
    const shaftY = up ? host.y - 120 : host.y + host.h - 10;
    corridors.push({ x: sx - 45, y: shaftY, w: 90, h: 130, shaft: true });
    const ry = up ? shaftY - sh + 10 : shaftY + 120;
    rooms.push({ x: sx - Math.round(sw / 2), y: ry, w: sw, h: sh, type, label, side: true, host: hi, up });
    host.shaft = up ? -1 : 1;
  }

  const rects = [...rooms, ...corridors];
  const minX = Math.min(...rects.map((r) => r.x));
  const maxX = Math.max(...rects.map((r) => r.x + r.w));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxY = Math.max(...rects.map((r) => r.y + r.h));
  return { rooms, corridors, rects, mainCount, bounds: { minX, maxX, minY, maxY } };
}

function placeItems(layout, rand) {
  const rnd = makeRnd(rand);
  const { rooms, mainCount } = layout;
  const spot = (room, m = 44) => ({ x: Math.round(rnd(room.x + m, room.x + room.w - m)), y: Math.round(rnd(room.y + m, room.y + room.h - m)) });
  const inner = rooms.map((_, i) => i).filter((i) => i !== 0 && i !== mainCount - 1);
  const pool = [...inner];
  const terminals = [];
  for (let k = 0; k < 3; k++) {
    const ri = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    const room = rooms[ri];
    terminals.push({ x: Math.round(room.x + room.w / 2 + rnd(-room.w * 0.25, room.w * 0.25)), y: room.y + room.h - 40, room: ri, log: k, read: false });
  }
  const crateCount = 4 + (rand() < 0.5 ? 1 : 0);
  const crates = [];
  for (let k = 0; k < crateCount; k++) {
    const ri = inner[Math.floor(rand() * inner.length)];
    crates.push({ ...spot(rooms[ri]), room: ri, taken: false });
  }
  const bridge = rooms[mainCount - 1];
  const box = { x: bridge.x + bridge.w - 80, y: Math.round(bridge.y + bridge.h / 2), carried: false };
  return { terminals, crates, box };
}

function placeHazards(layout, rand, sev) {
  const rnd = makeRnd(rand);
  const { rooms, corridors, mainCount } = layout;
  const middles = rooms.map((r, i) => i).filter((i) => i > 0 && i < mainCount - 1);
  const breaches = [];
  const bCount = sev >= 4 ? 2 : 1;
  const bPool = [...middles];
  for (let k = 0; k < bCount && bPool.length; k++) {
    const room = rooms[bPool.splice(Math.floor(rand() * bPool.length), 1)[0]];
    // Breach the wall that has no shaft in it.
    const side = room.shaft ? -room.shaft : rand() < 0.5 ? -1 : 1;
    breaches.push({ x: Math.round(rnd(room.x + 70, room.x + room.w - 70)), y: side < 0 ? room.y : room.y + room.h, side, room, radius: 170 });
  }
  const arcs = [];
  const halls = corridors.filter((c) => !c.shaft);
  const aCount = Math.min(halls.length, sev >= 2 ? 2 : 1);
  const aPool = [...halls];
  for (let k = 0; k < aCount; k++) {
    const c = aPool.splice(Math.floor(rand() * aPool.length), 1)[0];
    arcs.push({ x: Math.round(c.x + c.w / 2), y1: c.y, y2: c.y + c.h, period: 2.6 - sev * 0.1, on: 1.0, phase: rnd(0, 2.6) });
  }
  const debris = [];
  const dCount = 1 + Math.floor(sev / 2);
  for (let k = 0; k < dCount; k++) {
    const room = rooms[middles[Math.floor(rand() * middles.length)]];
    const a = rand() * TAU;
    const s = rnd(30, 55) + sev * 5;
    debris.push({ x: room.x + room.w / 2, y: room.y + room.h / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: 16, spin: rnd(-1, 1), rot: 0, room });
  }
  return { breaches, arcs, debris };
}

const arcOn = (arc, t) => ((t + arc.phase) % arc.period) < arc.on;
const arcWarn = (arc, t) => { const k = (t + arc.phase) % arc.period; return k > arc.period - 0.35; };

/**
 * The game definition for one wreck. lore = derelictLore(...) (the ship's
 * name, logs, black box).
 */
export function makeDerelictGame(lore) {
  return {
    id: "derelict",
    sceneKey: "DerelictScene",
    title: `Aboard ${lore.shipName}`,
    color: C.sodium,
    goal: "Read what they left. Take what's useful. Bring the black box home.",
    controls: "Arrows to fly    Mouse aims the lamp    Space to read, take, or leave at the airlock",
    create(sev, env, rand) {
      return createInterior(lore, sev, env, rand);
    },
  };
}

function createInterior(lore, sev, env, rand) {
  const layout = buildLayout(rand, sev);
  const items = placeItems(layout, rand);
  const hazards = placeHazards(layout, rand, sev);
  const airlock = layout.rooms[0];
  const sparks = makeSparks(rand);
  const floaters = makeFloaters();
  const stars = Array.from({ length: 140 }, () => ({ x: rand() * W, y: rand() * H, a: 0.2 + rand() * 0.6 }));
  const visited = new Set([0]);
  const logsRead = [];
  let dark = null;
  let aim = 0;
  let aimed = false;
  let grace = 0;

  const g = {
    t: 0,
    layout, items, hazards,
    drone: { x: airlock.x + airlock.w / 2, y: airlock.y + airlock.h / 2, vx: 0, vy: 0 },
    air: 1,
    suit: 1,
    airSeconds: 110 - sev * 6,
    leftAirlock: false,
    reading: null,
    state: "play",
    reason: "",
    meterLabel: "Air",
    get meter() { return g.air; },
    flavorWin: `You came back with the story of ${lore.shipName}.`,

    update(dt) {
      if (g.state !== "play") return;
      g.t += dt;
      const d = g.drone;
      const carrying = items.box.carried;

      // Thrust.
      const ax = (env.held("ArrowRight") || env.held("KeyD") ? 1 : 0) - (env.held("ArrowLeft") || env.held("KeyA") ? 1 : 0);
      const ay = (env.held("ArrowDown") || env.held("KeyS") ? 1 : 0) - (env.held("ArrowUp") || env.held("KeyW") ? 1 : 0);
      d.vx += ax * THRUST * dt;
      d.vy += ay * THRUST * dt;
      if ((ax || ay) && rand() < 0.5) sparks.add(d.x - ax * R, d.y - ay * R, C.hbeta, 1, 60, 0.35, -ax * 90, -ay * 90);

      // Breaches pull toward the hole and drink air.
      let drain = 1;
      for (const b of hazards.breaches) {
        const dx = b.x - d.x, dy = b.y - d.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < b.radius) {
          const f = BREACH_PULL * (1 - dist / b.radius);
          d.vx += (dx / dist) * f * dt;
          d.vy += (dy / dist) * f * dt;
          drain = 3;
        }
        // Air streaming out through the hole.
        if (rand() < 0.35) sparks.add(b.x + (rand() - 0.5) * 60, b.y - b.side * (20 + rand() * 80), C.star2, 1, 20, 0.5, 0, b.side * 160);
      }

      // Drag, then the speed cap (lower with the black box in your arms).
      d.vx /= 1 + DRAG * dt;
      d.vy /= 1 + DRAG * dt;
      const cap = MAX_SPEED * (carrying ? CARRY_SLOW : 1);
      const sp = Math.hypot(d.vx, d.vy);
      if (sp > cap) { d.vx *= cap / sp; d.vy *= cap / sp; }

      // Move one axis at a time; a wall bounces you softly.
      const nx = d.x + d.vx * dt;
      if (fits(layout.rects, nx, d.y)) d.x = nx; else { if (Math.abs(d.vx) > 120) env.sfx("thud"); d.vx *= -0.25; }
      const ny = d.y + d.vy * dt;
      if (fits(layout.rects, d.x, ny)) d.y = ny; else { if (Math.abs(d.vy) > 120) env.sfx("thud"); d.vy *= -0.25; }

      layout.rooms.forEach((room, i) => { if (inRoom(room, d.x, d.y)) visited.add(i); });
      const inAirlock = inRoom(airlock, d.x, d.y);
      if (!inAirlock) g.leftAirlock = true;

      // Air.
      g.air = Math.max(0, g.air - (dt / g.airSeconds) * drain);

      // Arcs and debris wear the suit, with a moment's grace after each hit.
      grace = Math.max(0, grace - dt);
      for (const arc of hazards.arcs) {
        if (!arcOn(arc, g.t)) continue;
        if (Math.abs(d.x - arc.x) < 14 + R && d.y > arc.y1 && d.y < arc.y2 && grace <= 0) {
          g.suit -= ARC_HIT;
          grace = GRACE;
          d.vx = (d.x >= arc.x ? 1 : -1) * 240;
          sparks.add(d.x, d.y, C.hbeta, 14, 200, 0.5);
          floaters.add("suit damaged", d.x, d.y - 30, C.halpha, 16);
          env.sfx("glitch");
          env.shake(8);
        }
      }
      for (const db of hazards.debris) {
        db.x += db.vx * dt;
        db.y += db.vy * dt;
        db.rot += db.spin * dt;
        const rm = db.room;
        if (db.x < rm.x + db.size || db.x > rm.x + rm.w - db.size) { db.vx *= -1; db.x = clamp(db.x, rm.x + db.size, rm.x + rm.w - db.size); }
        if (db.y < rm.y + db.size || db.y > rm.y + rm.h - db.size) { db.vy *= -1; db.y = clamp(db.y, rm.y + db.size, rm.y + rm.h - db.size); }
        const dx = d.x - db.x, dy = d.y - db.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < db.size + R) {
          if (grace <= 0) {
            g.suit -= DEBRIS_HIT;
            grace = GRACE;
            floaters.add("debris", d.x, d.y - 30, C.sodium, 15);
            env.sfx("thud");
            env.shake(5);
          }
          d.vx += (dx / dist) * 140;
          d.vy += (dy / dist) * 140;
        }
      }

      // Crates: fly into them.
      for (const c of items.crates) {
        if (!c.taken && Math.hypot(c.x - d.x, c.y - d.y) < 30) {
          c.taken = true;
          sparks.add(c.x, c.y, C.sodium, 10, 120, 0.5);
          floaters.add("salvage", c.x, c.y - 24, C.sodium, 16);
          env.sfx("hit");
        }
      }
      if (carrying) { items.box.x = d.x + 16; items.box.y = d.y + 14; }

      // Space: close a log, read a terminal, lift the box, or leave.
      if (g.reading && Math.hypot(g.reading.x - d.x, g.reading.y - d.y) > 140) g.reading = null;
      if (g.reading) g.reading.t += dt;
      if (env.tapped("Space")) {
        const term = items.terminals.find((t) => Math.hypot(t.x - d.x, t.y - d.y) < REACH);
        if (g.reading) {
          g.reading = null;
        } else if (term) {
          if (!term.read) { term.read = true; logsRead.push(term.log); env.sfx("lock"); }
          g.reading = { log: term.log, x: term.x, y: term.y, t: 0 };
        } else if (!carrying && Math.hypot(items.box.x - d.x, items.box.y - d.y) < REACH) {
          items.box.carried = true;
          floaters.add("black box", d.x, d.y - 30, C.halpha, 18);
          env.sfx("milestone");
        } else if (inAirlock && g.leftAirlock) {
          g.state = "won";
          env.sfx("win");
        }
      }

      if (g.air <= 0 || g.suit <= 0) {
        g.state = "lost";
        g.reason = g.suit <= 0
          ? "Your suit failed. The tether hauled you back to the ship."
          : "Your air ran out. The tether hauled you back to the ship.";
        items.box.carried = false;
        g.reading = null;
        env.sfx("lose");
      }

      sparks.update(dt);
      floaters.update(dt);
    },

    result() {
      return {
        crates: items.crates.filter((c) => c.taken).length,
        logsRead: [...logsRead],
        blackBox: g.state === "won" && items.box.carried,
        exited: g.state === "won",
      };
    },
    accuracy() { return 100; },
    stats() {
      const r = g.result();
      return [["Logs read", `${r.logsRead.length} of 3`], ["Crates", r.crates], ["Black box", r.blackBox ? "recovered" : "left behind"]];
    },

    draw(ctx, now) {
      const d = g.drone;
      const b = layout.bounds;
      const spanX = b.maxX - b.minX, spanY = b.maxY - b.minY;
      const camX = spanX + 160 < W ? (b.minX + b.maxX) / 2 - W / 2 : clamp(d.x - W / 2, b.minX - 80, b.maxX + 80 - W);
      const camY = spanY + 200 < H ? (b.minY + b.maxY) / 2 - H / 2 : clamp(d.y - H / 2 + 10, b.minY - 110, b.maxY + 90 - H);
      const t = g.t;

      // Space outside the hull, drifting slowly past.
      for (const s of stars) {
        const sx = ((s.x - camX * 0.15) % W + W) % W;
        const sy = ((s.y - camY * 0.15) % H + H) % H;
        ctx.fillStyle = rgba(C.star, s.a);
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }

      ctx.save();
      ctx.translate(-camX, -camY);

      // The hull: thick walls first, then the floor over every rect, so the
      // walls between connected spaces vanish and only the outer hull stays.
      ctx.strokeStyle = "#2b2c35";
      ctx.lineWidth = 16;
      for (const r of layout.rects) ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = "#11121a";
      for (const r of layout.rects) ctx.fillRect(r.x, r.y, r.w, r.h);
      // Ribs along every room.
      ctx.strokeStyle = "rgba(51,50,48,0.5)";
      ctx.lineWidth = 2;
      for (const r of layout.rooms) {
        for (let x = r.x + 40; x < r.x + r.w; x += 60) { ctx.beginPath(); ctx.moveTo(x, r.y); ctx.lineTo(x, r.y + 10); ctx.moveTo(x, r.y + r.h); ctx.lineTo(x, r.y + r.h - 10); ctx.stroke(); }
        drawProps(ctx, r, t);
      }

      // Breaches: the wall torn open onto the stars.
      for (const br of hazards.breaches) {
        ctx.fillStyle = C.void;
        ctx.beginPath();
        ctx.moveTo(br.x - 34, br.y);
        for (let i = 0; i <= 8; i++) ctx.lineTo(br.x - 34 + i * 8.5, br.y + br.side * (i % 2 ? 9 : -6));
        ctx.lineTo(br.x + 34, br.y - br.side * 9);
        ctx.lineTo(br.x - 34, br.y - br.side * 9);
        ctx.fill();
        glow(ctx, br.x, br.y, 60, C.hbeta, 0.08 + 0.04 * Math.sin(t * 3));
      }

      // Arcs: a warning flicker, then lightning across the corridor.
      for (const arc of hazards.arcs) {
        ctx.fillStyle = C.line2;
        ctx.fillRect(arc.x - 7, arc.y1 - 4, 14, 8);
        ctx.fillRect(arc.x - 7, arc.y2 - 4, 14, 8);
        if (arcOn(arc, t)) {
          glow(ctx, arc.x, (arc.y1 + arc.y2) / 2, 70, C.hbeta, 0.35);
          ctx.strokeStyle = rgba(C.star, 0.95);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(arc.x, arc.y1);
          const n = 7;
          for (let i = 1; i < n; i++) ctx.lineTo(arc.x + (Math.sin(now * 0.05 + i * 7.1) * 10), arc.y1 + ((arc.y2 - arc.y1) * i) / n);
          ctx.lineTo(arc.x, arc.y2);
          ctx.stroke();
        } else if (arcWarn(arc, t) && Math.sin(now * 0.06) > 0) {
          glow(ctx, arc.x, arc.y1, 16, C.hbeta, 0.6);
          glow(ctx, arc.x, arc.y2, 16, C.hbeta, 0.6);
        }
      }

      // Debris.
      for (const db of hazards.debris) {
        ctx.save();
        ctx.translate(db.x, db.y);
        ctx.rotate(db.rot);
        ctx.fillStyle = "#3a3b46";
        ctx.fillRect(-db.size, -db.size * 0.6, db.size * 2, db.size * 1.2);
        ctx.strokeStyle = C.line2;
        ctx.strokeRect(-db.size, -db.size * 0.6, db.size * 2, db.size * 1.2);
        ctx.restore();
      }

      // Terminals, crates, the black box.
      for (const term of items.terminals) {
        ctx.fillStyle = "#1b1d26";
        ctx.fillRect(term.x - 16, term.y - 14, 32, 28);
        ctx.fillStyle = term.read ? rgba(C.oiii, 0.35) : rgba(C.oiii, 0.7 + 0.3 * Math.sin(t * 4 + term.log));
        ctx.fillRect(term.x - 11, term.y - 9, 22, 13);
        if (!term.read) glow(ctx, term.x, term.y - 3, 34, C.oiii, 0.25);
      }
      for (const c of items.crates) {
        if (c.taken) continue;
        ctx.fillStyle = "#3b3020";
        ctx.fillRect(c.x - 13, c.y - 10, 26, 20);
        ctx.strokeStyle = C.sodium;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(c.x - 13, c.y - 10, 26, 20);
        ctx.beginPath(); ctx.moveTo(c.x - 13, c.y); ctx.lineTo(c.x + 13, c.y); ctx.stroke();
      }
      {
        const bx = items.box;
        glow(ctx, bx.x, bx.y, 40, C.halpha, 0.3 + 0.15 * Math.sin(t * 5));
        ctx.fillStyle = "#2a1414";
        ctx.fillRect(bx.x - 11, bx.y - 8, 22, 16);
        ctx.strokeStyle = C.halpha;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx.x - 11, bx.y - 8, 22, 16);
      }

      // The drone: a suited figure with a visor.
      glow(ctx, d.x, d.y, 30, C.star, 0.12);
      ctx.fillStyle = "#d8d2c4";
      ctx.beginPath(); ctx.arc(d.x, d.y, R, 0, TAU); ctx.fill();
      ctx.fillStyle = C.hbeta;
      ctx.beginPath(); ctx.arc(d.x + Math.cos(aim) * 4, d.y + Math.sin(aim) * 4, 5.5, 0, TAU); ctx.fill();
      if (grace > 0 && Math.sin(now * 0.04) > 0) {
        ctx.strokeStyle = rgba(C.halpha, 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(d.x, d.y, R + 4, 0, TAU); ctx.stroke();
      }

      sparks.draw(ctx);
      floaters.draw(ctx);
      ctx.restore();

      // The dark: everything out of the lamp's reach, except rooms you've seen.
      const sx = d.x - camX, sy = d.y - camY;
      if (env.mouseMoved()) aimed = true;
      if (aimed) aim = Math.atan2(env.mouse.y - sy, env.mouse.x - sx);
      else if (Math.hypot(d.vx, d.vy) > 20) aim = Math.atan2(d.vy, d.vx);
      dark ??= makeCanvas(W, H);
      const k = dark.getContext("2d");
      k.globalCompositeOperation = "source-over";
      k.clearRect(0, 0, W, H);
      k.fillStyle = "rgba(3,4,8,0.96)";
      k.fillRect(0, 0, W, H);
      k.globalCompositeOperation = "destination-out";
      k.fillStyle = "rgba(0,0,0,0.42)";
      for (const i of visited) { const r = layout.rooms[i]; k.fillRect(r.x - camX, r.y - camY, r.w, r.h); }
      const lamp = k.createRadialGradient(sx, sy, 8, sx, sy, LAMP_R);
      lamp.addColorStop(0, "rgba(0,0,0,1)");
      lamp.addColorStop(0.55, "rgba(0,0,0,0.85)");
      lamp.addColorStop(1, "rgba(0,0,0,0)");
      k.fillStyle = lamp;
      k.beginPath(); k.moveTo(sx, sy); k.arc(sx, sy, LAMP_R, aim - LAMP_HALF, aim + LAMP_HALF); k.closePath(); k.fill();
      const halo = k.createRadialGradient(sx, sy, 0, sx, sy, 80);
      halo.addColorStop(0, "rgba(0,0,0,0.9)");
      halo.addColorStop(1, "rgba(0,0,0,0)");
      k.fillStyle = halo;
      k.beginPath(); k.arc(sx, sy, 80, 0, TAU); k.fill();
      // Things that give off their own light show through the dark.
      const lit = (x, y, r) => {
        const gl = k.createRadialGradient(x - camX, y - camY, 0, x - camX, y - camY, r);
        gl.addColorStop(0, "rgba(0,0,0,0.8)");
        gl.addColorStop(1, "rgba(0,0,0,0)");
        k.fillStyle = gl;
        k.beginPath(); k.arc(x - camX, y - camY, r, 0, TAU); k.fill();
      };
      for (const term of items.terminals) if (!term.read) lit(term.x, term.y, 46);
      lit(items.box.x, items.box.y, 50);
      for (const arc of hazards.arcs) if (arcOn(arc, t)) lit(arc.x, (arc.y1 + arc.y2) / 2, 110);
      k.globalCompositeOperation = "source-over";
      ctx.drawImage(dark, 0, 0);

      // Room names, once you've been in.
      for (const i of visited) {
        const r = layout.rooms[i];
        txt(ctx, r.label, r.x - camX + 14, r.y - camY + 20, { size: 14, color: C.star3, align: "left" });
      }

      drawHud(ctx, g, lore, sx, sy);
    },
  };
  return g;
}

function drawProps(ctx, r, t) {
  ctx.save();
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  ctx.strokeStyle = "rgba(115,110,100,0.5)";
  ctx.fillStyle = "rgba(40,41,50,0.9)";
  ctx.lineWidth = 2;
  switch (r.type) {
    case "quarters":
      for (let i = 0; i < 3; i++) { ctx.fillRect(r.x + 24, r.y + 30 + i * 52, 90, 20); ctx.strokeRect(r.x + 24, r.y + 30 + i * 52, 90, 20); }
      break;
    case "cargo":
      for (let i = 0; i < 4; i++) ctx.fillRect(r.x + r.w - 70 - (i % 2) * 44, r.y + r.h - 44 - Math.floor(i / 2) * 40, 40, 36);
      break;
    case "engine":
      ctx.beginPath(); ctx.arc(cx, cy, 52, 0, TAU); ctx.fill(); ctx.stroke();
      glow(ctx, cx, cy, 44, C.halpha, 0.05 + 0.03 * Math.sin(t * 1.3));
      break;
    case "lab":
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(r.x + 60 + i * 60, r.y + r.h - 60, 18, 0, TAU); ctx.fill(); ctx.stroke(); }
      break;
    case "galley":
      ctx.fillRect(cx - 80, cy + 20, 160, 18);
      break;
    case "chapel":
      // An eye, worked into the wall.
      ctx.beginPath(); ctx.ellipse(cx, r.y + 56, 38, 16, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, r.y + 56, 8, 0, TAU); ctx.stroke();
      break;
    case "archive":
      for (let i = 0; i < 5; i++) ctx.fillRect(r.x + 20 + i * 26, r.y + 24, 16, r.h - 48);
      break;
    case "medbay":
      ctx.fillRect(cx - 60, cy - 14, 120, 28); ctx.strokeRect(cx - 60, cy - 14, 120, 28);
      break;
    case "bridge":
      ctx.beginPath(); ctx.arc(r.x + r.w, cy, r.h * 0.42, Math.PI * 0.6, Math.PI * 1.4); ctx.stroke();
      for (let i = 0; i < 3; i++) ctx.fillRect(r.x + 60 + i * 70, cy + 30, 44, 16);
      break;
    case "airlock":
      ctx.strokeRect(r.x + 8, r.y + 20, 10, r.h - 40);
      break;
    default:
      break;
  }
  ctx.restore();
}

function drawHud(ctx, g, lore, sx, sy) {
  // Suit integrity and the tally, top left under the host's header.
  txt(ctx, "Suit", 40, 122, { size: 14, color: C.star2, align: "left" });
  ctx.fillStyle = C.line2;
  ctx.fillRect(80, 119, 140, 5);
  ctx.fillStyle = g.suit > 0.4 ? C.oiii : C.halpha;
  ctx.fillRect(80, 119, 140 * Math.max(0, g.suit), 5);
  const r = g.result();
  txt(ctx, `Logs ${r.logsRead.length} of 3`, 40, 146, { size: 14, color: C.oiii, align: "left" });
  txt(ctx, `Crates ${r.crates}`, 40, 168, { size: 14, color: C.sodium, align: "left" });
  txt(ctx, g.items.box.carried ? "Black box in hand" : "Black box on the bridge", 40, 190, { size: 14, color: C.halpha, align: "left" });
  txt(ctx, lore.era, W - 40, 122, { size: 14, color: C.star3, align: "right" });

  // How it ended, held for a beat before the host hands back.
  if (g.state !== "play") {
    ctx.fillStyle = "rgba(5,6,11,0.6)";
    ctx.fillRect(0, H / 2 - 60, W, 120);
    txt(ctx, g.state === "won" ? "Airlock sealed" : "Tethered out", W / 2, H / 2 - 14, { font: SERIF, size: 34, color: g.state === "won" ? C.oiii : C.halpha });
    txt(ctx, g.state === "won" ? g.flavorWin : g.reason, W / 2, H / 2 + 26, { font: SERIF, italic: true, size: 17, color: C.star2 });
    return;
  }

  // What Space would do here.
  const d = g.drone;
  let hint = null;
  if (!g.reading) {
    if (g.items.terminals.some((t) => Math.hypot(t.x - d.x, t.y - d.y) < REACH)) hint = "Space to read";
    else if (!g.items.box.carried && Math.hypot(g.items.box.x - d.x, g.items.box.y - d.y) < REACH) hint = "Space to lift the black box";
    else if (g.leftAirlock && inRoom(g.layout.rooms[0], d.x, d.y)) hint = "Space to leave";
  }
  if (hint) txt(ctx, hint, sx, sy - 34, { size: 15, color: C.sodium });

  // The log you're reading, typed out.
  if (g.reading) {
    const log = lore.logs[g.reading.log];
    const shown = log.text.slice(0, Math.floor(g.reading.t * 70));
    const px = W / 2 - 330, py = H - 250, pw = 660, ph = 180;
    ctx.fillStyle = "rgba(5,6,11,0.92)";
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = rgba(C.oiii, 0.5);
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
    txt(ctx, `${log.title}, ${log.author}`, px + 22, py + 24, { size: 15, color: C.oiii, align: "left" });
    wrap(ctx, shown, px + 22, py + 56, pw - 44, 24);
    txt(ctx, "Space to close", px + pw - 22, py + ph - 18, { size: 13, color: C.star3, align: "right" });
  }
}

function wrap(ctx, text, x, y, width, lineH) {
  ctx.save();
  ctx.font = `italic 400 17px ${SERIF}`;
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > width && line) {
      txt(ctx, line, x, yy, { font: SERIF, italic: true, size: 17, color: C.star, align: "left" });
      line = w;
      yy += lineH;
    } else line = test;
  }
  if (line) txt(ctx, line, x, yy, { font: SERIF, italic: true, size: 17, color: C.star, align: "left" });
  ctx.restore();
}
