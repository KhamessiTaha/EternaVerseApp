// src/components/game/world/echoes.js
//
// LEGACY ECHOES, client side: what your past universes left in this one.
//
// The server decides them (backend utils/echoes.js): when a universe is made
// it snapshots up to six from the account - a species you raised to the stars
// (ascendant), something you built (remnant), a universe that ended (elegy) -
// places each one out in the new cosmos, and stores them on the universe as
// `universe.echoes`. Claims are checked against that stored list, so nothing
// here can mint one; this module only reads it: where they are, what they look
// like, and what to say about them.
//
// Pure and Phaser-free, so it unit-tests under node --test.
import { CHUNK_SIZE } from "../constants.js";
import { sceneFor } from "../content/universeEnds.js";

export const ECHO_KINDS = {
  ascendant: {
    id: "ascendant",
    label: "Ascendant Signal",
    kicker: "Ascendant signal",
    color: 0xc9a6ff,
    scale: 1.0,
    signature: "A voice you know, calling from somewhere it was never born.",
  },
  remnant: {
    id: "remnant",
    label: "Remnant",
    kicker: "Remnant recovered",
    color: 0x8fd6ff,
    scale: 0.9,
    signature: "A shape that shouldn't exist here. You made it once — somewhere else.",
  },
  elegy: {
    id: "elegy",
    label: "Elegy",
    kicker: "Elegy received",
    color: 0xff9db8,
    scale: 1.15,
    signature: "Cold, old light. The last of something that ended.",
  },
};

export const ECHO_KIND_IDS = Object.keys(ECHO_KINDS);
/** How long the reveal card (ui/EchoReveal.jsx) stays up; banners queue behind it. */
export const ECHO_REVEAL_MS = 7500;
export const echoKind = (id) => ECHO_KINDS[id] ?? null;
export const isEchoKind = (id) => !!ECHO_KINDS[id];
export const echoHex = (kind) => `#${(echoKind(kind)?.color ?? 0xc9a6ff).toString(16).padStart(6, "0")}`;

const finite = (n) => typeof n === "number" && Number.isFinite(n);

/** The universe's echoes that can actually be drawn: a known kind and a place. */
export function echoList(universe) {
  return (Array.isArray(universe?.echoes) ? universe.echoes : []).filter(
    (e) => e && typeof e.id === "string" && isEchoKind(e.kind) && finite(e.x) && finite(e.y),
  );
}

/** Echoes not found yet. `isFound` covers finds the server hasn't acked. */
export const unfoundEchoes = (universe, isFound = () => false) =>
  echoList(universe).filter((e) => !e.foundAt && !isFound(e.id));

/** Mirror of the server's echoName: the name the discovery is filed under. */
export function echoName(echo) {
  const s = echo?.source || {};
  if (echo?.kind === "ascendant") return `Signal of ${s.designation || "an ascended people"}`.slice(0, 32);
  if (echo?.kind === "remnant") return `Remnant ${s.label || "work"}`.slice(0, 32);
  return `Last light of ${s.universeName || "a universe"}`.slice(0, 32);
}

/** The renderable descriptor - same shape as objectGenerator's / wonderDescriptor. */
export function echoDescriptor(echo) {
  const kind = ECHO_KINDS[echo.kind];
  return {
    id: echo.id,
    name: echoName(echo),
    category: "echo",
    objectClass: echo.kind,
    rarity: "legendary",
    research: echo.research ?? 0,
    x: echo.x,
    y: echo.y,
    scale: kind.scale,
    rotation: echo.rotation ?? 0,
    alpha: 1,
  };
}

/**
 * Descriptors for the echoes whose position falls in this chunk. Found ones
 * stay in the world, like Wonders - you can fly back to them.
 */
export function echoesInChunk(echoes, chunkX, chunkY) {
  return echoList({ echoes })
    .filter((e) => Math.floor(e.x / CHUNK_SIZE) === chunkX && Math.floor(e.y / CHUNK_SIZE) === chunkY)
    .map(echoDescriptor);
}

/** The nearest unfound echo within `range` of (x, y), as { echo, dist }, or null. */
export function nearestEcho(echoes, x, y, range, isFound = () => false) {
  let best = null;
  for (const e of echoList({ echoes })) {
    if (e.foundAt || isFound(e.id)) continue;
    const dist = Math.hypot(e.x - x, e.y - y);
    if (dist <= range && (!best || dist < best.dist)) best = { echo: e, dist };
  }
  return best;
}

// ---------------------------------------------------------------- words

const gyr = (n) => {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? `${Math.round(v * 10) / 10} Gyr` : null;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How a universe ended, as the epitaph card names it. */
export const endTitle = (endCondition) => sceneFor(endCondition).title;

/** The card's big line. */
export function echoTitle(echo) {
  const s = echo?.source || {};
  if (echo?.kind === "ascendant") return s.designation || "An ascended people";
  if (echo?.kind === "remnant") return s.label || "A work of yours";
  return s.universeName || "A lost universe";
}

/** The card's small line under the title. */
export function echoSubtitle(echo) {
  const s = echo?.source || {};
  if (echo?.kind === "elegy") {
    return [endTitle(s.endCondition), gyr(s.finalAgeGyr)].filter(Boolean).join(" · ");
  }
  return s.universeName ? `From ${s.universeName}` : "From a universe that is gone";
}

/** A paragraph on what this echo is - the story it carries across. */
export function echoLore(echo) {
  const s = echo?.source || {};
  const where = s.universeName || "a universe that no longer exists";
  if (echo?.kind === "ascendant") {
    const deeds = [
      s.rescues > 0 && `you came down for them ${plural(s.rescues, "time")}`,
      s.uplifts > 0 && `you lifted them ${plural(s.uplifts, "time")}`,
    ].filter(Boolean);
    return `You raised ${s.designation || "them"} to the stars in ${where}${s.ageGyr ? `, ${s.ageGyr} Gyr in` : ""}.`
      + (deeds.length ? ` Along the way ${deeds.join(" and ")}.` : "")
      + " That universe is gone. Their signal is not - it crossed over, and it is still calling.";
  }
  if (echo?.kind === "remnant") {
    return `The ${s.label || "work"} you raised in ${where}. What reached this universe isn't the thing itself - it's its shape, pressed into a new cosmos like a fossil. Some of what it was made of came with it.`;
  }
  const tally = [
    s.civilizationsMet > 0 && `${plural(s.civilizationsMet, "civilization")} met`,
    s.civilizationsLost > 0 && `${s.civilizationsLost} lost`,
    s.ascended > 0 && `${s.ascended} ascended`,
  ].filter(Boolean);
  const how = s.endCondition ? endTitle(s.endCondition).toLowerCase() : "its end";
  return `${s.universeName || "A universe you kept"} came to ${how}${gyr(s.finalAgeGyr) ? ` at ${gyr(s.finalAgeGyr)}` : ""}.`
    + (tally.length ? ` ${tally.join(", ")}.` : "")
    + " This is the last light it ever gave off, and it fell here.";
}

/** What a remnant gives back, as "5 carbon · 4 oxygen". */
export function materialsText(materials) {
  if (!materials || typeof materials !== "object") return "";
  return Object.entries(materials)
    .filter(([, n]) => Number(n) > 0)
    .map(([m, n]) => `${n} ${m}`)
    .join(" · ");
}
