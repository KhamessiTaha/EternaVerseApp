// src/components/game/curator/voiceCatalog.js
//
// Every fixed line the Curator can say, and the chunks George's voice is baked
// in. The bake (scripts/voice/bake.mjs) renders one file per chunk piece into
// public/voice/; the coverage test checks each has one. Lines are walked out
// of the content modules: strings, arrays, objects, and template functions,
// which are called with every value in their domain (below). A value with no
// domain, such as a generated name, is passed as DYN: the chunk that holds it
// is marked dynamic and types silently while the rest of the line is voiced.

import { CURATOR, MUSINGS, TIPS, deriveMood } from "../narrator.js";
import * as LINES from "./lines.js";
import { CURATOR_PROMPTS } from "../content/curatorPrompts.js";
import { SPECTRUM, WHOLE_LINE, momentLine, darkAskLine, craftingScript, SHIP_PARTS } from "../content/spectrum.js";
import { ACHIEVEMENT_CATALOG } from "../content/achievements.js";
import { DIRECTIVES } from "../content/directives.js";
import { TIER_NAME } from "../content/ascension.js";
import { WONDER_KINDS } from "../world/wonders.js";
import { WONDER_SETS, GRAND_SET } from "../world/wonderSets.js";
import { MATERIALS } from "../world/materials.js";
import { CLASSIFY_BUCKETS } from "../world/classifyModel.js";
import { ARTIFACTS } from "../content/artifacts.js";
import { REMNANT_LINES } from "../content/forge.js";
import { LIFE_COMPLETE_LINE } from "../content/cometChemistry.js";
import { ANAMNESIS_LINE } from "../content/revelations.js";
import { INSIGHTS } from "../content/insights.js";
import { MEMORIES } from "../content/memories.js";
import { UPGRADE_TRACKS } from "../content/upgradeCatalog.js";
import { ADVISOR } from "./advisorLines.js";
import { chunkLine } from "./chunks.js";
import { parseLine } from "./script.js";
import { DYN, spokenForm, voiceKey } from "./spoken.js";

/** A generated number: compares as `n`, reads as DYN. */
export function dynNumber(n) {
  const v = new Number(n);
  v.toString = () => DYN;
  return v;
}

// What the event call sites pass as `dir` (the compass helpers in
// CosmicEventSystem and LifeCometSystem).
const DIRS = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
const dirs = DIRS.map((d) => [d]);
const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const setLabels = [...WONDER_SETS, GRAND_SET].map((s) => [s.label]);
const tierNames = Object.values(TIER_NAME);
const progressOut = [0, 0.3, 0.5, 0.8, 0.95].map((w) => LINES.HOW_PEOPLE.progress(w));
const ageOut = [0.3, 0.7, 0.9].map((a) => LINES.HOW_PEOPLE.age(a));
const echoCounts = [];
for (const a of [0, 1, dynNumber(2)]) for (const r of [0, 1, dynNumber(2)]) for (const e of [0, 1, dynNumber(2)]) {
  if (a || r || e) echoCounts.push([{ ascendant: a, remnant: r, elegy: e }]);
}
const people = (n) => Array.from({ length: n }, () => ({ designation: DYN }));
// The advisor's bearings (advisor.js bearingWords).
const BEARINGS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]
  .flatMap((dir) => ["close by", "a few sectors out", "far out"].map((far) => [dir, far]));

/** Argument tuples per template path. */
export const DOMAINS = {
  "CURATOR.events.supernova": dirs,
  "CURATOR.events.merger": dirs,
  "CURATOR.events.comet": dirs,
  "CURATOR.events.derelict": dirs,
  "CURATOR.lifeComet.announce": dirs,
  "CURATOR.achievement": ACHIEVEMENT_CATALOG.map((a) => [a.title]),
  "CURATOR.hunt.setComplete": setLabels,
  "CURATOR.hunt.rumour.forSet": setLabels,
  "CURATOR.daily.complete": [[1], [dynNumber(2)]],
  "CURATOR.echo.arrival": echoCounts,
  "CURATOR.pantheonEcho": [1, 2, 3, 4, 5].map((n) => [people(n)]),
  "CURATOR.worksEcho": [[[{ label: DYN, universeName: DYN }]], [[{ label: DYN }]]],
  "CURATOR.lines.directiveDone": DIRECTIVES.map((d) => [d.label, d.reward]),
  "CURATOR.lines.materialFirst": Object.values(MATERIALS).filter((m) => m.tell).map((m) => [m.tell]),
  "CURATOR.lines.certified": CLASSIFY_BUCKETS.map((b) => [String(b.full ?? b.id).toLowerCase()]),
  "WHAT_NOW.directive": tierNames.flatMap((t) => DIRECTIVES.map((d) => [t, d.label, capitalise(String(d.hint || "")).replace(/\.$/, "")])),
  "ADVISOR.stability60": BEARINGS,
  "ADVISOR.stability45": BEARINGS,
  "ADVISOR.stability30": BEARINGS,
  "ADVISOR.people.war": BEARINGS,
  "ADVISOR.people.siege": BEARINGS,
  "ADVISOR.salvage": BEARINGS,
  "ADVISOR.wrongWay": BEARINGS,
  "ADVISOR.comet": BEARINGS,
  "ADVISOR.aimless.lead": BEARINGS,
  "ADVISOR.aimless.notable": BEARINGS,
  "ADVISOR.afford": Object.values(UPGRADE_TRACKS).map((u) => [u.label]),
  "ADVISOR.aimless.directive": DIRECTIVES.map((d) => [d.label]),
  "HOW_PEOPLE.thriving": tierNames.flatMap((t) => progressOut.flatMap((p) => ageOut.map((a) => [t, p, a]))),
};

