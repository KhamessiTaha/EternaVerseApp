// The controls hint's taught rows: a key joins once its system is known, with
// a dot in its colour until that panel is opened (`fresh`).
import { lineFor } from "../content/spectrum.js";

const MATTER_IDS = ["matter", "elements", "beacons", "monuments"];

const dotOf = (ids, fresh) => {
  const id = ids.find((x) => fresh.has(x));
  return id ? lineFor(id).color : null;
};

/** @returns {{ materials, crafting, self }} each { label, dot } or null */
export function hintRows({ lit, fresh }) {
  const has = (id) => lit.has(id);
  return {
    materials: MATTER_IDS.some(has)
      ? { label: has("beacons") || has("monuments") ? "Matter and building" : "Matter", dot: dotOf(MATTER_IDS, fresh) }
      : null,
    crafting: has("crafting") ? { label: "Crafting", dot: dotOf(["crafting"], fresh) } : null,
    self: has("self") ? { label: "The Self", dot: dotOf(["self"], fresh) } : null,
  };
}
