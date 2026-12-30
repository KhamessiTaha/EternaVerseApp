// src/components/game/world/lifeComet.js
//
// The Life Comet's rules, kept pure so they can be tested without Phaser.
// A life-bearing comet appears at the galactic scale; the player catches it,
// carries it down into a star system and throws it at a world. If the world
// can bear life - and the server agrees (POST /:id/seed-life) - a people is
// born there, already worshipping the one who threw the sky.
// systems/LifeCometSystem.js is the spectacle; this file is every decision.
// Spec: docs/superpowers/specs/2026-12-30-life-comet-design.md

export const LIFE_COMET = Object.freeze({
  FIRST_WINDOW_MS: [150000, 210000], // first comet of a session, unpaused play
  INTERVAL_MS: [1200000, 1800000],   // later comets: every 20-30 min
  CAP: 3,                            // seedings per universe (server-enforced)
  SERVER_COOLDOWN_MS: 900000,        // server cooldown between seedings
  FREE_MS: 120000,                   // free flight before it leaves
  CATCH_RADIUS: 120,
  MELT_MS: 300000,                   // towed: it boils away after 5 min
  WARN_MS: [60000, 15000],
  THROW_BOOST: 380,                  // u/s on top of the ship's speed
  THROW_MS: 12000,
  ASSIST_DEG: 20,
  SPAWN_DIST: [2000, 3500],
});

export const LIFE_CLASSES = ["terran", "ocean", "desert", "rocky", "ice"];

export const canBearLife = (cls) => LIFE_CLASSES.includes(cls);

const between = ([min, max], rand) => min + rand() * (max - min);

/**
 * Play-time ms at which the next comet may appear, or null once the universe
 * holds all the seeds it ever will. The early comet is guaranteed every
 * session until the first seeding; after that they're rare.
 */
export function nextSpawnAt({ playMs, worldsSeeded, firstOfSession, rand = Math.random }) {
  if ((worldsSeeded ?? 0) >= LIFE_COMET.CAP) return null;
  const window = firstOfSession && (worldsSeeded ?? 0) === 0 ? LIFE_COMET.FIRST_WINDOW_MS : LIFE_COMET.INTERVAL_MS;
  return playMs + Math.floor(between(window, rand));
}

/** Why a comet can't appear right now (null = it can). */
export function spawnBlocked({ worldsSeeded, lastSeedAt, now, busy }) {
  if ((worldsSeeded ?? 0) >= LIFE_COMET.CAP) return "cap";
  if (typeof lastSeedAt === "number" && now - lastSeedAt < LIFE_COMET.SERVER_COOLDOWN_MS) return "cooldown";
  if (busy) return "busy";
  return null;
}

/** The melt warning crossed between two readings, if any (the most urgent). */
export function crossedWarning(prevLeftMs, leftMs) {
  let crossed = null;
  for (const t of LIFE_COMET.WARN_MS) {
    if (prevLeftMs > t && leftMs <= t) crossed = t;
  }
  return crossed;
}

const angleBetween = (a, b) => {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
};

/**
 * The world the aim assist bends a throw toward: the nearest one that can
 * bear life, hasn't been seeded, and lies within the assist cone ahead.
 */
export function aimTarget(ship, planets, seededIds = new Set()) {
  const cone = (LIFE_COMET.ASSIST_DEG * Math.PI) / 180;
  let best = null;
  let bestD = Infinity;
  for (const p of planets || []) {
    if (!canBearLife(p.objectClass) || seededIds.has(p.id)) continue;
    const dx = p.x - ship.x;
    const dy = p.y - ship.y;
    if (angleBetween(ship.heading, Math.atan2(dy, dx)) > cone) continue;
    const d = Math.hypot(dx, dy);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Carrying it down IS the feature: only a towed comet survives a scale change. */
export const cometAfterScaleChange = (state) => (state === "towed" ? "towed" : "idle");

/**
 * What F does. An anomaly in range always wins (F is the anomaly key); a
 * towed comet is released inside a star system and only hinted at elsewhere.
 */
export function releaseAction({ state, scale, anomalyInRange }) {
  if (anomalyInRange) return "anomaly";
  if (state !== "towed") return "none";
  return scale === "planetary" ? "throw" : "hint";
}

const NETWORK_REASON = "The seed didn't take - the link to the simulation failed";

/** The time-lapse to play for the server's answer. */
export function birthPlan(result) {
  if (result?.ok) return { stages: ["flash", "water", "life", "lights"], reason: null };
  return { stages: ["flash", "water", "recede"], reason: result?.reason || NETWORK_REASON };
}

/** Mirror of the server's planet-id rule (utils/seedLife.js). */
export function isPlanetOfStar(universeSeed, starId, planetId) {
  if (typeof planetId !== "string") return false;
  const prefix = `p:${universeSeed}#sys#${starId}:`;
  return planetId.startsWith(prefix) && /^\d$/.test(planetId.slice(prefix.length));
}

const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const COMPASS = ["E", "NE", "N", "NW", "W", "SW", "S", "SE"];
// Screen y grows downward, so north is -y.
const bearing = (dx, dy) => {
  const a = (Math.atan2(-dy, dx) + Math.PI * 2) % (Math.PI * 2);
  return COMPASS[Math.round(a / (Math.PI / 4)) % 8];
};

/** The HUD line for the comet (LifeCometOverlay), or null when there's none. */
export function cometReadout(hud) {
  if (!hud) return null;
  if (hud.state === "free") {
    const sectors = (Math.hypot(hud.dx, hud.dy) / 1000).toFixed(1);
    return `◇ LIFE COMET · ${clock(hud.msLeft)} to catch it · ${bearing(hud.dx, hud.dy)} ${sectors} sectors`;
  }
  if (hud.state !== "towed") return null;
  if (hud.scale !== "planetary") {
    return `◇ LIFE COMET IN TOW · melting ${clock(hud.msLeft)} · carry it into a star system`;
  }
  const ahead = hud.target
    ? `nearest world that can bear life: ${hud.target.name} (${hud.target.objectClass})`
    : "no world that can bear life ahead";
  return `◇ [F] release · melting ${clock(hud.msLeft)} · ${ahead}`;
}
