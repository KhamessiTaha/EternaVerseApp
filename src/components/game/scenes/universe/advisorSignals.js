// src/components/game/scenes/universe/advisorSignals.js
//
// Where things are, for the Curator's advisor (curator/advisor.js): vectors
// from the player to the nearest thing of each kind the advisor might point
// at. Read from the scene's systems, cached for a second (the HUD pushes far
// more often than that). A field the scene can't answer right now is null.

import { UPGRADE_TRACKS } from "../../content/upgradeCatalog.js";
import { requirementFor, canAfford } from "../../content/recipes.js";
import { canBearLife } from "../../world/lifeComet.js";

const CACHE_MS = 1000;
const NOTABLE = new Set(["rare", "exceptional", "legendary"]);

const vec = (from, to) => ({ dx: to.x - from.x, dy: to.y - from.y });
const dist2 = (from, to) => (to.x - from.x) ** 2 + (to.y - from.y) ** 2;

function nearest(from, items) {
  let best = null, bestD = Infinity;
  for (const it of items) {
    if (!it || !Number.isFinite(it.x) || !Number.isFinite(it.y)) continue;
    const d = dist2(from, it);
    if (d < bestD) { bestD = d; best = it; }
  }
  return best;
}

const safe = (fn) => { try { return fn(); } catch { return null; } };

function loadedChunks(scene) {
  const chunks = scene.chunkSystem?.loadedChunks;
  return chunks ? [...(chunks.values?.() ?? chunks)] : [];
}

/** The cheapest upgrade step the research points and the hold both cover. */
export function cheapestUpgrade(universe) {
  const points = universe?.research?.points ?? 0;
  const materials = universe?.materials || {};
  let best = null;
  for (const [track, info] of Object.entries(UPGRADE_TRACKS)) {
    const level = universe?.upgrades?.[track] || 0;
    if (level >= info.costs.length) continue;
    const cost = info.costs[level];
    if (points < cost || !canAfford(materials, requirementFor(track, level)).ok) continue;
    if (!best || cost < best.cost) best = { label: info.label, cost };
  }
  return best && { label: best.label };
}

function compute(scene) {
  const p = scene.player;
  if (!p) return null;
  const at = { x: p.x, y: p.y };
  const chunks = loadedChunks(scene);
  const toward = (thing) => (thing ? vec(at, thing) : null);

  const anomalies = safe(() => scene.anomalySystem.all(scene.chunkSystem?.loadedChunks)) || [];
  const awake = anomalies.filter((a) => a.awake);

  const salvage = nearest(at, chunks.flatMap((c) => (c.salvage || []).filter((m) => !m.collected)));

  // A world that would take the Life Comet, while one is in tow.
  const comet = scene.lifeCometSystem;
  const water = comet?.state === "towed"
    ? safe(() => {
      const seeded = comet._seededIds?.() ?? new Set();
      return nearest(at, comet._planets().filter((w) => canBearLife(w.objectClass) && !seeded.has(w.id)));
    })
    : null;

  // The situation's stage, or during a surge its nearest tear.
  const sit = scene.situationDirector?.active;
  const surgeOn = !!scene.surgeSystem?.active;
  const situation = sit && Number.isFinite(sit.x) ? sit : surgeOn ? nearest(at, awake) : null;

  // Your people, when the Locator can point at them at this scale.
  const u = scene.universe;
  const chosen = u?.chosenCivId ? (u.civilizations || []).find((c) => c.id === u.chosenCivId) : null;
  const people = chosen && !chosen.extinct ? safe(() => scene.waypointSystem?.locateCiv?.(chosen)?.pos ?? null) : null;

  const notable = nearest(at, safe(() => scene.scanSystem?._candidates?.()
    .filter((c) => NOTABLE.has(c.discovery?.rarity))) || []);

  const leads = safe(() => scene.rumourSystem?.store?.list?.()) || [];
  const lead = nearest(at, leads);
  const leadInside = !!lead && Math.sqrt(dist2(at, lead)) <= (lead.r ?? 0);
  const origin = scene.signalSystem?.lastSweep?.origin;
  const swept = leadInside && !!origin && Math.sqrt(dist2(origin, lead)) <= (lead.r ?? 0);

  return {
    anomaly: toward(nearest(at, awake)),
    salvage: toward(salvage),
    water: toward(water),
    situation: toward(situation),
    people: toward(people),
    notable: toward(notable),
    lead: toward(lead),
    affordable: cheapestUpgrade(u),
    // The Daily Survey lives in the page (useDailySurvey), not the scene.
    surveyLeft: null,
    leadInside,
    swept,
  };
}

/** The advisor's view of the scene, at most once a second. */
export function advisorSignals(scene) {
  const now = scene?.time?.now ?? 0;
  const c = scene?._advisorCache;
  if (c && now - c.at < CACHE_MS) return c.value;
  const value = safe(() => compute(scene));
  if (scene) scene._advisorCache = { at: now, value };
  return value;
}
