// What a returning player already knows, read from what they have done.
// "Progress is derived, never plumbed": these light silently, with no moment.
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * @param {{ universe?: object, opened: (panelId: string) => boolean, directivesDone?: string[] }} input
 * @returns {Set<string>} hidden-system ids already known
 */
export function derivedKnown({ universe, opened, directivesDone = [] }) {
  const known = new Set();
  const materials = universe?.materials || {};
  const upgrades = universe?.upgrades || {};
  const artifacts = Array.isArray(universe?.artifacts) ? universe.artifacts : [];
  const built = (kind) => artifacts.some((a) => a?.kind === kind);

  if (opened("materials") || Object.values(materials).some((v) => num(v) > 0)) known.add("matter");
  if (opened("outfitting") || Object.values(upgrades).some((v) => num(v) >= 2)) known.add("crafting");
  if (built("beacon")) known.add("beacons");
  if (built("monument")) known.add("monuments");
  if (num(materials.gold) > 0 || directivesDone.includes("gold")) known.add("elements");
  if (opened("self")) known.add("self");
  return known;
}
