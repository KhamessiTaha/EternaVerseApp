import { test } from "node:test";
import assert from "node:assert/strict";
import seedrandom from "seedrandom";
import { makeDerelictGame, buildLayout, insideAny, MAX_SPEED, CARRY_SLOW } from "./derelictInterior.js";
import { derelictLore } from "./derelictLore.js";

const DT = 1 / 60;
const lore = derelictLore("t1", { ageGyr: 5 });

function harness(seed = "h", sev = 2) {
  const input = { held: new Set(), tap: new Set(), mouse: { x: 640, y: 360 }, moved: false };
  const env = {
    held: (c) => input.held.has(c), tapped: (c) => input.tap.has(c), mouse: input.mouse,
    mouseMoved: () => input.moved, pointerDown: () => false, clicks: () => [], wheel: () => 0,
    sfx() {}, shake() {},
  };
  const g = makeDerelictGame(lore).create(sev, env, seedrandom(seed));
  const step = (n = 1) => { for (let i = 0; i < n && g.state === "play"; i++) { g.update(DT); input.tap.clear(); } };
  const tap = (code) => { input.tap.add(code); step(1); };
  const at = (x, y) => { g.drone.x = x; g.drone.y = y; g.drone.vx = 0; g.drone.vy = 0; };
  return { g, input, step, tap, at };
}

// Reachability: rects that overlap (or touch) are connected.
function connected(rects) {
  const touch = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
  const seen = new Set([0]);
  const q = [0];
  while (q.length) {
    const i = q.pop();
    rects.forEach((r, j) => { if (!seen.has(j) && touch(rects[i], r)) { seen.add(j); q.push(j); } });
  }
  return seen.size === rects.length;
}

test("the layout is seeded: airlock first, bridge last, everything connected", () => {
  for (let i = 0; i < 50; i++) {
    const a = buildLayout(seedrandom(`L${i}`), 1 + (i % 5));
    const b = buildLayout(seedrandom(`L${i}`), 1 + (i % 5));
    assert.deepEqual(a, b);
    assert.equal(a.rooms[0].type, "airlock");
    assert.equal(a.rooms[a.mainCount - 1].type, "bridge");
    assert.ok(a.rooms.length >= 6 && a.rooms.length <= 8, `${a.rooms.length} rooms`);
    assert.ok(connected(a.rects), `L${i} disconnected`);
  }
});

test("every item sits inside the ship; three terminals in three rooms; the black box on the bridge", () => {
  for (let i = 0; i < 30; i++) {
    const { g } = harness(`I${i}`, 1 + (i % 5));
    const { rects, rooms } = g.layout;
    const all = [...g.items.terminals, ...g.items.crates, g.items.box];
    for (const it of all) assert.ok(insideAny(rects, it.x, it.y), `I${i} item outside`);
    assert.equal(g.items.terminals.length, 3);
    assert.equal(new Set(g.items.terminals.map((t) => t.room)).size, 3);
    assert.ok(!g.items.terminals.some((t) => t.room === 0), "no terminal in the airlock");
    const bridge = rooms[g.layout.mainCount - 1];
    const { x, y } = g.items.box;
    assert.ok(x > bridge.x && x < bridge.x + bridge.w && y > bridge.y && y < bridge.y + bridge.h);
    assert.ok(g.items.crates.length >= 4 && g.items.crates.length <= 5);
  }
});

test("going AFK wins nothing: the air runs out and the tether hauls you back", () => {
  for (const sev of [1, 3, 5]) {
    const { g, step } = harness(`afk${sev}`, sev);
    step(60 * 240);
    assert.equal(g.state, "lost", `sev ${sev}`);
    assert.match(g.reason, /tether/);
    assert.deepEqual(g.result(), { crates: 0, logsRead: [], blackBox: false, exited: false });
  }
});

