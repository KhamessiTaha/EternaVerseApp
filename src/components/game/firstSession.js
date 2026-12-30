// src/components/game/firstSession.js
//
// The Genesis Directive: a single, ordered arc that inducts a brand-new
// warden into the game's core loop. It exists because EternaVerse is
// deliberately deep, and a new player needs to be shown the spine once, in
// order, before the depth is legible.
//
// THE SPINE (reworked 2026-12-25): fly -> mend the tear by spawn -> scan ->
// HEAR A SIGNAL and Deep Sweep -> FIND YOUR FIRST WONDER -> make contact ->
// choose a people. The hunt is the part of the game that pulls you onward, and
// every universe already hides a guaranteed Wonder 3-5 sectors from spawn
// (world/wonders.js, cell 0:0) - so the first session gets a real climax a few
// minutes in instead of a checklist of verbs. "Descend a scale" left the arc:
// it's depth, not spine, and contact usually teaches it anyway (a civilization
// often lives inside a galaxy or star).
//
// Module singleton, same pattern as narrator/settings: Phaser systems post the
// motion beats (move, seal, sweep) via markBeat(); React derives the state
// beats (seal, scan, wonder, contact, champion) from the universe via
// syncUniverse(). The overlay (GenesisDirective.jsx) renders whatever is
// current. Progress is persisted per universe, so a reload mid-arc RESUMES it
// (the arc is long enough now that losing it to a refresh would be cruel);
// completion persists as 'done' so it never returns. Veterans opening an
// already-progressed universe are quietly opted out, never tutorialized.
import { isTutorialDone, markTutorialDone } from './tutorialGate.js';
import { isWonderClass } from './world/wonders.js';

export const GENESIS_BEATS = [
  {
    id: 'move',
    label: 'Take the helm',
    hint: 'move',
    instruction: 'Thrust and turn. You are a vessel the size of a thought, adrift between galaxies.',
  },
  {
    id: 'seal',
    label: 'Mend the tear',
    hint: 'F',
    instruction: 'Space is torn right beside you. Fly into it and hold F to seal it - the universe is a thing that can be kept.',
  },
  {
    id: 'scan',
    label: 'Catalog first light',
    hint: 'V',
    instruction: 'Drift up to a galaxy and scan it. Every object you name becomes research - and a Codex entry.',
  },
  {
    id: 'sweep',
    label: 'Listen',
    hint: 'E',
    instruction: 'Something rare is out there, calling. Deep Sweep shows roughly which way and how far - it is a hint, not an arrow.',
  },
  {
    id: 'wonder',
    label: 'Find your first Wonder',
    hint: 'E · follow · V',
    instruction: 'Fly the wedge and sweep again: warmer or colder. When the signal locks, it is close enough to see. Scan it.',
  },
  {
    id: 'contact',
    label: 'Make first contact',
    hint: 'F · G',
    instruction: 'Life is rare this early. Catch the life comet, carry it into a star system and release it at a world [F] - then hail your people [G].',
  },
  {
    id: 'champion',
    label: 'Choose your people',
    hint: '★',
    instruction: 'Champion one species and their whole story becomes yours to shepherd - from first fire to the stars.',
  },
];

const BEAT_IDS = GENESIS_BEATS.map((b) => b.id);
export const beatIndex = (id) => BEAT_IDS.indexOf(id);

// ---------------------------------------------------------------- controls
//
// Progressive disclosure for the controls list: during the arc it shows only
// the keys the player has been asked to use so far, so a new warden isn't
// handed twelve verbs before they've flown a metre. A beat's keys appear when
// it becomes CURRENT (that's when you need them).

export const CONTROL_IDS = [
  'move', 'resolve', 'fire', 'mode', 'scan', 'sweep', 'contact',
  'materials', 'crafting', 'ability', 'boost', 'menu',
];

const BEAT_CONTROLS = {
  move: ['move', 'menu'],
  seal: ['resolve'],
  scan: ['scan'],
  sweep: ['sweep', 'boost'],
  wonder: [],
  contact: ['contact'],
  champion: [],
};

/**
 * Which controls to list for an arc snapshot ({ active, finished, done }):
 * a Set of CONTROL_IDS, or null for "all of them" (no arc, or arc complete).
 */
export function visibleControls(snap) {
  if (!snap?.active || snap.finished) return null;
  const done = snap.done instanceof Set ? snap.done : new Set(snap.done || []);
  const current = GENESIS_BEATS.findIndex((b) => !done.has(b.id));
  if (current < 0) return null;
  const out = new Set();
  for (let i = 0; i <= current; i++) for (const c of BEAT_CONTROLS[BEAT_IDS[i]] || []) out.add(c);
  return out;
}

// ---------------------------------------------------------------- storage

const STORAGE_PREFIX = 'eterna:genesis:';
const storageKey = (uid) => `${STORAGE_PREFIX}${uid}`;