// Helpers the templates above use, not lines of their own.
const SKIP = new Set(["HOW_PEOPLE.progress", "HOW_PEOPLE.age", "ASK.options"]);
// Long-form lines, allowed more room than one breath.
const STORY = [
  "CURATOR.purpose", "CURATOR.pantheonEcho", "CURATOR.worksEcho", "CURATOR.echo",
  // The Self's rare revelations: a recovered memory, an insight, the last remembering.
  "world.memories", "world.insights", "world.anamnesis",
];

function walk(value, path, out) {
  if (SKIP.has(path) || value == null) return;
  if (typeof value === "string") { out.push({ id: path, script: value }); return; }
  if (Array.isArray(value)) { value.forEach((v, i) => walk(v, `${path}[${i}]`, out)); return; }
  if (typeof value === "function") {
    const tuples = DOMAINS[path] ?? [Array.from({ length: Math.max(1, value.length) }, () => DYN)];
    tuples.forEach((args, i) => {
      let result;
      try { result = value(...args); } catch (err) { throw new Error(`voiceCatalog: ${path} needs a domain (${err.message})`); }
      walk(result, tuples.length > 1 ? `${path}(${i})` : `${path}()`, out);
    });
    return;
  }
  if (typeof value === "object") {
    // An entry with a shorter script: only the script is said (`more` is for the log).
    if (typeof value.script === "string") { out.push({ id: path, script: value.script }); return; }
    for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, out);
  }
}

/** Where the lines come from. Later tasks append their modules here. */
export const CATALOG_SOURCES = [
  () => ({ CURATOR, MUSINGS, TIPS }),
  () => {
    const { ASK, ...rest } = LINES;
    return { ASK: { text: ASK.text }, ...rest };
  },
  () => ({
    prompts: Object.fromEntries(CURATOR_PROMPTS.map((p) => [p.id, { text: p.text, reply: p.options.map((o) => o.reply) }])),
  }),
  () => {
    const moments = {
      matter: momentLine("matter", {}),
      crafting: SHIP_PARTS.map((part) => craftingScript(DYN, DYN, part)),
      beacons: [momentLine("beacons", { marks: { place: { on: true } } }), momentLine("beacons", { marks: {} })],
      elements: [0, 1].map((gold) => momentLine("elements", { universe: { materials: { gold } } })),
      monuments: Array.from({ length: 41 }, (_, iron) => momentLine("monuments", { universe: { materials: { iron } } })),
      self: ["aggression", "care"].map((why) => momentLine("self", { why })),
    };
    return {
      spectrum: {
        moment: moments,
        darkAsk: Object.fromEntries(SPECTRUM.map((l) => [l.id, darkAskLine(l.id)])),
        whole: WHOLE_LINE,
      },
    };
  },
  () => ({
    world: {
      wonders: WONDER_KINDS.map((k) => k.curator).filter(Boolean),
      artifacts: Object.values(ARTIFACTS).map((a) => a.line).filter(Boolean),
      remnants: REMNANT_LINES,
      lifeComplete: LIFE_COMPLETE_LINE,
      anamnesis: ANAMNESIS_LINE,
      insights: INSIGHTS.map((i) => i.text).filter(Boolean),
      memories: MEMORIES.map((m) => m.text).filter(Boolean),
    },
  }),
  () => ({ ADVISOR }),
];

let scriptsCache = null;
/** @returns {Array<{ id: string, script: string, story?: boolean }>} */
export function catalogScripts() {
  if (scriptsCache) return scriptsCache;
  const out = [];
  for (const source of CATALOG_SOURCES) {
    for (const [k, v] of Object.entries(source())) walk(v, k, out);
  }
  for (const s of out) if (STORY.some((p) => s.id === p || s.id.startsWith(`${p}.`) || s.id.startsWith(`${p}[`) || s.id.startsWith(`${p}(`))) s.story = true;
  scriptsCache = out;
  return out;
}

/** The mood the voice renders a line at: its own first mood, or the one its words suggest. */
export const voiceMoodOf = (script) => {
  const parsed = parseLine(script);
  return parsed.lead.mood || deriveMood(parsed.plain);
};

let chunksCache = null;
/**
 * One entry per piece George says, with `key: null` for a chunk that holds a
 * generated value (it types silently).
 * @returns {Array<{ id: string, key: string|null, mood: string|null, pieces: object[]|null, dynamic: boolean }>}
 */
export function catalogChunks() {
  if (chunksCache) return chunksCache;
  const out = [];
  for (const s of catalogScripts()) {
    const lineMood = voiceMoodOf(s.script);
    chunkLine(s.script).forEach((c, ci) => {
      const mood = c.mood ?? lineMood;
      const pieces = spokenForm(c.text);
      if (pieces === null) { out.push({ id: `${s.id}#${ci}`, key: null, mood, pieces: null, dynamic: true }); return; }
      pieces.forEach((p, pi) => out.push({
        id: `${s.id}#${ci}.${pi}`, key: voiceKey(p, mood), mood, pieces: [p], dynamic: false,
      }));
    });
  }
  chunksCache = out;
  return out;
}
