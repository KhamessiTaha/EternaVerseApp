// Dev-only sample data for /dev/ui-sheet: realistic values read off the
// components' props, matching the approved mockups (Ceres Drift, 4.213 Gyr,
// stability 0.82, three peoples, one of them chosen, a life comet in tow).
const now = Date.now();

export const universe = {
  _id: 'dev-universe',
  name: 'Ceres Drift',
  status: 'running',
  difficulty: 'Intermediate',
  seed: 'dev-seed',
  chosenCivId: 'civ_a',
  currentState: {
    age: 4.213e9,
    cosmicPhase: 'stellar_peak',
    stabilityIndex: 0.82,
    stabilityCeiling: 0.9,
    galaxyCount: 1.2e9,
    starCount: 4.8e20,
    blackHoleCount: 3.1e8,
    metallicity: 0.35,
    stellarGenerations: 4,
    expansionRate: 68.4,
    entropy: 2.4e88,
    energyBudget: 0.71,
    habitableSystemsCount: 18400,
    lifeBearingPlanetsCount: 2310,
    civilizationsCreated: 4,
    civilizationsExtinct: 1,
    simStep: 112,
  },
  metrics: { cosmicHealth: 0.64, stabilityTrend: 0.02, worldsSeeded: 1 },
  research: { points: 1240 },
  materials: { hydrogen: 1240, helium: 610, carbon: 86, oxygen: 54, iron: 12, gold: 2 },
  artifacts: [],
  discoveries: [
    { id: 'd1', name: 'NGC 4471', objectClass: 'SBb', category: 'galaxy', rarity: 'common', location: { x: 1820, y: -2100 }, researchValue: 8, discoveredAt: now - 9e6 },
    { id: 'd2', name: 'The Lantern', objectClass: 'nebula', category: 'nebula', rarity: 'common', location: { x: 2400, y: -900 }, researchValue: 8, discoveredAt: now - 7e6 },
    { id: 'd3', name: 'Abell 1689 merger', objectClass: 'merger', category: 'phenomenon', rarity: 'rare', location: { x: -3100, y: 4200 }, researchValue: 40, discoveredAt: now - 4e6 },
    { id: 'd4', name: 'Ceres-Q1', objectClass: 'quasar', category: 'phenomenon', rarity: 'exceptional', location: { x: 9000, y: 1200 }, researchValue: 50, discoveredAt: now - 2e6 },
    { id: 'd5', name: 'The Halo of Ceres', objectClass: 'einsteinRing', category: 'wonder', rarity: 'legendary', location: { x: -12000, y: 300 }, researchValue: 150, discoveredAt: now - 1e6 },
  ],
  significantEvents: [
    { type: 'milestone', ageGyr: '0.412', description: 'The first stars lit.' },
    { type: 'blackHoleMerger', ageGyr: '1.090', description: 'Two black holes began to spiral together near the core.' },
    { type: 'civilization', ageGyr: '3.402', description: 'A people rose on an ocean world: XW-919.' },
    { type: 'anomaly_resolved', ageGyr: '3.988', description: 'You sealed a tear in the fabric.' },
    { type: 'extinction', ageGyr: '4.020', description: 'A young people burned out before they reached orbit.' },
    { type: 'contact', ageGyr: '4.101', description: 'First contact with XW-919.' },
    { type: 'discovery', ageGyr: '4.190', description: 'You catalogued The Halo of Ceres, a Wonder.' },
  ],
  legacies: [
    { civId: 'civ_old', designation: 'KR-204', ageGyr: '2.9', shepherdedFor: 1.4e9, uplifts: 2, rescues: 1, pacifies: 0 },
  ],
  activeWars: [{ a: 'civ_a', b: 'civ_b' }],
  anomalies: [
    { id: 'a1', type: 'rift', resolved: false, severity: 'high' },
    { id: 'a2', type: 'rift', resolved: false, severity: 'medium' },
  ],
  upgrades: {},
  civilizations: [
    { id: 'civ_a', type: 'Type1', technology: 34, extinct: false, relationship: 0.7, observed: true, population: 4e9, location: { x: 1200, y: -800 } },
    { id: 'civ_b', type: 'Type0', technology: 8, extinct: false, relationship: 0.2, observed: true, population: 9e8, location: { x: -2200, y: 1400 } },
    {
      id: 'civ_seed_1', type: 'Type0', technology: 1, extinct: false, relationship: 0.6, observed: false,
      population: 4e5, location: { x: 400, y: 3100 }, seeded: { at: now - 60000, planetClass: 'ocean', people: 'sea-born' },
    },
    { id: 'civ_d', type: 'Type0', technology: 2, extinct: true, relationship: 0, observed: true, population: 0 },
  ],
  milestones: {},
};