/** 'done', { done: [...] } for an arc in progress, or null if never started. */
const readSaved = (uid) => {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (raw == null) return null;
    if (raw === 'done') return 'done';
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.done) ? { done: parsed.done.filter((id) => BEAT_IDS.includes(id)) } : null;
  } catch {
    return null;
  }
};
const write = (uid, value) => {
  try {
    localStorage.setItem(storageKey(uid), value);
  } catch {
    /* private mode / quota - the arc simply won't be remembered */
  }
};
const writeDone = (uid) => write(uid, 'done');
const writeProgress = (uid, done) => write(uid, JSON.stringify({ v: 2, done: [...done] }));

// ---------------------------------------------------------------- state

let listeners = new Set();
const state = {
  active: false, // arc is running for the current universe
  universeId: null,
  done: new Set(), // completed beat ids
  finished: false, // every beat complete (drives the closing flourish)
};

const snapshot = () => ({ active: state.active, finished: state.finished, done: new Set(state.done) });
const emit = () => {
  const snap = snapshot();
  listeners.forEach((fn) => fn(snap));
};

export function onGenesis(fn) {
  listeners.add(fn);
  fn(snapshot());
  return () => listeners.delete(fn);
}

/** The current beat: first one not yet completed, or null when finished. */
export function currentBeat() {
  return GENESIS_BEATS.find((b) => !state.done.has(b.id)) || null;
}

export const isGenesisActive = () => state.active;

/**
 * True while the arc is running and hasn't reached beat `id` yet - so a system
 * can hold back its own first-time teaching until the arc gets there, instead
 * of talking over whatever the player is being asked to do now.
 */
export function genesisHolds(id) {
  if (!state.active) return false;
  const current = currentBeat();
  return !!current && beatIndex(current.id) < beatIndex(id);
}

// A universe is "fresh" - a genuine first session - only if the player has
// done none of the things the arc teaches. Anyone past that point (a returning
// warden) is opted out silently so we never tutorialize a veteran.
function isFresh(universe) {
  if (!universe) return false;
  const noScans = (universe.discoveries || []).length === 0;
  const noChosen = !universe.chosenCivId;
  const noContact = !(universe.civilizations || []).some((c) => c.observed || (c.relationship || 0) !== 0);
  const noIntervention = (universe.metrics?.playerInterventions || 0) === 0;
  return noScans && noChosen && noContact && noIntervention;
}

/**
 * Decide, on universe load, whether the arc should run. Idempotent per id.
 * Returns true if the arc is (or became) active.
 */
export function considerStart(universe) {
  const uid = universe?._id || universe?.id;
  if (!uid) return false;

  // Same universe already evaluated - nothing changes here.
  if (state.universeId === uid) return state.active;

  state.universeId = uid;
  state.done = new Set();
  state.finished = false;

  const saved = readSaved(uid);
  if (saved && saved !== 'done') {
    // An arc in progress: pick it up where the player left it, even though
    // the universe is no longer "fresh" (they've scanned - that's the point).
    state.done = new Set(saved.done);
    state.finished = state.done.size === GENESIS_BEATS.length;
    state.active = true;
    emit();
    return true;
  }

  // The checklist is part of the once-per-account tutorial: a returning warden
  // who's done it, or anyone already past the fresh state, is opted out.
  if (saved === 'done' || isTutorialDone() || !isFresh(universe)) {
    writeDone(uid);
    state.active = false;
    emit();
    return false;
  }

  state.active = true;
  writeProgress(uid, state.done);
  emit();
  return true;
}

/** Mark a beat complete (from Phaser: 'move', 'seal', 'sweep'). No-op once done. */
export function markBeat(id) {
  if (!state.active || state.done.has(id)) return;
  if (!BEAT_IDS.includes(id)) return;
  state.done.add(id);
  if (state.done.size === GENESIS_BEATS.length) state.finished = true;
  if (state.universeId) writeProgress(state.universeId, state.done);
  emit();
}

/** Derive the state beats from the live universe (called on every refresh). */
export function syncUniverse(universe) {
  if (!state.active || !universe) return;
  if ((universe.metrics?.anomaliesResolved || 0) > 0 || (universe.resolvedMinorAnomalies || []).length > 0) {
    markBeat('seal');
  }
  if ((universe.discoveries || []).length > 0) markBeat('scan');
  if ((universe.discoveries || []).some((d) => d?.category === 'wonder' || isWonderClass(d?.objectClass))) {
    // Stumbled on it without sweeping: don't leave "Listen" asking for a
    // signal that is no longer there.
    markBeat('sweep');
    markBeat('wonder');
  }
  // A people seeded with a life comet is born with a relationship (they
  // worship the one who threw it), so for them only the hail counts.
  if ((universe.civilizations || []).some((c) => c.observed || (!c.seeded && (c.relationship || 0) !== 0))) {
    markBeat('contact');
  }
  if (universe.chosenCivId) markBeat('contact'); // championing implies contact
  if (universe.chosenCivId) markBeat('champion');
}

/** Dismiss the arc for good - completion flourish finished, or player skipped. */
export function dismissGenesis() {
  if (state.universeId) writeDone(state.universeId);
  markTutorialDone(); // engaging with (or skipping) the checklist counts as done
  state.active = false;
  emit();
}
