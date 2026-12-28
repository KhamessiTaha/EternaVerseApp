// A star's look: no source image, just a temperature (so a colour), limb
// darkening, a granulation seed, an off-centre corona and diffraction spikes.
// Seeded by the star's id so the same star always looks the same.
import seedrandom from "seedrandom";
import { blackbody } from "./blackbody.js";

const TEMPERATURES = {
  O: [30000, 45000], B: [10000, 30000], A: [7500, 10000], F: [6000, 7500],
  G: [5200, 6000], K: [3700, 5200], M: [2400, 3700],
};

const between = (rng, lo, hi) => lo + rng() * (hi - lo);

export function starLook(descriptor) {
  const rng = seedrandom(`${descriptor.id}#look`);
  const [lo, hi] = TEMPERATURES[descriptor.objectClass] ?? TEMPERATURES.G;
  const temperature = between(rng, lo, hi);
  return {
    family: "star",
    temperature,
    color: blackbody(temperature),
    limb: between(rng, 0.4, 0.75),
    granulationSeed: rng() * 1000,
    corona: between(rng, 0.6, 1.2),
    coronaSkew: between(rng, -0.35, 0.35),
    spikeLength: between(rng, 0.25, 0.5),
    spikeAngle: rng() * (Math.PI / 2),
  };
}
