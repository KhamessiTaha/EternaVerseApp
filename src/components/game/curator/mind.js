// src/components/game/curator/mind.js
//
// The Curator's mind: one plain snapshot of the world (built from the
// universe and the HUD feed), and pure decisions over it: how it feels when
// nothing is happening, how much of its iris is lit, what it answers when
// asked, what changed since the last look, and how it reacts. No Phaser, no
// React, no storage: everything it needs is passed in, so it is testable.
import { civUnderSiege } from "../combat/fleetModel.js";
import { PHASE_ORDER } from "../world/cosmicProfile.js";
import { TIER_NAME, TIERS, ascensionOf } from "../content/ascension.js";
import {
  WHAT_NOW, ACROSS, HOW_PEOPLE, WHATS_THAT, POKE, REACT_LINES, REMEMBERED,
} from "./lines.js";
import { bestAdvice } from "./advisor.js";

const LIVING = new Set(["thriving", "war", "siege"]);
const tierName = (tier) => TIER_NAME[TIERS[tier]] || TIER_NAME.Type0;

/**
 * The world as the Curator sees it.
 * extra: { stillMs, lostAgoMs, answers, lastChosenId, directive, nameOf }
 *  - lastChosenId: the backend clears chosenCivId on extinction AND on
 *    ascension; the last id the overlay saw tells the two apart.
 *  - directive: currentDirective(getDirectivesDone()) ({ label, hint } | null).
 *  - nameOf: id -> display name (civDesignation); kept out of this module so
 *    it stays importable under node --test.
 */
export function buildCuratorWorld(universe, hudData, extra = {}) {
  const civs = universe?.civilizations || [];
  const wars = universe?.activeWars || [];
  const legacies = universe?.legacies || [];
  const nameOf = extra.nameOf || ((id) => id);

  const phase = PHASE_ORDER.indexOf(universe?.currentState?.cosmicPhase);
  const age = phase < 0 ? 0.5 : Math.max(0, Math.min(1, phase / (PHASE_ORDER.length - 1)));

  const chosenId = universe?.chosenCivId || null;
  const chosen = chosenId ? civs.find((c) => c.id === chosenId) : null;
  const lastId = extra.lastChosenId || null;
  const last = !chosen && lastId ? civs.find((c) => c.id === lastId) : null;

  let state = "none";
  let civ = null;
  if (chosen && !chosen.extinct) {
    civ = chosen;
    if (civUnderSiege(chosen, wars, civs)) state = "siege";
    else if (wars.some((w) => w.a === chosen.id || w.b === chosen.id)) state = "war";
    else state = "thriving";
  } else if (chosen?.extinct) {
    civ = chosen; state = "lost";
  } else if (lastId && legacies.some((l) => l.civId === lastId)) {
    civ = last; state = "ascended";
  } else if (last?.extinct) {
    civ = last; state = "lost";
  } else if (legacies.length > 0) {
    state = "ascended";
  }

  const { tier, within } = civ ? ascensionOf(civ) : { tier: 0, within: 0 };
  // Who your people are fighting, so the end of the war can say how it went.
  const war = civ && (state === "war" || state === "siege") ? wars.find((w) => w.a === civ.id || w.b === civ.id) : null;
  return {
    universeId: universe?._id ?? null,
    enemyId: war ? (war.a === civ.id ? war.b : war.a) : null,
    extinctIds: civs.filter((c) => c.extinct).map((c) => c.id),
    age,
    people: { state, id: civ?.id ?? null, name: civ ? nameOf(civ.id) : null, tier, within },
    stillMs: extra.stillMs ?? 0,
    lostAgoMs: extra.lostAgoMs ?? Infinity,
    answers: extra.answers || {},
    marks: hudData?.curatorMarks ?? {},
    situation: !!hudData?.situation,
    surge: !!hudData?.surge,
    comet: !!hudData?.lifeComet,
    directive: extra.directive ?? null,
    // For the advisor (curator/advisor.js): how the fabric holds, where
    // things are (scenes/universe/advisorSignals.js), and what the ship is doing.
    stability: universe?.currentState?.stabilityIndex ?? 1,
    signals: hudData?.advisor ?? null,
    cometMsLeft: hudData?.lifeComet?.msLeft ?? null,
    moving: !!(hudData?.travel?.moving || (hudData?.velocity ?? 0) > 60),
    surveyLeft: hudData?.advisor?.surveyLeft ?? null,
    hull: hudData?.hull ?? 100,
  };
}

