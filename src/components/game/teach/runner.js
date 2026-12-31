// The moment runner: a pure state machine on the play clock. Each HUD push it
// takes the triggers' signals and says what should happen now:
//   { type: "pending", id }        the dark line starts to pulse
//   { type: "say", script }        the Curator speaks a moment line
//   { type: "unveil", id, from }   thread of light, ignite, card
//   { type: "light", id }          lit silently (the player found it)
//   { type: "whole", script }      every hidden line is lit, once ever
//
// Pacing (the anti-nagging rules): one moment at a time, in trigger order,
// at least GAP_MS from one card's end to the next start, nothing while
// blocked, and no line while one of the Curator's questions is open.
import { HIDDEN_IDS, PREREQS, WHOLE_LINE } from "../content/spectrum.js";
import { parseLine } from "../curator/script.js";

export const GAP_MS = 45000;
export const CARD_MS = 11000;
export const WHOLE_DELAY_MS = 12000;

/** About how long the Eye takes to type a script (its speech runs ~32 ms a character). */
export function speakMs(script) {
  const p = parseLine(script);
  return p.plain.length * 32 + p.pauseMs + 600;
}

export function createTeach(lit = [], { taught = [] } = {}) {
  const set = new Set(lit);
  // Taught in an earlier universe: the Warden already knows it, so here it
  // lights silently when used - no second moment, no card.
  const known = new Set(taught);
  return {
    lit: set,
    taught: known,
    queue: [],            // { id, line, from, resume? }
    waiting: new Map(),   // id -> true: its warning was said, the act hasn't happened yet
    preSaid: new Set(),
    active: null,         // { id, phase: "speak" | "pre" | "card", speakUntil, cardUntil, from, readyFrom? }
    lastEndAt: -Infinity,
    lastLitAt: -Infinity,
    // A player whose six are all lit at load never hears "whole" on load, and
    // a Warden who was taught all six heard it once already, in another universe.
    wholeDone: HIDDEN_IDS.every((id) => set.has(id) || known.has(id)),
  };
}

export const isLit = (state, id) => state.lit.has(id);

const prereqsMet = (state, id) => (PREREQS[id] || []).every((p) => state.lit.has(p));
const queued = (state, id) => state.queue.find((q) => q.id === id);

export function stepTeach(state, { now, blocked, promptOpen, signals = [] }) {
  const actions = [];
  const candidates = [];

  // 1-3. Read the signals.
  for (const s of signals) {
    if (!s || state.lit.has(s.id)) continue;
    if (s.kind === "silent" || (state.taught?.has(s.id) && (s.kind === "ready" || s.kind === "pending"))) {
      if (state.active?.id === s.id) continue; // an active moment finishes normally
      state.queue = state.queue.filter((q) => q.id !== s.id);
      state.waiting.delete(s.id);
      state.lit.add(s.id);
      state.lastLitAt = now;
      actions.push({ type: "light", id: s.id });
      continue;
    }
    if (!prereqsMet(state, s.id)) continue;
    if (s.kind === "ready") {
      if (state.active?.id === s.id) {
        if (state.active.phase === "pre") state.active.readyFrom = s.from;
        continue;
      }
      if (state.waiting.has(s.id)) {
        state.waiting.delete(s.id);
        state.queue.unshift({ id: s.id, line: null, from: s.from, resume: true });
        continue;
      }
      const q = queued(state, s.id);
      if (q) {
        if (q.line && s.line) { q.line = s.line; q.from = s.from; }
      } else {
        state.queue.push({ id: s.id, line: s.line ?? null, from: s.from });
      }
    } else if (s.kind === "pending") {
      if (!state.preSaid.has(s.id) && !state.waiting.has(s.id) && !queued(state, s.id) && state.active?.id !== s.id && s.line) {
        candidates.push(s);
      }
    }
  }

  // 4. Advance the active moment.
  const a = state.active;
  if (a && (a.phase === "speak" || a.phase === "pre") && now >= a.speakUntil) {
    if (a.phase === "speak") {
      unveil(state, a.id, a.from, a.speakUntil, actions);
    } else {
      // The warning is said; its moment waits on the act. It doesn't count as a card,
      // but nothing else starts for a gap after it.
      state.lastEndAt = a.speakUntil;
      state.active = null;
      if (a.readyFrom) state.queue.unshift({ id: a.id, line: null, from: a.readyFrom, resume: true });
      else state.waiting.set(a.id, true);
    }
  }
  if (state.active?.phase === "card" && now >= state.active.cardUntil) {
    state.lastEndAt = state.active.cardUntil;
    state.active = null;
  }

  // 5. Start something.
  if (!state.active && !blocked) {
    const head = state.queue[0];
    const gapOk = now - state.lastEndAt >= GAP_MS;
    if (head) {
      if ((head.resume || gapOk) && (head.line == null || !promptOpen)) {
        state.queue.shift();
        if (head.line) {
          actions.push({ type: "pending", id: head.id }, { type: "say", script: head.line });
          state.active = { id: head.id, phase: "speak", speakUntil: now + speakMs(head.line), from: head.from };
        } else {
          unveil(state, head.id, head.from, now, actions);
        }
      }
    } else if (candidates.length && gapOk && !promptOpen) {
      const c = candidates[0];
      state.preSaid.add(c.id);
      actions.push({ type: "pending", id: c.id }, { type: "say", script: c.line });
      state.active = { id: c.id, phase: "pre", speakUntil: now + speakMs(c.line), from: c.from };
    }
  }

  // 6. Whole.
  if (!state.wholeDone && !state.active && !blocked && !promptOpen
      && HIDDEN_IDS.every((id) => state.lit.has(id)) && now - state.lastLitAt >= WHOLE_DELAY_MS) {
    state.wholeDone = true;
    actions.push({ type: "whole", script: WHOLE_LINE });
  }

  return actions;
}

function unveil(state, id, from, at, actions) {
  state.lit.add(id);
  state.lastLitAt = at;
  state.active = { id, phase: "card", cardUntil: at + CARD_MS, from };
  actions.push({ type: "unveil", id, from });
}
