// src/components/game/curator/advisor.js
//
// The advisor: the Curator saying where things are. It watches the world
// snapshot (mind.js buildCuratorWorld, with the scene's vectors in
// world.signals, scenes/universe/advisorSignals.js) and, now and then, points:
// the nearest awake tear when the fabric thins, salvage when the hull is
// failing, the way back when the player turns away from a situation. Pure:
// the caller keeps the memory and passes the clock.

import { compassOf } from "../world/rumours.js";
import { CHUNK_SIZE } from "../constants.js";
import { ADVISOR } from "./advisorLines.js";

const RULE_COOLDOWN_MS = 90000;
const ADVISOR_COOLDOWN_MS = 25000;
const AIMLESS_MS = 90000;
const WRONG_WAY_WINDOW_MS = 10000;
const FAR_SECTORS = 5;

const DIR_WORD = {
  N: "north", NE: "north-east", E: "east", SE: "south-east",
  S: "south", SW: "south-west", W: "west", NW: "north-west",
};

// Stability bands, worst first.
const BANDS = [
  { id: "stability30", below: 0.3, urgency: "alert" },
  { id: "stability45", below: 0.45, urgency: "event" },
  { id: "stability60", below: 0.6, urgency: "event" },
];

/** A vector from the player, in words. Screen y points down. */
export function bearingWords(dx, dy) {
  const sectors = Math.hypot(dx, dy) / CHUNK_SIZE;
  const far = sectors <= 1 ? "close by" : sectors <= FAR_SECTORS ? "a few sectors out" : "far out";
  return { dir: DIR_WORD[compassOf(Math.atan2(dy, dx))], far };
}

const sectorsTo = (v) => Math.hypot(v.dx, v.dy) / CHUNK_SIZE;
const toward = (line, v) => { const { dir, far } = bearingWords(v.dx, v.dy); return line(dir, far); };

export function createAdvisorMemory() {
  return {
    lastAt: -Infinity,       // the advisor last spoke
    ruleAt: {},              // each rule last spoke
    lastStability: null,     // stability at the last look
    stabilityDue: null,      // a band crossed and not yet said
    afforded: new Set(),     // upgrade labels already named
    surveyed: new Set(),     // survey tasks already named
    activityAt: null,        // the player last did something
    stillAt: null,           // the player last stood still
    sitSamples: [],          // { t, d } distances to the situation
  };
}

/** The player did something on purpose (scanned, swept, sealed...). */
export function noteActivity(memory, now) {
  memory.activityAt = now;
}

