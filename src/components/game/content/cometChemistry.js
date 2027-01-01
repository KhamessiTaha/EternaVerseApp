// src/components/game/content/cometChemistry.js
//
// What a comet carries. Sampling a comet's head (systems/CosmicEventSystem.js)
// reads its ices as an absorption spectrum: three or four of these molecules,
// always water. Six of them are the ingredients of life; find all six and the
// Curator connects ordinary comets to the Life Comet, and calls the next one.
// All of these have really been found in comets (glycine in 67P and in Wild 2's
// Stardust samples; phosphorus in 67P).
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
import seedrandom from "seedrandom";

// weight: how often a comet carries it. lines: where its absorption lines
// sit on the card's spectrum strip (0 = blue end, 1 = red end).
export const MOLECULES = [
  { id: "water", name: "Water", formula: "H₂O", weight: 0, life: true, lines: [0.18, 0.55, 0.82],
    lore: "Most of a comet is dirty ice. Young worlds got a share of their oceans this way." },
  { id: "co", name: "Carbon monoxide", formula: "CO", weight: 10, life: false, lines: [0.3, 0.34],
    lore: "The ice that boils first when a comet warms, and lights its tail." },
  { id: "co2", name: "Carbon dioxide", formula: "CO₂", weight: 9, life: false, lines: [0.42, 0.71],
    lore: "Dry ice, frozen at the edge of the system since before the planets." },
  { id: "methanol", name: "Methanol", formula: "CH₃OH", weight: 6, life: false, lines: [0.24, 0.63],
    lore: "The simplest alcohol, built on dust grains in the cold between stars." },
  { id: "ammonia", name: "Ammonia", formula: "NH₃", weight: 6, life: true, lines: [0.38, 0.9],
    lore: "Nitrogen in a form chemistry can use. Proteins need it." },
  { id: "formaldehyde", name: "Formaldehyde", formula: "H₂CO", weight: 5, life: true, lines: [0.12, 0.47],
    lore: "Given water and warmth, formaldehyde links itself into sugars." },
  { id: "hcn", name: "Hydrogen cyanide", formula: "HCN", weight: 5, life: true, lines: [0.66, 0.74],
    lore: "A poison to you, and a building block of the letters of the genetic code." },
  { id: "h2s", name: "Hydrogen sulphide", formula: "H₂S", weight: 4, life: false, lines: [0.52, 0.86],
    lore: "The smell of rotten eggs, frozen solid. Comets would not smell pleasant." },
  { id: "glycine", name: "Glycine", formula: "C₂H₅NO₂", weight: 1.6, life: true, lines: [0.08, 0.29, 0.6],
    lore: "An amino acid, the simplest. Made in the dark before this star was born." },
  { id: "phosphorus", name: "Phosphorus", formula: "P", weight: 1.3, life: true, lines: [0.45, 0.95],
    lore: "The backbone of every gene and every cell's fuel. Rare, and carried here on ice." },
];

export const LIFE_SET = MOLECULES.filter((m) => m.life).map((m) => m.id);

const BY_ID = new Map(MOLECULES.map((m) => [m.id, m]));
export const moleculeById = (id) => BY_ID.get(id) ?? null;

/** The molecules comet `seedKey` carries: water first, then 2-3 others, seeded. */
export function cometSample(seedKey) {
  const rand = seedrandom(`comet#${seedKey}`);
  const extra = rand() < 0.45 ? 3 : 2;
  const pool = MOLECULES.filter((m) => m.weight > 0).map((m) => ({ id: m.id, w: m.weight }));
  const out = ["water"];
  for (let i = 0; i < extra; i++) {
    const total = pool.reduce((s, m) => s + m.w, 0);
    let roll = rand() * total;
    let idx = 0;
    while (idx < pool.length - 1 && roll >= pool[idx].w) { roll -= pool[idx].w; idx++; }
    out.push(pool[idx].id);
    pool.splice(idx, 1);
  }
  return out;
}

/** How many of the six ingredients of life `known` holds. */
export function lifeProgress(known) {
  const have = new Set((known || []).filter((id) => LIFE_SET.includes(id)));
  return {
    have: have.size,
    of: LIFE_SET.length,
    complete: have.size === LIFE_SET.length,
    missing: LIFE_SET.filter((id) => !have.has(id)),
  };
}

export const LIFE_COMPLETE_LINE =
  "Water, ammonia, cyanide, formaldehyde, glycine, phosphorus. Every ingredient of life, carried on ice. That is what the Life Comet is. I think one is already on its way.";