/**
 * What happened between two looks at the world. The first look of a page
 * load (no `prev`) is only a new universe ("reset") if the Curator last
 * watched a different one (`lastSeen`, kept on the device); otherwise it
 * would startle at every reload.
 */
export function diffWorld(prev, next, { lastSeen = null } = {}) {
  if (!prev) return lastSeen && next.universeId && lastSeen !== next.universeId ? [{ kind: "reset" }] : [];
  if (prev.universeId !== next.universeId) return [{ kind: "reset" }];
  const out = [];
  const a = prev.people, b = next.people;
  const wasLiving = LIVING.has(a.state), isLiving = LIVING.has(b.state);
  if (isLiving && (!wasLiving || a.id !== b.id)) out.push({ kind: "choose" });
  else if (isLiving && wasLiving && b.tier > a.tier) out.push({ kind: "climb", data: { tier: b.tier } });
  if (wasLiving && b.state === "ascended") out.push({ kind: "ascend" });
  if (wasLiving && isLiving && a.id === b.id) {
    if (b.state === "war" && a.state !== "war") out.push({ kind: "war" });
    if (b.state === "siege" && a.state !== "siege") out.push({ kind: "siege" });
    // Back to peace: won if the enemy is gone, otherwise it was settled.
    // (A war lost is the "lost" event below.)
    if ((a.state === "war" || a.state === "siege") && b.state === "thriving") {
      const won = !!prev.enemyId && (next.extinctIds || []).includes(prev.enemyId);
      out.push({ kind: "warEnded", data: { how: won ? "won" : "brokered" } });
    }
  }
  if (b.state === "lost" && a.state !== "lost") out.push({ kind: "lost" });
  if (prev.age < 0.84 && next.age >= 0.84) out.push({ kind: "dusk" });
  return out;
}

/** How it feels when nothing is happening. */
export function baseMood(world) {
  const s = world.people?.state;
  if (world.stillMs > 9000) return "sleepy";
  if (s === "war" || s === "siege") return "worried";
  if (s === "lost") return world.lostAgoMs < 40000 ? "grief" : "wistful";
  if (s === "ascended") return "fond";
  if (world.age > 0.8) return "wistful";
  return "dry";
}

/** The iris: a quarter per tier, lit line by line within the current one. */
export function irisState(world) {
  const p = world.people || {};
  if (p.state === "ascended") return { lit: [1, 1, 1, 1] };
  if (!LIVING.has(p.state)) return { lit: [0, 0, 0, 0] };
  const lit = [0, 1, 2, 3].map((q) => {
    if (q < p.tier) return 1;
    if (q > p.tier) return 0;
    if (p.tier === 3) return 1;
    return p.tier === 0 ? Math.max(1 / 18, p.within) : p.within;
  });
  return { lit };
}

// A line that points at your people, made honest about scale: never a beam
// across scales, and a word on how to get there.
function acrossScales(world, text) {
  const mode = world.marks?.people?.mode;
  if (mode === "ascend") return text.replace("{point:people}", "") + ACROSS.ascend;
  if (mode === "descend") return text + ACROSS.descend;
  return text;
}

const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "What should I do now?" */
export function whatNow(world) {
  // Danger with a direction comes first: where the tear is, where your people are.
  const best = bestAdvice(world);
  if (best) return { text: best.script };
  const p = world.people || {};
  if (p.state === "none") return { text: world.marks?.civ ? WHAT_NOW.noneCiv : WHAT_NOW.none };
  if (p.state === "siege") return { text: acrossScales(world, WHAT_NOW.siege) };
  if (p.state === "war") return { text: acrossScales(world, WHAT_NOW.war) };
  if (p.state === "lost") return { text: WHAT_NOW.lost };
  if (p.state === "ascended") return { text: WHAT_NOW.ascended };
  if (world.situation || world.surge) return { text: WHAT_NOW.situation };
  if (world.comet) return { text: WHAT_NOW.comet };
  if (world.directive) {
    const d = world.directive;
    return { text: acrossScales(world, WHAT_NOW.directive(tierName(p.tier), d.label, capitalise(String(d.hint || "")).replace(/\.$/, ""))) };
  }
  return { text: acrossScales(world, WHAT_NOW.otherwise) };
}

