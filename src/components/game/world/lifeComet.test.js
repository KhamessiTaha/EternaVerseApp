import test from "node:test";
import assert from "node:assert/strict";
import {
  LIFE_COMET,
  LIFE_CLASSES,
  canBearLife,
  nextSpawnAt,
  spawnBlocked,
  crossedWarning,
  aimTarget,
  cometAfterScaleChange,
  releaseAction,
  birthPlan,
  isPlanetOfStar,
  cometReadout,
} from "./lifeComet.js";

test("canBearLife: the five living classes, never the dead ones", () => {
  assert.deepEqual(LIFE_CLASSES, ["terran", "ocean", "desert", "rocky", "ice"]);
  for (const cls of LIFE_CLASSES) assert.equal(canBearLife(cls), true, cls);
  for (const cls of ["gas", "lava", "barren", undefined]) assert.equal(canBearLife(cls), false, String(cls));
});

test("first comet of a session lands in 150-210 s", () => {
  assert.equal(nextSpawnAt({ playMs: 1000, worldsSeeded: 0, firstOfSession: true, rand: () => 0 }), 151000);
  assert.ok(nextSpawnAt({ playMs: 1000, worldsSeeded: 0, firstOfSession: true, rand: () => 0.999999 }) < 211000);
});

test("later comets wait 20-30 min", () => {
  assert.equal(nextSpawnAt({ playMs: 5000, worldsSeeded: 1, firstOfSession: false, rand: () => 0 }), 5000 + 1200000);
  assert.ok(nextSpawnAt({ playMs: 5000, worldsSeeded: 1, firstOfSession: false, rand: () => 0.999999 }) < 5000 + 1800000);
});

test("a seeded universe is not guaranteed an early comet", () => {
  assert.equal(nextSpawnAt({ playMs: 0, worldsSeeded: 1, firstOfSession: true, rand: () => 0 }), 1200000);
});

test("no comets at the cap", () => {
  assert.equal(nextSpawnAt({ playMs: 0, worldsSeeded: 3, firstOfSession: true, rand: () => 0 }), null);
});

test("spawnBlocked: cap, then cooldown, then busy", () => {
  const now = 10_000_000;
  assert.equal(spawnBlocked({ worldsSeeded: 3, lastSeedAt: undefined, now, busy: false }), "cap");
  assert.equal(spawnBlocked({ worldsSeeded: 1, lastSeedAt: now - 899999, now, busy: false }), "cooldown");
  assert.equal(spawnBlocked({ worldsSeeded: 1, lastSeedAt: now - 900000, now, busy: false }), null);
  assert.equal(spawnBlocked({ worldsSeeded: 0, lastSeedAt: undefined, now, busy: false }), null);
  assert.equal(spawnBlocked({ worldsSeeded: 0, lastSeedAt: undefined, now, busy: true }), "busy");
});

test("crossedWarning fires once per threshold", () => {
  assert.equal(crossedWarning(61000, 59000), 60000);
  assert.equal(crossedWarning(16000, 14000), 15000);
  assert.equal(crossedWarning(59000, 58000), null);
  assert.equal(crossedWarning(61000, 10000), 15000);
});

const ship = { x: 0, y: 0, heading: 0 }; // facing +x
const planet = (id, x, y, objectClass = "ocean") => ({ id, x, y, objectClass });

test("aimTarget picks the nearest life world inside the cone", () => {
  const near = planet("p:1", 800, 50);
  const far = planet("p:2", 2000, -100);
  assert.equal(aimTarget(ship, [far, near]), near);
});

test("aimTarget ignores dead worlds, worlds outside the cone, and seeded worlds", () => {
  const gas = planet("p:gas", 300, 0, "gas");
  const life = planet("p:life", 1500, 0);
  assert.equal(aimTarget(ship, [gas, life]), life);

  const off = Math.tan((25 * Math.PI) / 180) * 1000;
  assert.equal(aimTarget(ship, [planet("p:off", 1000, off)]), null);

  assert.equal(aimTarget(ship, [life], new Set(["p:life"])), null);
  assert.equal(aimTarget(ship, []), null);
});

