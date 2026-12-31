// src/components/game/ui/pauseCopy.js
//
// The pause menu's words. Systems are grouped by what they're for, each with
// one plain line saying what it does: that line is how players find the
// systems they currently miss. Ids are the same as PhaserGame's onOpenPanel
// ids, so opening code doesn't change.

export const MENU_GROUPS = [
  {
    title: 'The universe',
    entries: [
      { id: 'map', label: 'Map', hotkey: 'M', description: "Where you've been, and what's waiting at the edges." },
      { id: 'codex', label: 'Codex', hotkey: 'C', description: "Everything you've identified, and the twelve Wonders." },
      { id: 'chronicle', label: 'Chronicle', hotkey: 'L', description: 'What happened here, in the order it happened.' },
      { id: 'locator', label: 'Peoples', hotkey: 'B', description: 'Find a civilization and fly to it.' },
    ],
  },
  {
    title: 'Your vessel',
    entries: [
      { id: 'materials', label: 'Matter and building', hotkey: 'I', description: "The elements you've harvested. Spend them on beacons and monuments." },
      { id: 'outfitting', label: 'Crafting', hotkey: 'U', description: 'Turn matter into upgrades and doctrines for the ship.' },
      { id: 'hangar', label: 'Hangar', hotkey: 'H', description: 'Hull, colours and the ability on Space.' },
    ],
  },
  {
    title: 'You',
    entries: [
      { id: 'missions', label: 'Objectives', hotkey: 'O', description: 'What the Curator is asking of you now.' },
      { id: 'self', label: 'The Self', hotkey: 'J', description: 'Who your choices are turning you into.' },
      { id: 'transmissions', label: 'Transmissions', hotkey: 'T', description: 'Everything the Curator has said to you.' },
      { id: 'achievements', label: 'Achievements', hotkey: 'P', description: "Across every universe you've kept." },
    ],
  },
];

const WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
];

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const inWords = (n, upTo) => (n <= upTo ? WORDS[n] : String(n));

function ageSentence(ageYears) {
  const age = Number.isFinite(ageYears) ? Math.max(0, ageYears) : 0;
  if (age >= 1e9) return `${capital(inWords(Math.floor(age / 1e9), 20))} billion years old.`;
  return `${Math.round(age / 1e6)} million years old.`;
}

function peopleSentence(alive, chosenAlive) {
  const n = Math.max(0, Math.floor(alive || 0));
  if (n === 0) return 'No people has risen yet.';
  const count = capital(inWords(n, 12));
  const base = n === 1 ? `${count} people is alive` : `${count} peoples are alive`;
  if (!chosenAlive) return `${base}.`;
  return n === 1 ? `${base}, and it is yours.` : `${base}, and one of them is yours.`;
}

export function universeSentence({ ageYears, alive, chosenAlive } = {}) {
  return `${ageSentence(ageYears)} ${peopleSentence(alive, chosenAlive)}`;
}