/** "How are my people?" */
export function howPeople(world) {
  const p = world.people || {};
  if (p.state === "none") return { text: HOW_PEOPLE.none };
  if (p.state === "siege") return { text: acrossScales(world, HOW_PEOPLE.siege) };
  if (p.state === "war") return { text: acrossScales(world, HOW_PEOPLE.war) };
  if (p.state === "lost") return { text: HOW_PEOPLE.lost };
  if (p.state === "ascended") return { text: HOW_PEOPLE.ascended };
  if (p.tier === 3) return { text: acrossScales(world, HOW_PEOPLE.top) };
  return {
    text: acrossScales(world, HOW_PEOPLE.thriving(tierName(p.tier), HOW_PEOPLE.progress(p.within), HOW_PEOPLE.age(world.age))),
  };
}

/** "What is that?" — about whatever is under the pointer. */
export function whatsThat(world) {
  const h = world.marks?.hover;
  if (!h) return { text: WHATS_THAT.nothing };
  const name = h.name || "That";
  if (h.kind === "civ") return { text: h.mine ? WHATS_THAT.mine : WHATS_THAT.civ(h.name || "A people") };
  if (/black.?hole/i.test(`${h.objectClass || ""} ${h.category || ""}`)) return { text: WHATS_THAT.blackHole };
  if (h.kind === "anomaly") return { text: WHATS_THAT.anomaly };
  if (h.kind === "comet") return { text: WHATS_THAT.comet };
  if (h.kind === "event") return { text: WHATS_THAT.event };
  switch (h.category) {
    case "wonder": return { text: WHATS_THAT.wonder(name) };
    case "galaxy": return { text: WHATS_THAT.galaxy(name) };
    case "star": return { text: WHATS_THAT.star(name) };
    case "planet": return { text: WHATS_THAT.planet(name) };
    case "nebula": return { text: WHATS_THAT.nebula };
    default: return { text: WHATS_THAT.other(name) };
  }
}

/** Being poked: the nth click in a quick run. */
export function pokeReply(count, { poked7Before = false } = {}) {
  if (count === 1) return { openMenu: true };
  if (count === 3) return { line: POKE.three, act: "roll" };
  if (count === 5) return { line: POKE.five };
  if (count >= 7) return poked7Before ? { act: "roll" } : { line: POKE.seven, setFlag: "poked7" };
  return {};
}

// A remembered answer's line, if the player answered that question.
const remembered = (world, id) => {
  const i = world?.answers?.[id];
  return Number.isInteger(i) ? REMEMBERED[id]?.[i] : undefined;
};
const pickOne = (lines) => lines[Math.floor(Math.random() * lines.length)];