// Each rule: (world, memory|null, now) -> { script, urgency, topic? } | null.
// With no memory (bestAdvice) a rule answers from the world alone.
const RULES = [
  {
    id: "stability",
    check(w, m) {
      const s = w.stability ?? 1;
      const anomaly = w.signals?.anomaly;
      const band = m ? BANDS.find((b) => b.id === m.stabilityDue) : BANDS.find((b) => s < b.below);
      if (!band || !anomaly || s >= band.below) return null;
      return { id: band.id, script: toward(ADVISOR[band.id], anomaly), urgency: band.urgency };
    },
    said(m) { m.stabilityDue = null; },
  },
  {
    id: "people",
    check(w) {
      const state = w.people?.state;
      const v = w.signals?.people;
      if ((state !== "war" && state !== "siege") || !v || sectorsTo(v) <= FAR_SECTORS) return null;
      return { script: toward(ADVISOR.people[state], v), urgency: state === "siege" ? "alert" : "event" };
    },
  },
  {
    id: "salvage",
    check(w) {
      const v = w.signals?.salvage;
      if ((w.hull ?? 100) >= 35 || !v || sectorsTo(v) > FAR_SECTORS) return null;
      return { script: toward(ADVISOR.salvage, v), urgency: "event", topic: "hull" };
    },
  },
  {
    id: "wrongWay",
    needsMemory: true,
    check(w, m, now) {
      const v = w.signals?.situation;
      if (!(w.situation || w.surge) || !v) return null;
      const d = Math.hypot(v.dx, v.dy);
      const oldest = m.sitSamples.find((s) => s.t >= now - WRONG_WAY_WINDOW_MS);
      if (!oldest || d - oldest.d <= CHUNK_SIZE) return null;
      return { script: toward(ADVISOR.wrongWay, v), urgency: "event" };
    },
    said(m) { m.sitSamples = []; },
  },
  {
    id: "comet",
    check(w) {
      const v = w.signals?.water;
      if (w.cometMsLeft == null || w.cometMsLeft >= 60000 || !v) return null;
      return { script: toward(ADVISOR.comet, v), urgency: "event", topic: "comet" };
    },
  },
  {
    id: "rumourNear",
    check(w) {
      if (!w.signals?.leadInside || w.signals.swept) return null;
      return { script: ADVISOR.rumourNear, urgency: "event" };
    },
  },
  {
    id: "afford",
    chatter: true,
    check(w, m) {
      const label = w.signals?.affordable?.label;
      if (!label || w.surge || w.people?.state === "siege" || m.afforded.has(label)) return null;
      return { script: ADVISOR.afford(label), urgency: "chatter", label };
    },
    said(m, r) { m.afforded.add(r.label); },
  },
  {
    id: "survey",
    chatter: true,
    check(w, m) {
      const label = w.surveyLeft?.label;
      if (!label || m.surveyed.has(label)) return null;
      return { script: ADVISOR.survey(label), urgency: "chatter", label };
    },
    said(m, r) { m.surveyed.add(r.label); },
  },
  {
    id: "aimless",
    chatter: true,
    check(w, m, now) {
      if (!w.moving) return null;
      const since = Math.max(m.activityAt ?? now, m.stillAt ?? -Infinity);
      if (now - since < AIMLESS_MS) return null;
      const s = w.signals || {};
      const script = w.directive?.label ? ADVISOR.aimless.directive(w.directive.label)
        : s.lead ? toward(ADVISOR.aimless.lead, s.lead)
          : s.notable ? toward(ADVISOR.aimless.notable, s.notable)
            : null;
      return script ? { script, urgency: "chatter" } : null;
    },
    said(m, r, now) { m.activityAt = now; },
  },
];

// What the advisor keeps in mind between looks, before any rule is asked.
function observe(w, m, now) {
  if (m.activityAt == null) m.activityAt = now;
  if (!w.moving) m.stillAt = now;
  const s = w.stability ?? 1;
  if (m.lastStability != null) {
    // The worst band crossed since the last look.
    const crossed = BANDS.find((b) => m.lastStability >= b.below && s < b.below);
    if (crossed) m.stabilityDue = crossed.id;
  }
  // A band climbed back out of is no longer news.
  const due = BANDS.find((b) => b.id === m.stabilityDue);
  if (due && s >= due.below) m.stabilityDue = null;
  m.lastStability = s;
  const v = w.signals?.situation;
  if ((w.situation || w.surge) && v) {
    m.sitSamples.push({ t: now, d: Math.hypot(v.dx, v.dy) });
    m.sitSamples = m.sitSamples.filter((x) => x.t >= now - WRONG_WAY_WINDOW_MS);
  } else {
    m.sitSamples = [];
  }
}

/**
 * The first rule that is due and off its cooldowns (90 s each, 25 s across
 * the advisor), or null. Call it on every look: it also keeps the memory.
 * With `chatter: false` (the player asked for quiet) the chatty rules are
 * passed over without being used up.
 * @returns {{ id: string, script: string, urgency: string, topic?: string } | null}
 */
export function advise(world, memory, now, { chatter = true } = {}) {
  observe(world, memory, now);
  if (now - memory.lastAt < ADVISOR_COOLDOWN_MS) return null;
  for (const rule of RULES) {
    if (rule.chatter && !chatter) continue;
    const r = rule.check(world, memory, now);
    if (!r) continue;
    const id = r.id ?? rule.id;
    if (now - (memory.ruleAt[id] ?? -Infinity) < RULE_COOLDOWN_MS) continue;
    memory.ruleAt[id] = now;
    memory.lastAt = now;
    rule.said?.(memory, r, now);
    const out = { id, script: r.script, urgency: r.urgency };
    if (r.topic) out.topic = r.topic;
    return out;
  }
  return null;
}

/**
 * The most pressing thing to point at right now, for "What should I do now?".
 * Ignores cooldowns; only the rules about danger and direction, never the
 * chatty ones.
 */
export function bestAdvice(world) {
  for (const rule of RULES) {
    if (rule.chatter || rule.needsMemory) continue;
    const r = rule.check(world, null, 0);
    if (r) return { script: r.script };
  }
  return null;
}
