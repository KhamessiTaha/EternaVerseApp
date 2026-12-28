// The real imagery every baked look is remixed from. Paths are relative to
// public/ (no leading slash) so they work under any base URL and in the
// desktop build. Every file is credited here and in
// public/assets/source/CREDITS.md; licences are public domain or CC BY 4.0.

const SSS = { author: "Solar System Scope (INOVE)", licence: "CC BY 4.0", url: "https://www.solarsystemscope.com/textures/" };
const commons = (name) => `https://commons.wikimedia.org/wiki/File:${name.replace(/ /g, "_")}`;
const PD = "Public domain";

function planet(file, title, credit = SSS) {
  return { path: `assets/source/planets/${file}`, credit: { title, ...credit } };
}

function galaxy(file, morph, title, author, licence, commonsName) {
  return {
    path: `assets/source/galaxies/${file}`,
    morph,
    credit: { title, author, licence, url: commons(commonsName) },
  };
}

export const PLANET_MAPS = {
  earth: planet("earth.jpg", "Earth day map"),
  earthClouds: planet("earth-clouds.jpg", "Earth clouds"),
  mars: planet("mars.jpg", "Mars"),
  moon: planet("moon.jpg", "Moon"),
  mercury: planet("mercury.jpg", "Mercury"),
  venus: planet("venus.jpg", "Venus surface"),
  jupiter: planet("jupiter.jpg", "Jupiter"),
  saturn: planet("saturn.jpg", "Saturn"),
  uranus: planet("uranus.jpg", "Uranus"),
  neptune: planet("neptune.jpg", "Neptune"),
  ceres: planet("ceres.jpg", "Ceres (fictional)"),
  haumea: planet("haumea.jpg", "Haumea (fictional)"),
  makemake: planet("makemake.jpg", "Makemake (fictional)"),
  eris: planet("eris.jpg", "Eris (fictional)"),
  pluto: planet("pluto.jpg", "Pluto color map mosaic", {
    author: "NASA/JHUAPL/SwRI",
    licence: PD,
    url: commons("Pluto color mapmosaic.jpg"),
  }),
  saturnRing: planet("saturn-ring.png", "Saturn ring (alpha)"),
};

const HUBBLE = "NASA, ESA and the Hubble Heritage Team (STScI/AURA)";
const WIKISKY = "NASA/STScI/WikiSky";

export const GALAXY_PHOTOS = {
  m101: galaxy("m101.jpg", "spiral", "M101", "ESA & NASA", "CC BY 4.0", "M101 hires STScI-PRC2006-10a.jpg"),
  m81: galaxy("m81.jpg", "spiral", "Messier 81", HUBBLE, PD, "Messier 81 HST.jpg"),
  ngc4414: galaxy("ngc4414.jpg", "spiral", "NGC 4414", "Hubble Heritage Team (AURA/STScI/NASA)", PD, "NGC 4414 (NASA-med).jpg"),
  ngc1300: galaxy("ngc1300.jpg", "barred", "NGC 1300", HUBBLE, PD, "Hubble2005-01-barred-spiral-galaxy-NGC1300.jpg"),
  ngc1365: galaxy("ngc1365.jpg", "barred", "NGC 1365", "ESO/P. Grosbøl", "CC BY 4.0", "NGC 1365 ESO.jpg"),
  ngc1672: galaxy("ngc1672.jpg", "barred", "NGC 1672", HUBBLE, PD, "NGC 1672 HST.jpg"),
  ugc12158: galaxy("ugc12158.jpg", "barred", "UGC 12158", "ESA/Hubble & NASA", PD, "UGC 12158.jpg"),
  m83: galaxy("m83.jpg", "barred", "Messier 83", HUBBLE, PD, "Messier83 - Heic1403a.jpg"),
  m87: galaxy("m87.jpg", "elliptical", "Messier 87", WIKISKY, PD, "Messier 87 Hubble WikiSky.jpg"),
  m49: galaxy("m49.jpg", "elliptical", "Messier 49", WIKISKY, PD, "Messier 49 Hubble WikiSky.jpg"),
  m60: galaxy("m60.jpg", "elliptical", "Messier 60", WIKISKY, PD, "Messier 60 Hubble WikiSky.jpg"),
  m86: galaxy("m86.jpg", "elliptical", "Messier 86", WIKISKY, PD, "Messier 86 Hubble WikiSky.jpg"),
  ngc1569: galaxy("ngc1569.jpg", "irregular", "NGC 1569", HUBBLE, PD, "NGC 1569 Hubble.jpg"),
  m82: galaxy("m82.jpg", "irregular", "Messier 82", HUBBLE, PD, "M82 HST ACS 2006-14-a-large web.jpg"),
};

export const CLOUD_MAP = "earthClouds";
export const RING_MAP = "saturnRing";

export const PLANET_POOLS = {
  // No moon here: its far side is almost all highland, so seas never form.
  terran: ["earth", "mars", "mercury"],
  ocean: ["earth", "mars", "ceres"],
  desert: ["mars", "venus", "makemake"],
  rocky: ["mercury", "moon", "ceres", "mars", "haumea"],
  barren: ["moon", "mercury", "ceres", "eris"],
  ice: ["pluto", "eris", "haumea", "moon"],
  lava: ["mercury", "moon", "venus"],
  gas: ["jupiter", "saturn", "uranus", "neptune"],
};

export const GALAXY_POOLS = { spiral: [], barred: [], elliptical: [], irregular: [] };
for (const [id, photo] of Object.entries(GALAXY_PHOTOS)) GALAXY_POOLS[photo.morph].push(id);

export const CREDITS = [...Object.values(PLANET_MAPS), ...Object.values(GALAXY_PHOTOS)].map(
  ({ path, credit }) => ({ file: path, ...credit }),
);

/** Credits for the settings screen: one group per author and licence, CC BY first. */
export function creditGroups(credits = CREDITS) {
  const groups = new Map();
  for (const c of credits) {
    const key = `${c.author}|${c.licence}`;
    if (!groups.has(key)) groups.set(key, { author: c.author, licence: c.licence, url: c.url, subjects: [] });
    groups.get(key).subjects.push(c.title);
  }
  const rank = (g) => (g.licence === "CC BY 4.0" ? 0 : 1);
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || b.subjects.length - a.subjects.length);
}