const REACTIONS = {
  hit:       { mood: "worried", act: "flinch", holdMs: 2500, focus: "ship", line: () => pickOne(REACT_LINES.hit), lineChance: 0.25 },
  die:       { mood: "surprised", act: "squeeze", holdMs: 4000, lineChance: 0 },
  supernova: { mood: "awe", act: "startle", holdMs: 5000, point: "event", lineChance: 0 },
  wonder:    { mood: "delighted", act: "startle", holdMs: 5000, line: (w) => remembered(w, "best-moment"), lineChance: 1 },
  blackhole: { mood: "afraid", act: "startle", holdMs: 4000, line: () => REACT_LINES.blackhole, lineChance: 0.3 },
  slingshot: { mood: "delighted", act: "dizzy", holdMs: 3000, lineChance: 0 },
  boost:     { mood: "surprised", holdMs: 900, lineChance: 0 },
  scanStart: { mood: "thinking", holdMs: 2500, lineChance: 0 },
  scanDone:  { mood: "curious", holdMs: 2500, lineChance: 0 },
  warmer:    { mood: "sly", holdMs: 2000, lineChance: 0 },
  colder:    { mood: "skeptical", holdMs: 2000, lineChance: 0 },
  choose:    { mood: "fond", act: "sweep", holdMs: 6000, point: "people", line: (w) => remembered(w, "first-fire") ?? REACT_LINES.choose, lineChance: 1, force: true },
  climb:     { mood: "proud", act: "sweep", holdMs: 6000, point: "people", line: (w) => remembered(w, "slow-or-fast"), lineChance: 1 },
  ascend:    { mood: "laughing", act: "tears", holdMs: 8000, point: "people", line: (w) => remembered(w, "love-or-project") ?? REACT_LINES.ascend, lineChance: 1, force: true },
  war:       { mood: "worried", holdMs: 5000, point: "people", line: (w) => remembered(w, "intervene"), lineChance: 1 },
  siege:     { mood: "warning", holdMs: 5000, point: "people", lineChance: 0 },
  lost:      { mood: "grief", holdMs: 8000, line: (w) => (w?.answers?.["people-or-numbers"] === 0 ? REACT_LINES.lostRemember : undefined), lineChance: 1, force: true },
  dusk:      { mood: "wistful", holdMs: 6000, line: (w) => remembered(w, "afraid-of-dark") ?? REACT_LINES.dusk, lineChance: 1, force: true },
  learned:   { mood: "delighted", holdMs: 3500, lineChance: 0 },
  reset:     { mood: "surprised", act: "startle", holdMs: 1500, line: (w) => remembered(w, "remember-me"), lineChance: 1 },
  sealStreak:       { mood: "proud", holdMs: 3000, line: (w, d) => (REACT_LINES.sealStreak[d?.n] ? pickOne(REACT_LINES.sealStreak[d.n]) : undefined), lineChance: 1 },
  perfectGame:      { mood: "delighted", holdMs: 3000, line: () => pickOne(REACT_LINES.perfectGame), lineChance: 0.5 },
  failedGame:       { mood: "worried", holdMs: 3000, line: () => pickOne(REACT_LINES.failedGame), lineChance: 0.6 },
  shipsLost3:       { mood: "annoyed", act: "roll", holdMs: 3500, line: () => pickOne(REACT_LINES.shipsLost3), lineChance: 1 },
  welcomeBack:      { mood: "surprised", holdMs: 3000, line: () => pickOne(REACT_LINES.welcomeBack), lineChance: 1 },
  descend:          { mood: (d) => (d?.scale === "system" ? "curious" : "awe"), holdMs: 3500, line: (w, d) => pickOne(REACT_LINES.descend[d?.scale] ?? REACT_LINES.descend.galaxy), lineChance: 0.5 },
  rise:             { mood: "dry", holdMs: 2500, line: () => pickOne(REACT_LINES.rise), lineChance: 0.35 },
  firstGame:        { mood: "curious", act: "startle", holdMs: 3000, line: () => REACT_LINES.firstGame, lineChance: 1 },
  warEnded:         { mood: (d) => ({ won: "proud", lost: "grief" })[d?.how] ?? "fond", holdMs: 5000, point: "people", line: (w, d) => REACT_LINES.warEnded[d?.how], lineChance: 1, force: true },
  scanStreakBroken: { mood: "wistful", holdMs: 2500, line: () => REACT_LINES.scanStreakBroken, lineChance: 0.5 },
  rareFind:         { mood: "awe", act: "startle", holdMs: 4000, line: () => REACT_LINES.rareFind, lineChance: 1 },
  scan100:          { mood: "proud", holdMs: 3500, line: () => REACT_LINES.scan100, lineChance: 1 },
};
export const REACTION_KINDS = Object.keys(REACTIONS);

/** How it reacts to `kind`: its face, where it looks, and maybe a line. */
export function reaction(kind, data, world) {
  const r = REACTIONS[kind];
  if (!r) return null;
  const { line, mood, ...rest } = r;
  return { ...rest, mood: typeof mood === "function" ? mood(data) : mood, line: line ? line(world, data) : undefined };
}