test("the walls hold: thrusting into them never leaves the ship", () => {
  for (const key of ["ArrowRight", "ArrowUp", "ArrowDown", "ArrowLeft"]) {
    const { g, input, step } = harness(`wall-${key}`);
    input.held.add(key);
    for (let i = 0; i < 60 * 40 && g.state === "play"; i++) {
      step(1);
      assert.ok(insideAny(g.layout.rects, g.drone.x, g.drone.y), `${key} escaped at step ${i}`);
    }
  }
});

test("flying into a crate takes it", () => {
  const { g, at, step } = harness("crate");
  const c = g.items.crates[0];
  at(c.x, c.y);
  step(2);
  assert.equal(c.taken, true);
  assert.equal(g.result().crates, 1);
});

test("Space at a terminal reads its log; Space again closes it", () => {
  const { g, at, tap } = harness("term");
  const t = g.items.terminals[1];
  at(t.x, t.y - 10);
  tap("Space");
  assert.equal(t.read, true);
  assert.ok(g.reading);
  assert.deepEqual(g.result().logsRead, [t.log]);
  tap("Space");
  assert.equal(g.reading, null);
});

test("the black box is heavy: carrying it slows you down", () => {
  const { g, at, tap, input, step } = harness("box");
  at(g.items.box.x, g.items.box.y);
  tap("Space");
  assert.equal(g.items.box.carried, true);
  const room = g.layout.rooms[g.layout.mainCount - 1];
  at(room.x + room.w / 2, room.y + room.h / 2);
  input.held.add("ArrowLeft");
  let top = 0;
  for (let i = 0; i < 90; i++) { step(1); top = Math.max(top, Math.hypot(g.drone.vx, g.drone.vy)); }
  assert.ok(top <= MAX_SPEED * CARRY_SLOW + 1e-6, `${top}`);
});

test("back at the airlock with the box: you leave with everything", () => {
  const { g, at, tap, step } = harness("exit");
  const air = g.layout.rooms[0];
  at(g.items.box.x, g.items.box.y);
  tap("Space");
  const c = g.items.crates[0];
  at(c.x, c.y);
  step(2);
  at(air.x + air.w / 2, air.y + air.h / 2);
  tap("Space");
  assert.equal(g.state, "won");
  assert.deepEqual(g.result(), { crates: 1, logsRead: [], blackBox: true, exited: true });
});

test("Space in the airlock before you've gone in does nothing", () => {
  const { g, tap } = harness("early");
  tap("Space");
  assert.equal(g.state, "play");
});

test("lost while carrying the box: the crates stay yours, the box doesn't", () => {
  const { g, at, tap, step } = harness("drop");
  const c = g.items.crates[0];
  at(c.x, c.y);
  step(2);
  at(g.items.box.x, g.items.box.y);
  tap("Space");
  g.air = 0.0001; // under one frame's breath
  step(5);
  assert.equal(g.state, "lost");
  assert.deepEqual(g.result(), { crates: 1, logsRead: [], blackBox: false, exited: false });
});

test("a breach pulls you toward it and drinks your air", () => {
  const { g, at, step } = harness("breach", 5);
  const b = g.hazards.breaches[0];
  const room = b.room;
  const sx = b.x, sy = b.side < 0 ? room.y + 90 : room.y + room.h - 90;
  at(sx, sy);
  const d0 = Math.hypot(b.x - sx, b.y - sy);
  const air0 = g.air;
  step(30);
  assert.ok(Math.hypot(b.x - g.drone.x, b.y - g.drone.y) < d0, "pulled in");
  const normal = 0.5 / g.airSeconds;
  assert.ok(air0 - g.air > normal * 2, "drains faster than breathing");
});

test("an arc hurts once, then you have a moment to get clear", () => {
  const { g, at, step } = harness("arc", 3);
  const arc = g.hazards.arcs[0];
  // Phase the arc so it has just switched on (its cycle is on for `on` seconds).
  arc.phase = arc.period - (g.t % arc.period);
  at(arc.x, (arc.y1 + arc.y2) / 2);
  step(1);
  const after = g.suit;
  assert.ok(after < 1, "hurt");
  at(arc.x, (arc.y1 + arc.y2) / 2);
  step(1);
  assert.equal(g.suit, after, "no second hit inside the grace");
});
