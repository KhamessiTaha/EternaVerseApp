// src/components/menu/names.js - a name for a new universe, so nobody begins
// with "Universe-1735…". Two words from the prototype's register.
const FIRST = ["Kestrel", "Ashfall", "Lantern", "Vesper", "Hollow", "Cinder", "Tidewater", "Amber", "Wren", "Saltmarsh"];
const SECOND = ["Reach", "Drift", "Deep", "Mere", "Verge", "Hollow", "Strand", "Crossing"];

export function suggestName(rng = Math.random, taken = []) {
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  let name = "Kestrel Reach";
  for (let i = 0; i < 40; i++) {
    const a = pick(FIRST);
    const b = pick(SECOND);
    if (a === b) continue;
    name = `${a} ${b}`;
    if (!taken.includes(name)) return name;
  }
  return name;
}