test("cometAfterScaleChange keeps only a towed comet", () => {
  assert.equal(cometAfterScaleChange("towed"), "towed");
  for (const s of ["free", "thrown", "idle"]) assert.equal(cometAfterScaleChange(s), "idle");
  let s = "towed";
  for (let i = 0; i < 5; i++) s = cometAfterScaleChange(s);
  assert.equal(s, "towed");
});

test("releaseAction: anomaly first, throw in a system, hint elsewhere", () => {
  assert.equal(releaseAction({ state: "towed", scale: "galactic", anomalyInRange: true }), "anomaly");
  assert.equal(releaseAction({ state: "towed", scale: "planetary", anomalyInRange: false }), "throw");
  assert.equal(releaseAction({ state: "towed", scale: "galactic", anomalyInRange: false }), "hint");
  assert.equal(releaseAction({ state: "towed", scale: "stellar", anomalyInRange: false }), "hint");
  assert.equal(releaseAction({ state: "idle", scale: "planetary", anomalyInRange: false }), "none");
  assert.equal(releaseAction({ state: "idle", scale: "galactic", anomalyInRange: true }), "anomaly");
});

test("birthPlan: life takes hold, or the water recedes with a reason", () => {
  assert.deepEqual(birthPlan({ ok: true }), { stages: ["flash", "water", "life", "lights"], reason: null });
  assert.deepEqual(birthPlan({ ok: false, reason: "Life already took hold there" }), {
    stages: ["flash", "water", "recede"],
    reason: "Life already took hold there",
  });
  const net = birthPlan({ ok: false });
  assert.equal(net.stages.at(-1), "recede");
  assert.equal(net.reason, "The seed didn't take - the link to the simulation failed");
  assert.equal(birthPlan(null).stages.at(-1), "recede");
});

test("isPlanetOfStar mirrors the server's shape rule", () => {
  assert.equal(isPlanetOfStar("abc", "s:1:2:0", "p:abc#sys#s:1:2:0:3"), true);
  assert.equal(isPlanetOfStar("abc", "s:1:2:0", "p:abc#sys#s:9:9:0:3"), false);
  assert.equal(isPlanetOfStar("abc", "s:1:2:0", "p:abc#sys#s:1:2:0:10"), false);
});

test("cometReadout: free, towed, towed in a system, idle", () => {
  assert.equal(
    cometReadout({ state: "free", msLeft: 102000, dx: 1700, dy: -1700, scale: "galactic", target: null }),
    "◇ LIFE COMET · 1:42 to catch it · NE 2.4 sectors",
  );
  assert.equal(
    cometReadout({ state: "towed", msLeft: 192000, dx: 0, dy: 0, scale: "galactic", target: null }),
    "◇ LIFE COMET IN TOW · melting 3:12 · carry it into a star system",
  );
  assert.equal(
    cometReadout({ state: "towed", msLeft: 65000, dx: 0, dy: 0, scale: "planetary", target: { name: "Kepler-4821 c", objectClass: "ocean" } }),
    "◇ [F] release · melting 1:05 · nearest world that can bear life: Kepler-4821 c (ocean)",
  );
  assert.equal(
    cometReadout({ state: "towed", msLeft: 65000, dx: 0, dy: 0, scale: "planetary", target: null }),
    "◇ [F] release · melting 1:05 · no world that can bear life ahead",
  );
  assert.equal(cometReadout(null), null);
  assert.equal(cometReadout({ state: "birth", msLeft: 0, dx: 0, dy: 0, scale: "planetary", target: null }), null);
});

test("tuning numbers match the spec", () => {
  assert.equal(LIFE_COMET.CATCH_RADIUS, 120);
  assert.equal(LIFE_COMET.MELT_MS, 300000);
  assert.equal(LIFE_COMET.THROW_BOOST, 380);
  assert.equal(LIFE_COMET.ASSIST_DEG, 20);
  assert.ok(Object.isFrozen(LIFE_COMET));
});
