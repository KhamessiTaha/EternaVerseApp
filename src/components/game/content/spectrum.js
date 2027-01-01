// The spectrum of what you know: one spectral line per system, in spectrum
// order. Six start lit (players find them on their own); six start dark and
// are taught by a Curator moment the first time play reaches them.
//
// This file is the single source of the copy: riddles, card bodies, actions
// and each moment's Curator line (3c script format). `**word**` in a card body
// marks words drawn in star white.

import { UPGRADE_TRACKS } from "./upgradeCatalog.js";
import { requirementFor, canAfford } from "./recipes.js";
import { MATERIALS } from "../world/materials.js";

export const SPECTRUM = [
  { id: "map", name: "Map", key: "M", color: "#8AAEFF", x: 0.04, known: true, panel: "map" },
  {
    id: "matter", name: "Matter", key: "I", color: "#F5BA4E", x: 0.115, known: false, panel: "materials",
    riddle: "A dying star is worth flying toward.",
    body: "You took **iron** from a dying star. Everything the universe forges, you can carry, and everything you carry can be **spent**.",
    act: "See what you carry",
  },
  { id: "peoples", name: "Peoples", key: "B", color: "#72DBBB", x: 0.2, known: true, panel: "locator" },
  {
    id: "crafting", name: "Crafting", key: "U", color: "#8AAEFF", x: 0.29, known: false, panel: "outfitting",
    riddle: "What you carry could become something.",
    body: "Research designs a part. **Matter builds it.** Iron makes engines, gold makes optics, and the best of each needs what only an old universe has made.",
    act: "Make something",
  },
  { id: "codex", name: "Codex", key: "C", color: "#EEE8DA", x: 0.355, known: true, panel: "codex" },
  {
    id: "elements", name: "Where atoms come from", short: "Elements", key: "I", color: "#EEE8DA", x: 0.445, known: false, panel: "materials",
    riddle: "Gold isn't made in stars.",
    body: "Hydrogen from the Big Bang. Iron from dying stars. **Gold only from colliding ones.** A young universe simply has not made what an old one has.",
    act: "See where yours came from",
  },
  { id: "chronicle", name: "Chronicle", key: "L", color: "#ABA597", x: 0.53, known: true, panel: "chronicle" },
  {
    id: "beacons", name: "Beacons", key: "I", color: "#4EC9E0", x: 0.61, known: false, panel: "materials",
    riddle: "Some lights are remembered after the universe that holds them.",
    body: "A fixed light, built from matter, planted where you choose. It is copied to your name, and **the Warden remembers it** after this universe ends.",
    act: "Build one",
  },
  { id: "hangar", name: "Hangar", key: "H", color: "#EEE8DA", x: 0.685, known: true, panel: "hangar" },
  {
    id: "monuments", name: "Monuments", key: "I", color: "#DFA73F", x: 0.775, known: false, panel: "materials",
    riddle: "Some places deserve to be remembered.",
    body: "Raised where something happened, carrying a line of the record with it. **Gold makes them rare**, and the Warden will remember it.",
    act: "Raise one",
  },
  { id: "objectives", name: "Objectives", key: "O", color: "#C9B7FF", x: 0.855, known: true, panel: "missions" },
  {
    id: "self", name: "The Self", key: "J", color: "#C9B7FF", x: 0.95, known: false, panel: "self",
    riddle: "Something is keeping track of who you are becoming.",
    body: "Every choice pulls you toward a self: **the Observer, the Wanderer, the Gardener, the Unmaker.** That one just pulled you one way.",
    act: "See who you are becoming",
  },
];

export const HIDDEN_IDS = SPECTRUM.filter((l) => !l.known).map((l) => l.id);

/** A moment never plays before its prerequisites are lit. */
export const PREREQS = { crafting: ["matter"], beacons: ["matter"], monuments: ["matter"] };

const BY_ID = new Map(SPECTRUM.map((l) => [l.id, l]));
export const lineFor = (id) => BY_ID.get(id) ?? null;

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const numberWord = (n) => WORDS[n] ?? String(n);

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const PART = { thrusters: "engine", boostReactor: "boost reactor", scanner: "scanner", containment: "containment rig" };

/** The cheapest ship part your matter can build right now, or null. */
export function cheapestAffordable(universe) {
  const materials = universe?.materials || {};
  let best = null;
  for (const track of Object.keys(UPGRADE_TRACKS)) {
    const req = requirementFor(track, num(universe?.upgrades?.[track]));
    if (!req || !canAfford(materials, req).ok) continue;
    const units = Object.values(req).reduce((a, b) => a + b, 0);
    if (!best || units < best.units) best = { track, req, units };
  }
  return best;
}

/** The crafting moment's words; the voice catalog fills the part names in. */
export const SHIP_PARTS = [...Object.values(PART), "part"];
export const craftingScript = (countWord, name, part) =>
  `{sly}{point:ship}You are carrying ${countWord} ${name}.{p}{fond} That is a better ${part},{p} if you want one.`;

/** The Curator's line for a moment, filled from the world. */
export function momentLine(id, { universe, marks, why } = {}) {
  const m = universe?.materials || {};
  switch (id) {
    case "matter":
      return "{worried}{point:event}That star is dying.{p}{curious} Fly close before it goes, warden.{p} It is full of iron,{p} and iron is what things are made of.";
    case "crafting": {
      const best = cheapestAffordable(universe);
      if (!best) return null;
      const el = Object.keys(best.req)[0];
      const name = (MATERIALS[el]?.label ?? el).toLowerCase();
      return craftingScript(numberWord(num(m[el])), name, PART[best.track] ?? "part");
    }
    case "beacons":
      return marks?.place?.on
        ? "{awe}{point:place}This place.{pp}{wistful} You could plant a light here.{p}{fond} It would still be burning when this universe is gone."
        : "{awe}Anywhere you like.{pp}{wistful} You could plant a light here.{p}{fond} It would still be burning when this universe is gone.";
    case "elements":
      return num(m.gold) > 0
        ? "{surprised}{point:event}Two dead stars just collided.{pp}{awe} That light is gold being made."
        : "{surprised}{point:event}Two dead stars just collided.{pp}{awe} That light is gold being made,{p} for the first time in this universe.";
    case "monuments":
      return `{proud}Gold, and ${numberWord(num(m.iron))} iron.{p} Enough for a monument.{p}{fond} Raise it somewhere something happened.`;
    case "self":
      return why === "aggression"
        ? "{wistful}{point:people}You burned them.{p}{thinking} I noticed.{pp} It is making you into something."
        : "{thinking}{point:people}You turned toward them.{p}{curious} I have noticed you do that.{pp}{fond} It is making you into something.";
    default:
      return null;
  }
}

/** What the Curator says when asked about a dark line: its riddle, nothing more. */
export const darkAskLine = (id) => `{sly}That dark line?{p}{thinking} ${lineFor(id)?.riddle ?? ""}`;

export const WHOLE_LINE = "{fond}Your spectrum is whole, warden.{p}{wistful} Every line that was dark, you found.{pp}{sly} The universe is not done with you, though.";
