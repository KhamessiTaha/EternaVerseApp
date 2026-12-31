// src/components/menu/menuModel.js
//
// The main menu, as data: which state the player's universe is in, the items
// for that state, and every line of copy the menu builds from the universe.
// Pure, so the copy rules ("say only what is true") are tested. Copy follows
// the approved prototype (docs/superpowers/specs/2026-12-31-one-world-*).
import { yearsPhrase } from "../game/ui/hudCopy.js";
import { buildCuratorWorld, irisState } from "../game/curator/mind.js";
import { WONDER_IDS } from "../game/world/wonders.js";

/**
 * What the menu's background shows of the universe: the Eye's halo clock and
 * iris (lit as the HUD's are, from the chosen people), which ring slots hold a
 * found Wonder, and the facts its lines quote.
 */
export function stageWorld(state, summary) {
  const st = state === "alive" || state === "dead" ? state : "none";
  const s = summary || {};
  const found = new Set((s.wondersFound || []).map((id) => WONDER_IDS.indexOf(id)).filter((i) => i >= 0));
  let life = 1;
  let iris = [0, 0, 0, 0];
  if (st === "alive") {
    const mini = {
      currentState: { cosmicPhase: s.phase },
      chosenCivId: s.chosenCivId || null,
      civilizations: s.chosenCiv ? [s.chosenCiv] : [],
      legacies: (s.legacyIds || []).map((civId) => ({ civId })),
      activeWars: [],
    };
    const world = buildCuratorWorld(mini, {});
    life = world.age;
    iris = irisState(world).lit;
  }
  return { state: st, life, iris, found, facts: { wars: s.wars || 0, wonders: found.size, finalAgeGyr: s.ended?.finalAgeGyr || 0 } };
}

export const WONDER_TOTAL = 12;
export const LINE_TOTAL = 12;

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
/** "One".."Twelve", digits above. */
export const word = (n) => (Number.isInteger(n) && n >= 0 && n < WORDS.length ? WORDS[n] : String(n));

/** 'loading' | 'error' | 'alive' | 'dead' | 'none' */
export function menuState({ loading, error, universe } = {}) {
  if (loading) return "loading";
  if (error) return "error";
  if (!universe) return "none";
  return universe.status === "ended" ? "dead" : "alive";
}

const shared = { id: "shared", label: "Shared universes", off: true, sub: "Still in development", color: "star-3" };
const warden = { id: "warden", label: "The Warden", sub: "Who you are, and the worlds you have kept", color: "curator" };
const settings = { id: "settings", label: "Settings", sub: "Sound, display and controls", color: "star-2" };

function quitItem(state, summary, desktop) {
  if (!desktop) return { id: "quit", label: "Sign out", sub: "You can sign in again any time", color: "halpha" };
  return { id: "quit", label: "Quit to desktop", sub: state === "alive" && summary?.name ? `${summary.name} is saved` : "", color: "halpha" };
}

export function menuItems(state, { summary = null, desktop = false } = {}) {
  const quit = quitItem(state, summary, desktop);
  switch (state) {
    case "alive":
      return [
        { id: "continue", label: "Continue", sub: `${summary?.name}, ${yearsPhrase(summary?.age || 0)}`, primary: true, color: "hbeta" },
        { id: "universe", label: "Your universe", sub: "See how it is doing before you dive in", color: "oiii" },
        shared, warden, settings, quit,
      ];
    case "dead":
      return [
        { id: "memorial", label: "Begin a new universe", sub: `${summary?.name} has ended. Look at it one last time`, primary: true, color: "sodium" },
        shared, warden, settings, quit,
      ];
    case "none":
      return [
        { id: "begin", label: "Begin a universe", sub: "The dark before everything", primary: true, color: "sodium" },
        shared, warden, settings, quit,
      ];
    case "error":
      return [
        { id: "retry", label: "Try again", sub: "Couldn't reach your universe.", primary: true, color: "sodium" },
        settings, quit,
      ];
    default:
      return [];
  }
}

function peoplesLine({ count = 0, ascended = 0 } = {}) {
  if (count <= 0 && ascended <= 0) return "None yet";
  const head = word(count);
  if (ascended <= 0) return head;
  return `${head}. ${word(ascended)} ${ascended === 1 ? "has" : "have"} reached the stars`;
}

/** The "Your universe" rows: [label, value, tone?]. */
export function universeRows(summary, { directivesDone = 0, directiveTotal = 0, litCount = 6 } = {}) {
  const rows = [];
  const wars = summary?.wars || 0;
  if (wars > 0) rows.push(["Right now", wars === 1 ? "A war is under way" : `${word(wars)} wars are under way`, "halpha"]);
  else if ((summary?.stability ?? 1) < 0.4) rows.push(["Right now", "Stability is failing", "halpha"]);

  rows.push(["Peoples", peoplesLine(summary?.peoples)]);
  rows.push(["Galaxies charted", String(summary?.galaxiesCharted || 0)]);
  rows.push(["Wonders found", `${(summary?.wondersFound || []).length} of ${WONDER_TOTAL}`]);
  const directive = directivesDone <= 0 ? "Not begun"
    : directiveTotal > 0 && directivesDone >= directiveTotal ? "Complete"
      : `Step ${directivesDone + 1} of ${directiveTotal}`;
  rows.push(["The Long Directive", directive]);
  rows.push(["What you know", `${litCount} of ${LINE_TOTAL} lines`]);
  return rows;
}

const DAY = 86400000;
export function daysPhrase(from, to) {
  const days = Math.floor((new Date(to) - new Date(from)) / DAY);
  if (!Number.isFinite(days) || days < 1) return "less than a day";
  return days === 1 ? "a day" : `${days} days`;
}

/** The memorial's four lines, from the ended universe's record. */
export function memorialLines(summary) {
  const e = summary?.ended || {};
  const met = e.civilizationsMet || 0;
  const asc = e.ascended || 0;
  const peoples = met <= 0
    ? "No people you met rose in it."
    : `${word(met)} ${met === 1 ? "people" : "peoples"} rose in it.` +
      (asc > 0 ? ` ${word(asc)} reached the stars and ${asc === 1 ? "is" : "are"} still out there, somewhere in the dark.` : "");
  return [
    `It lived ${yearsPhrase((e.finalAgeGyr || 0) * 1e9)}.`,
    peoples,
    `You found ${(summary?.wondersFound || []).length} of ${WONDER_TOTAL} Wonders.`,
    `You kept it for ${daysPhrase(summary?.createdAt, e.endedAt)}.`,
  ];
}

const END_TITLES = {
  "heat-death": "Ended in heat death",
  "instability-collapse": "Unravelled",
  "stellar-death": "Ended in the Dark Era",
  "big-rip": "Torn apart",
  "big-crunch": "Collapsed",
  "maximum-entropy": "Ended at maximum entropy",
  "given-up": "Let go",
};
export const endTitle = (condition) => END_TITLES[condition] || "Ended";

export function quitCopy(state, name, desktop) {
  const line = state === "alive" ? `${name} is saved. Nothing in it moves until you come back.`
    : state === "dead" ? `${name} will be here, just as it is now.`
      : "There is nothing to save yet.";
  return desktop
    ? { kicker: "Quit to desktop", title: "Leave for now?", line, confirm: "Quit to desktop" }
    : { kicker: "Sign out", title: "Sign out?", line, confirm: "Sign out" };
}
