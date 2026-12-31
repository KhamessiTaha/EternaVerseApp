// src/components/game/curator/menuLines.js
//
// What the Curator says on the main menu, and the rules for saying it. The
// copy is the approved prototype's (docs/superpowers/specs/2026-12-31-one-
// world-prototype.js) with one change: three of its lines stated invented
// facts ("the siege in the Vale", "Five Wonders", "thirteen billion years").
// Here those are built from the real universe, because the Curator only says
// true things. Pure; the menu's hook (menu/useMenuCurator.js) performs it.
import { MOODS } from "./moods.js";

const L = (text, mood) => ({ text, mood });

// Fixed lines, by state and by what the player rests on. Lines that depend on
// the universe are in FACT_LINES below.
const MENU_LINES = {
  alive: {
    universe: L("Look before you leap. I always do. The looking part, anyway.", "proud"),
    shared: L("Other wardens? Not yet. I'm still building them a door.", "thinking"),
    warden: L("Ah. You. My favourite subject. Don't tell the others.", "fond"),
    settings: L("Fiddle all you like. The stars won't notice.", "dry"),
    quit: L("Go on. I'll keep an eye on it. I am mostly eye.", "wistful"),
    "panel:warden": L("Everything here survives the end. Including me. Lucky you.", "fond"),
  },
  dead: {
    shared: L("Not yet. Not even for this.", "thinking"),
    warden: L("It ended. You didn't. That's the arrangement.", "fond"),
    settings: L("Adjust the volume of silence, if you like.", "dry"),
    quit: L("I'll stay with it a while. Someone should.", "grief"),
    "panel:memorial": L("I watched every star go out. I'll watch the last one too.", "grief"),
  },
  none: {
    begin: L("Oh? Go on, then. I've been waiting forever. Literally.", "curious"),
    shared: L("Nobody else out here yet. Just us and the dark.", "thinking"),
    warden: L("Still you. Good. I'd hate to start over twice.", "fond"),
    settings: L("Nothing to see, but by all means, make it sharper.", "dry"),
    quit: L("Nothing to save. Nothing to lose. Restful, really.", "sleepy"),
  },
};

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const SPAN = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];

function spanWords(gyr) {
  // Whole billions it actually lived - never rounded up past the truth.
  const n = Math.floor(Number(gyr) || 0);
  if (n < 1) return "less than a billion years";
  return `${n < SPAN.length ? SPAN[n] : n} billion years`;
}

const FACT_LINES = {
  alive: {
    continue: ({ wars = 0 }) => L(wars > 0 ? "Your ship is where you left it. So is the war." : "Your ship is where you left it.", "curious"),
    "panel:universe": ({ wonders = 0 }) => (wonders > 0
      ? L(`${COUNT[wonders] ?? wonders} ${wonders === 1 ? "Wonder" : "Wonders"} found. They're circling me, if you hadn't noticed.`, "proud")
      : L("No Wonders yet. When you find one, it'll circle me.", "proud")),
  },
  dead: {
    memorial: ({ finalAgeGyr = 0 }) => L(`Read it slowly. It took ${spanWords(finalAgeGyr)} to write.`, "wistful"),
  },
};

export const GREET = {
  alive: L("You're back. Nothing moved while you were gone. I checked.", "dry"),
  dead: L("It's over. I watched every star go out. Someone should.", "grief"),
  none: L("Mm. Nothing to watch yet. Wake me when there's light.", "sleepy"),
};

export const PANEL_MOOD = { universe: "proud", memorial: "wistful", warden: "fond", settings: "dry", quit: "wistful", begin: "curious" };
export const BASE_MOOD = { alive: "dry", dead: "grief", none: "sleepy", error: "worried", loading: "sleepy" };
export const ITEM_MOOD = {
  continue: "curious", universe: "proud", shared: "thinking", warden: "fond", settings: "dry",
  quit: "wistful", memorial: "wistful", begin: "curious", retry: "worried",
};