// A universe some hours in: two upgrades bought, a doctrine chosen, three
// objectives in flight (one ready to claim).
export const outfitted = {
  ...universe,
  upgrades: { thrusters: 2, scanner: 1 },
  doctrine: 'surveyor',
  missions: [
    { id: 'm1', status: 'active', title: 'Catalogue the sky', description: 'Scan five new objects of any kind.', metric: 'discoveries', baseline: 0, target: 5, reward: 60 },
    { id: 'm2', status: 'active', title: 'Seal the fabric', description: 'Resolve three anomalies before they spread.', metric: 'anomaliesResolved', baseline: 0, target: 3, reward: 90 },
    { id: 'm3', status: 'active', title: 'Watch a people grow', description: 'Observe two civilizations up close.', metric: 'civsObserved', baseline: 0, target: 2, reward: 120 },
    { id: 'm0', status: 'claimed', title: 'First light', description: '', metric: 'discoveries', baseline: 0, target: 1, reward: 20 },
  ],
  research: { ...universe.research, discoveryCount: 5 },
  metrics: { ...universe.metrics, anomaliesResolved: 1 },
};

export const hudData = {
  velocity: 412,
  position: { x: 1840, y: -2210 },
  boostEnergy: 52,
  isBoosting: false,
  boostLocked: false,
  hull: 80,
  weapon: { heat: 0, locked: false, mode: { label: 'Lance', color: 0x8aaeff } },
  ability: { label: 'Phase shift', active: false, cooldown: 0 },
  gamma: 1,
  survey: { streak: 4, remaining: 0.6, mult: 1.15 },
  traversal: null,
  surge: { active: true, remaining: 1, total: 3, escalated: false },
  signal: { detected: true, cooldown: 0, quiet: false, reading: null },
  lead: { count: 2, inside: false, compass: 'NE', sectors: 4 },
  echo: null,
  situation: null,
  lifeComet: { state: 'towed', msLeft: 222000, dx: 0, dy: 0, scale: 'galactic', target: null },
  travel: { fraction: 0.7, moving: true },
};

// Everything on at once: a situation over the surge, a hot gun, a reading
// instead of the bare "signal detected", the comet aimed at a world. The
// worst case for overlap at 1366x768.
export const busyHudData = {
  ...hudData,
  gamma: 1.12,
  weapon: { heat: 64, locked: false, mode: { label: 'Lance', color: 0x8aaeff } },
  ability: { label: 'Phase shift', active: false, cooldown: 7 },
  survey: { streak: 11, remaining: 0.35, mult: 1.4 },
  surge: { active: true, remaining: 2, total: 5, escalated: true },
  signal: {
    detected: true, cooldown: 0.4, quiet: false,
    reading: { trend: 'warmer', band: 'clear', bandLabel: 'Close, under 3 sectors', compass: 'NE', coneDeg: 30, signature: 'Something old and cold, folded in on itself.' },
  },
  echo: { count: 1, inside: false, compass: 'SW', sectors: 6, color: '#C9B7FF' },
  situation: {
    kind: 'cascade', title: 'Cascade failure', brief: 'Contain 6 tears before the fabric gives',
    payoff: 'Stability restored, and a research bonus', remainingMs: 184000, fraction: 0.62,
    progress: { done: 2, total: 6 }, bearing: { arrow: '↗', distance: 2400 },
  },
  lifeComet: { state: 'towed', msLeft: 12000, dx: 0, dy: 0, scale: 'planetary', target: { name: 'Vela b', objectClass: 'ocean world' } },
};

