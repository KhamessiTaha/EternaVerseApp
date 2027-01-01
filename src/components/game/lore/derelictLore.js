// src/components/game/lore/derelictLore.js
//
// Who sailed a derelict, and how it died. Seeded per wreck, so boarding the
// same hulk twice tells the same story. Three logs in order: an ordinary day,
// the trouble, the last words. Then the black box, which points somewhere,
// and that becomes a rumour lead.
// One fate, "the eye", is a Curator hook: they saw something in the dark that
// watched them, and weren't afraid.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
import seedrandom from "seedrandom";

export const FATES = ["tear", "war", "star", "exodus", "ascension", "eye"];

const ADJ = ["Quiet", "Ashen", "Patient", "Distant", "Faithful", "Lantern", "Silver", "Wandering", "Slow", "Bright", "Hollow", "Tender", "Last", "Evening"];
const NOUN = ["Meridian", "Heron", "Promise", "Harbour", "Vigil", "Orchard", "Covenant", "Tide", "Chorus", "Ember", "Shepherd", "Archive", "Compass", "Lullaby"];
const SYL_A = ["Vey", "Ka", "Or", "Tha", "Ise", "Mor", "Lu", "Sen", "Ara", "Quo", "Nem", "Ili", "Dra", "Osh"];
const SYL_B = ["an", "el", "or", "ith", "u", "a", "en", "ir"];
const SYL_C = ["ni", "ri", "th", "sa", "ven", "dai", "mor", "lis"];
const DIRS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];

const ROUTINE = [
  ["Captain", "Cargo secured, course laid in for {star}. The {people} have never been this far out. Nobody sleeps much; everybody pretends to."],
  ["Engineer", "Reactor holding at ninety-one. I talked to it again tonight. It doesn't answer, which is the best thing a reactor can do."],
  ["Archivist", "We passed a dark nebula today. The children pressed their faces to the window for an hour. I let them. We don't have many windows."],
  ["Navigator", "Fix confirmed. {star} is brighter every watch, {n} days to go. I have started counting them out loud."],
  ["Surgeon", "All crew well. Two birthdays this week. We made a cake out of protein paste and hope."],
];

const FATE_TEXT = {
  tear: {
    trouble: ["Navigator", "Instruments screaming. A tear has opened off the bow, and it is pulling. The captain says we can seal it if we get close enough. I have never seen her wrong."],
    last: ["Captain", "We got close. The tear got closer. If anyone finds this: seal them early. They only grow."],
    box: "Flight recorder. Final minutes: gravitational shear, a hull breach, silence. The last fix is a bearing to the {dir}, marked in the navigator's hand: there is something beautiful there.",
  },
  war: {
    trouble: ["Captain", "Ships on the long scan. Not ours. They've changed course to match us. Our weapons are cold; we never thought we'd need them."],
    last: ["Archivist", "They didn't want the ship. They wanted it gone. The cargo bay is open to space. I'm sealing myself in with the records. Someone should remember the {people}."],
    box: "Flight recorder. The final transmission is encrypted except for one line: a refuge, a bearing to the {dir}. They never reached it. Perhaps someone else did.",
  },
  star: {
    trouble: ["Archivist", "{star} is dying early. The core readings made no sense, then too much sense. We have days, not years."],
    last: ["Navigator", "We didn't outrun it. The shockwave is a wall of light on the aft cameras. It's beautiful. I didn't expect that."],
    box: "Flight recorder. Thermal overload, then nothing. One target saved to memory in the last hour: a bearing to the {dir}, with a note. See it before we die.",
  },
  exodus: {
    trouble: ["Captain", "Home is behind us now, all of it. We carry {n} thousand sleepers and a seed vault. Nobody talks about what we left."],
    last: ["Surgeon", "Power failing. I'm waking the sleepers one at a time, so nobody dies without seeing the stars once. It takes a while. It's worth it."],
    box: "Flight recorder. The destination was never changed: a bearing to the {dir}. The {people} were going somewhere. They were almost there.",
  },
  ascension: {
    trouble: ["Engineer", "The rest of the {people} went somewhere last night. All of them, everywhere at once. The channels are full of silence. We were the ones who weren't listening."],
    last: ["Engineer", "Still nothing. I keep the channel open. If they come back for us, they'll want to know we waited."],
    box: "Flight recorder. One message arrived after the crew had stopped listening, from the ones who ascended: a bearing to the {dir}, and a single word. Look.",
  },
  eye: {
    trouble: ["Navigator", "Something on the long scan. Not a ship, not a star. It looks back. Half the crew say it's an eye. The other half won't say anything."],
    last: ["Captain", "It's closer. It doesn't do anything. It watches, and the watching feels like being remembered. I'm not afraid any more. Is that the eye's doing, or mine?"],
    box: "Flight recorder. Ninety hours of the eye, unmoving, filling the forward camera. In the last frame it turns, toward a bearing to the {dir}. Then it is gone, and so are they.",
  },
};

const pickFrom = (rand, list) => list[Math.floor(rand() * list.length)];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function name(rand) {
  return cap(pickFrom(rand, SYL_A).toLowerCase() + pickFrom(rand, SYL_B) + pickFrom(rand, SYL_C));
}

function fill(text, slots) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (slots[k] != null ? String(slots[k]) : m));
}

/**
 * The story of wreck `seedKey`. ctx.ageGyr (the universe's age) bounds how
 * long it has been adrift.
 */
export function derelictLore(seedKey, ctx = {}) {
  const rand = seedrandom(`derelict#${seedKey}`);
  const ageGyr = Number.isFinite(ctx.ageGyr) && ctx.ageGyr > 0 ? ctx.ageGyr : 5;

  const shipName = `the ${pickFrom(rand, ADJ)} ${pickFrom(rand, NOUN)}`;
  const people = `the ${name(rand)}`;
  const fate = FATES[Math.floor(rand() * FATES.length)];
  const adriftMyr = Math.max(1, Math.floor(rand() * ageGyr * 800));
  const crew = {};
  const who = (role) => (crew[role] ??= `${role} ${name(rand)}`);
  const slots = {
    star: name(rand),
    people,
    n: 3 + Math.floor(rand() * 40),
    dir: pickFrom(rand, DIRS),
  };

  const routine = pickFrom(rand, ROUTINE);
  const f = FATE_TEXT[fate];
  const day0 = 20 + Math.floor(rand() * 300);
  const day1 = day0 + 1 + Math.floor(rand() * 60);
  const entries = [
    { title: `Day ${day0}`, role: routine[0], text: routine[1] },
    { title: `Day ${day1}`, role: f.trouble[0], text: f.trouble[1] },
    { title: "Final entry", role: f.last[0], text: f.last[1] },
  ];

  return {
    seedKey,
    shipName,
    people,
    fate,
    adriftMyr,
    era: `Adrift for ${adriftMyr.toLocaleString("en-US")} million years`,
    logs: entries.map((e, i) => ({
      id: `derelict:${seedKey}:${i}`,
      ship: shipName,
      title: e.title,
      author: who(e.role),
      text: fill(e.text, slots),
    })),
    blackBox: {
      id: `derelict:${seedKey}:box`,
      ship: shipName,
      title: "Black box",
      author: "Flight recorder",
      text: fill(f.box, slots),
      blackBox: true,
    },
  };
}
