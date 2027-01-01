// src/components/game/lore/loreStore.js
//
// What the warden has learned from the world's objects: comet molecules,
// derelict logs, forged elements, remnants visited. Device-wide memory
// (localStorage "ev:lore"), like the Curator's answers: the world dies, the
// warden remembers. Read by the Codex's Lore tab. Every failure reads as
// "nothing" and never throws.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
const KEY = "ev:lore";
const LOG_CAP = 60;
const listeners = new Set();

const strings = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === "string") : []);
const isLog = (l) => l && typeof l === "object" && typeof l.id === "string" && typeof l.text === "string";

function read(storage) {
  let raw = null;
  try {
    raw = JSON.parse(storage?.getItem(KEY) ?? "null");
  } catch {
    raw = null;
  }
  const r = raw && typeof raw === "object" ? raw : {};
  const logs = Array.isArray(r.logs) ? r.logs.filter(isLog) : [];
  return {
    molecules: strings(r.molecules),
    logs,
    elements: strings(r.elements),
    remnants: Number.isInteger(r.remnants) && r.remnants > 0 ? r.remnants : 0,
    blackBoxes: logs.filter((l) => l.blackBox).length,
  };
}

function write(lore, storage) {
  const { blackBoxes, ...rest } = lore; // derived, never stored
  void blackBoxes;
  try {
    storage?.setItem(KEY, JSON.stringify(rest));
  } catch {
    // Private mode or a full disk: this session's lore is simply not kept.
  }
  for (const fn of listeners) {
    try { fn(); } catch { /* a listener's bug is its own */ }
  }
}

export function getLore(storage = globalThis.localStorage) {
  return read(storage);
}

/** Record molecules; returns the ones that were new. */
export function addMolecules(ids, storage = globalThis.localStorage) {
  const lore = read(storage);
  const fresh = strings(ids).filter((id, i, all) => !lore.molecules.includes(id) && all.indexOf(id) === i);
  if (fresh.length) write({ ...lore, molecules: [...lore.molecules, ...fresh] }, storage);
  return fresh;
}

/** Record one log ({ id, ship, title, text, blackBox? }); false if already kept. */
export function addLog(log, storage = globalThis.localStorage) {
  if (!isLog(log)) return false;
  const lore = read(storage);
  if (lore.logs.some((l) => l.id === log.id)) return false;
  write({ ...lore, logs: [log, ...lore.logs].slice(0, LOG_CAP) }, storage);
  return true;
}

export function addElements(symbols, storage = globalThis.localStorage) {
  const lore = read(storage);
  const fresh = strings(symbols).filter((s, i, all) => !lore.elements.includes(s) && all.indexOf(s) === i);
  if (fresh.length) write({ ...lore, elements: [...lore.elements, ...fresh] }, storage);
  return fresh;
}

export function visitRemnant(storage = globalThis.localStorage) {
  const lore = read(storage);
  write({ ...lore, remnants: lore.remnants + 1 }, storage);
}

export function subscribeLore(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function resetLore(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(KEY);
  } catch {
    // As above.
  }
}