export const stats = { discovered: 37, resolved: 12 };

export const minimapData = {
  player: { x: 0, y: 0, rotation: 0 },
  currentChunk: { chunkX: 0, chunkY: 0 },
  loadedChunks: {},
  anomalies: [
    { x: -900, y: -1100, severity: 4, awake: true },
    { x: 1200, y: 1000, severity: 2, awake: true },
    { x: -300, y: 500, severity: 1, awake: false },
  ],
  civs: [{ x: 1400, y: -700, type: 'Type1' }],
  events: [{ x: -400, y: 300, kind: 'lifeComet' }],
};

export const daily = {
  streak: 3,
  bestStreak: 5,
  bonus: 120,
  completed: false,
  resetsAt: new Date(now + 5 * 3600000 + 12 * 60000).toISOString(),
  tasks: [
    { templateId: 't1', tier: 0, title: 'Scan 5 galaxies', progress: 5, target: 5, done: true, reward: 40, hint: 'Press V near a galaxy.' },
    { templateId: 't2', tier: 1, title: 'Seal 3 tears', progress: 1, target: 3, done: false, reward: 80, hint: 'Fly into a tear and press F.' },
    { templateId: 't3', tier: 2, title: 'Find a Wonder', progress: 0, target: 1, done: false, reward: 150, hint: 'Deep sweep with E.' },
  ],
};

export const leads = [
  { id: 'r1', signature: 'A ring of light around nothing at all.', habitat: 'Lives along filaments', setLabel: 'The lensing set', bearing: { inside: false, compass: 'NE', sectors: 4 } },
  { id: 'r2', signature: 'Two hearts beating against each other.', habitat: 'Lives in clusters', setLabel: null, bearing: null },
];

export const petition = {
  id: 'p1', civId: 'civ_b', civName: 'VD-311', personality: 'devout', kind: 'aid', createdStep: 108, deadline: 12,
  text: 'Our harvests have failed three seasons running. The priests say the sky-ship could turn the rains back. Will you?',
  options: [
    { id: 'help', label: 'Send them a season of rain (40 research)' },
    { id: 'teach', label: 'Teach them to store what grows' },
    { id: 'refuse', label: 'Let them find their own way' },
  ],
};

export const legacy = {
  designation: 'KR-204', legacyNumber: 2, shepherdedFor: 1.4e9, uplifts: 2, rescues: 1, pacifies: 0,
  warden: { title: 'Keeper of Fires', ascensions: 2, next: { at: 5, title: 'Lantern of the Deep' } },
};

// Task 9 surfaces: a Wonder just found, a remnant echo, the full map mid-Hunt,
// and an ended universe's chronicle.
export const wonderReveal = {
  key: 1,
  discovery: { name: 'The Halo of Ceres', objectClass: 'einsteinRing', research: 150 },
  found: 4,
  total: 12,
  isNewKind: true,
  set: { label: 'The Heavy Sky', got: 2, total: 3 },
};

export const echoReveal = {
  key: 2,
  discovery: { name: 'Beacon', objectClass: 'remnant', research: 60 },
  echo: {
    id: 'e1', kind: 'remnant',
    source: { universeId: 'u1', universeName: 'Old Light', artifact: 'beacon', label: 'Beacon', note: 'we were here' },
    materials: { carbon: 5, iron: 2 },
  },
};