export const EVENT_LINES = {
  giveup: L("You'd end it? It's yours to end. I only watch.", "worried"),
  born: L("Oh. Oh, look at that. Again.", "awe"),
};
export const IDLE_LINE = L("Still there? Take your time. I'm very good at waiting.", "dry");
export const WAKE_LINE = L("Hm? I wasn't asleep. I was resting my lens.", "flustered");
export const COMET_LINE = L("A comet. Make a wish. I'd make one, but I'm busy watching it.", "delighted");
export const POKES = [
  L("Ow. I'm right here, you know.", "surprised"),
  L("That's my lens.", "annoyed"),
  L("Fine. I'm awake. I'm always awake.", "skeptical"),
];
export const POKE_ASLEEP = L("Mm? Oh. Nothing to see yet. Begin something.", "curious");
export const UNFOUND_WONDER_LINE = L("Not found yet. It's out there somewhere. I'm not telling.", "sly");

// The twelve Wonders of the Hunt (world/wonders.js ids): what the Curator thinks of each.
export const WONDER_LINES = {
  einsteinRing: "Light bent all the way round a galaxy. Showing off, frankly.",
  bulletCluster: "Two clusters, one collision, a billion years of mess.",
  bhBinary: "Two black holes, waltzing. One of them leads.",
  blazar: "A jet pointed straight at us. Rude, but bright.",
  frb: "A millisecond scream. Nobody knows why. I have a theory.",
  magnetar: "The strongest magnet there is. Keep your ship's memory well away.",
  pulsar: "Spins hundreds of times a second. I get dizzy just looking.",
  stellarStream: "What's left of a small galaxy, eaten slowly. Still trailing behind.",
  lymanBlob: "A glowing cloud the size of a galaxy. Nobody's sure what lights it.",
  voidGalaxy: "Alone in the emptiest place there is. I relate.",
  ringGalaxy: "Something punched straight through it. It made a ring of the wound.",
  greenPea: "Small, green, and making stars like it's late for something.",
};

const WONDER_NAMES = {
  einsteinRing: "Einstein Ring", bulletCluster: "Colliding Cluster", bhBinary: "Black Hole Binary", blazar: "Blazar",
  frb: "Fast Radio Burst Source", magnetar: "Magnetar", pulsar: "Millisecond Pulsar", stellarStream: "Stellar Stream",
  lymanBlob: "Lyman-\u03b1 Blob", voidGalaxy: "Void Galaxy", ringGalaxy: "Ring Galaxy", greenPea: "Green Pea Galaxy",
};

/** The line for an option or a screen ("panel:<name>"), or null. */
export function lineFor(state, key, facts = {}) {
  const fact = FACT_LINES[state]?.[key];
  if (fact) return fact(facts);
  return MENU_LINES[state]?.[key] ?? null;
}

/** What it says when you click a Wonder on its ring. */
export function wonderLine(kindId, { found = false, dead = false } = {}) {
  if (!found || !WONDER_LINES[kindId]) return UNFOUND_WONDER_LINE;
  const base = `${WONDER_NAMES[kindId]}. ${WONDER_LINES[kindId]}`;
  return dead ? L(`${base} It's going dark with the rest.`, "wistful") : L(base, "delighted");
}

/** Per session: once(key) is true the first time only. Also holds the poke count. */
export function createLineBook() {
  const said = new Set();
  return {
    once(key) {
      if (said.has(key)) return false;
      said.add(key);
      return true;
    },
    pokes: 0,
    pokeAt: -Infinity,
  };
}

/** A poke on the lens: three quick ones end in an eye-roll. */
export function pokeStep(book, nowMs, asleep) {
  book.pokes = nowMs - book.pokeAt < 2500 ? book.pokes + 1 : 1;
  book.pokeAt = nowMs;
  if (asleep && book.pokes === 1) return { ...POKE_ASLEEP, roll: false };
  const step = Math.min(book.pokes, 3);
  return { ...POKES[step - 1], roll: step >= 3 };
}

/** Milliseconds before each character appears: the mood's pace, a breath after a sentence. */
export function typingDelays(text, mood) {
  const per = MOODS[mood]?.speed ?? 30;
  const out = [];
  for (let i = 0; i < text.length; i++) out.push(per + (i > 0 && /[.?!]/.test(text[i - 1]) ? 220 : 0));
  return out;
}

/** How long a finished line stays up. */
export const holdMs = (text) => 2600 + 35 * text.length;