export const fullMapData = {
  player: { x: 0, y: 0, rotation: 0.6 },
  loadedChunks: {
    a: { chunkX: -1, chunkY: -1 }, b: { chunkX: 0, chunkY: -1 }, c: { chunkX: -1, chunkY: 0 }, d: { chunkX: 0, chunkY: 0 },
  },
  anomalies: [
    { x: 2600, y: -1400, severity: 5, awake: true },
    { x: -3200, y: 900, severity: 2, awake: false },
    { x: 1200, y: 2800, severity: 3, awake: false },
  ],
  resolvedAnomalies: [{ x: -900, y: -2400 }, { x: 3600, y: 1800 }],
  civs: [
    { x: 4200, y: -3000, type: 'Type1' },
    { x: -5200, y: 3400, type: 'Type0' },
    { x: 600, y: 5200, type: 'Type2' },
  ],
  events: [
    { kind: 'lifeComet', x: -2200, y: -3800 },
    { kind: 'supernova', x: 5600, y: 600 },
  ],
  hunt: {
    viewRadius: 9,
    charted: [[-1, -1], [0, -1], [-1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [-2, 0], [-2, -1], [2, 1]],
    chartedCount: 214,
    wonderKinds: 4,
    wonderTotal: 12,
    signal: { x: 0, y: 0, band: 'clear', angle: -0.6, cone: 0.35, trend: 'warmer' },
    leads: [
      { id: 'l1', x: -9000, y: -6500, r: 2400, label: 'Lead' },
      { id: 'l2', x: 60000, y: 20000, r: 4000, label: 'ECHO', color: '#8fd6ff' },
    ],
    wonders: [{ x: 3000, y: 4200, kind: 'einsteinRing' }],
  },
};

export const endedUniverse = {
  ...universe,
  status: 'ended',
  endCondition: 'heat-death',
  endReason: 'Every star burned out, and nothing was left warm enough to make another.',
  chronicle: {
    name: 'Ceres Drift',
    shareCode: 'CRS-4471',
    shareCodeReproducible: true,
    finalAgeGyr: 24.2,
    galaxies: 1.2e9,
    stars: 4.8e20,
    civilizationsMet: 5,
    civilizationsLost: 2,
    civilizationsRescued: 1,
    ascended: [{ civId: 'civ_a', designation: 'XW-919' }],
    anomaliesResolved: 41,
    interventions: 17,
    researchEarned: 18240,
    discoveries: 96,
  },
};

// The main menu (/menu), one fixture per state: what GET /universes/current
// returns (backend utils/oneWorld.js menuSummary), plus the kept worlds.
const DAY = 86400000;
const menuFallen = [
  { universeId: "u_old_1", name: "Hollowmere", endCondition: "big-rip", finalAgeGyr: 9.4, civilizationsMet: 2, ascended: 0, endedAt: "2026-12-20T10:00:00Z" },
];
export const menuAlive = {
  summary: {
    id: "u_menu_alive", name: "Kestrel Reach", status: "running", difficulty: "Beginner", shareCode: "KX7-2291",
    createdAt: new Date(Date.now() - 6 * DAY).toISOString(), age: 4.8e9, stability: 0.82, phase: "stellar",
    peoples: { count: 3, ascended: 1 }, wars: 1, chosenCivId: "civ_k1",
    chosenCiv: { id: "civ_k1", name: "The Vale", techLevel: 3, extinct: false }, legacyIds: ["civ_k0"],
    galaxiesCharted: 9, wondersFound: ["einsteinRing", "blazar", "magnetar", "stellarStream", "greenPea"], ended: null,
  },
  fallen: menuFallen,
};
export const menuDead = {
  summary: {
    ...menuAlive.summary, id: "u_menu_dead", status: "ended", wars: 0,
    wondersFound: ["einsteinRing", "bulletCluster", "blazar", "frb", "magnetar", "pulsar", "stellarStream", "voidGalaxy", "greenPea"],
    ended: { endCondition: "heat-death", endedAt: new Date().toISOString(), finalAgeGyr: 13.1, civilizationsMet: 3, ascended: 1 },
  },
  fallen: menuFallen,
};
export const menuNone = { summary: null, fallen: menuFallen };