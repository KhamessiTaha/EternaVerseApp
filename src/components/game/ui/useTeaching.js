// src/components/game/ui/useTeaching.js
//
// Teaching the hidden systems, in React. The logic is pure and tested
// (teach/triggers, teach/runner); this hook only feeds it and performs what
// it says: the Curator's line, the thread of light, the ignite, the card.
//
// It steps the runner on every HUD push, on its own play clock: the clock
// stands still while the game is paused or a minigame owns the screen, so a
// card or a gap never runs out behind a menu.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SPECTRUM, HIDDEN_IDS, lineFor, darkAskLine } from '../content/spectrum.js';
import { evaluateTriggers } from '../teach/triggers.js';
import { createTeach, stepTeach } from '../teach/runner.js';
import { derivedKnown } from '../teach/derived.js';
import { getTaught, markTaught, getLit, markLit } from '../teach/knownStore.js';
import { onTeach } from '../teach/teachEvents.js';
import { hasOpened } from './openedStore.js';
import { getDirectivesDone } from '../wardenProgress.js';
import {
  narrateTeaching, curatorChannelHeld, onNarratorPause, curatorReact, setDarkLineHint,
} from '../narrator.js';
import { playSfx } from '../audio.js';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const THREAD_MS = 1100;
const IGNITE_MS = 1700;
const CARD_FADE_MS = 1200;
const ASK_PULSE_MS = 6500;
const WHOLE_RUN_MS = 2600;
const MAX_STEP_MS = 500;

const ALWAYS_LIT = SPECTRUM.filter((l) => l.known).map((l) => l.id);
const PANELS = [...new Set(SPECTRUM.map((l) => l.panel))];

export function useTeaching({ universe, hudData, genesisActive, onOpenPanel }) {
  const reduced = useMemo(prefersReducedMotion, []);
  const stRef = useRef(null);
  const clockRef = useRef(0);
  const wallRef = useRef(null);
  const pausedRef = useRef(false);
  const eventsRef = useRef([]);
  const openedRef = useRef(null);
  const slotsRef = useRef({});
  const bandRef = useRef(null);
  const universeRef = useRef(universe);
  universeRef.current = universe;
  const openRef = useRef(onOpenPanel);
  openRef.current = onOpenPanel;
  const askTurnRef = useRef(0);
  const timersRef = useRef(new Set());

  const [lit, setLit] = useState(() => new Set(ALWAYS_LIT));
  const [pending, setPending] = useState(() => new Set());
  const [igniting, setIgniting] = useState(null);
  const [card, setCard] = useState(null);       // { id, out }
  const [thread, setThread] = useState(null);   // { id, from, to, color, key }
  const [fresh, setFresh] = useState(() => new Set());
  const [pulse, setPulse] = useState(null);
  const [whole, setWhole] = useState(false);

  const later = useCallback((fn, ms) => {
    const t = setTimeout(() => { timersRef.current.delete(t); fn(); }, ms);
    timersRef.current.add(t);
  }, []);
  useEffect(() => () => { for (const t of timersRef.current) clearTimeout(t); }, []);

  const addTo = (setter, id) => setter((s) => (s.has(id) ? s : new Set([...s, id])));
  const dropFrom = (setter, id) => setter((s) => {
    if (!s.has(id)) return s;
    const n = new Set(s); n.delete(id); return n;
  });

  // Pause, harvest and Self events, and "Tell me something" riddles.
  useEffect(() => onNarratorPause((p) => { pausedRef.current = !!p; }), []);
  useEffect(() => onTeach((e) => { eventsRef.current.push(e); }), []);

  const pulseLine = useCallback((id) => {
    setPulse(id);
    later(() => setPulse((p) => (p === id ? null : p)), ASK_PULSE_MS);
  }, [later]);

  useEffect(() => {
    setDarkLineHint(() => {
      const st = stRef.current;
      if (!st) return null;
      const dark = HIDDEN_IDS.filter((id) => !st.lit.has(id));
      if (!dark.length) return null;
      const id = dark[askTurnRef.current++ % dark.length];
      pulseLine(id);
      return darkAskLine(id);
    });
    return () => setDarkLineHint(null);
  }, [pulseLine]);

  const slotCenter = (id) => {
    const r = slotsRef.current[id]?.getBoundingClientRect?.();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  };

  const ignite = useCallback((id) => {
    setThread((t) => (t?.id === id ? null : t));
    dropFrom(setPending, id);
    addTo(setLit, id);
    addTo(setFresh, id);
    setIgniting(id);
    later(() => setIgniting((g) => (g === id ? null : g)), IGNITE_MS);
    playSfx('discovery', 'exceptional');
    curatorReact('learned');
    setCard({ id, out: false });
  }, [later]);

  const fadeCard = useCallback(() => {
    setCard((c) => {
      if (!c || c.out) return c;
      const id = c.id;
      later(() => setCard((x) => (x?.id === id ? null : x)), CARD_FADE_MS);
      return { ...c, out: true };
    });
  }, [later]);

  // The runner, stepped on every HUD push.
  useEffect(() => {
    const u = universeRef.current;
    if (!u || !hudData) return;
    if (!stRef.current) {
      openedRef.current = new Set(PANELS.filter((p) => hasOpened(p)));
      // Lit is per universe; taught is the Warden's, and only decides whether a
      // line lights with a moment or silently (teach/knownStore.js).
      const known = new Set([
        ...getLit(u._id),
        ...derivedKnown({ universe: u, opened: (p) => openedRef.current.has(p), directivesDone: getDirectivesDone() }),
      ]);
      stRef.current = createTeach(HIDDEN_IDS.filter((id) => known.has(id)), { taught: getTaught() });
      setLit(new Set([...ALWAYS_LIT, ...stRef.current.lit]));
    }
    const st = stRef.current;

    const wall = performance.now();
    const dt = wallRef.current == null ? 0 : Math.min(MAX_STEP_MS, wall - wallRef.current);
    wallRef.current = wall;
    const paused = pausedRef.current;
    if (!paused && !hudData.minigame) clockRef.current += dt;

    const marks = hudData.curatorMarks ?? {};
    const signals = evaluateTriggers({
      universe: u, marks, events: eventsRef.current.splice(0), opened: (p) => openedRef.current.has(p),
    });
    const actions = stepTeach(st, {
      now: clockRef.current,
      blocked: paused || !!hudData.minigame || !!genesisActive || !!hudData.curatorBusy,
      promptOpen: curatorChannelHeld(),
      signals,
    });

    for (const a of actions) {
      if (a.type === 'pending') addTo(setPending, a.id);
      else if (a.type === 'say') narrateTeaching(a.script);
      else if (a.type === 'light') {
        markTaught(a.id);
        markLit(u._id, a.id);
        dropFrom(setPending, a.id);
        addTo(setLit, a.id);
      } else if (a.type === 'unveil') {
        markTaught(a.id);
        markLit(u._id, a.id);
        const m = marks[a.from];
        const from = m?.on ? m : marks.ship?.on ? marks.ship : null;
        const to = slotCenter(a.id);
        if (reduced || !to) ignite(a.id);
        else {
          const band = bandRef.current?.getBoundingClientRect?.();
          const start = from ?? (band ? { x: band.left + band.width / 2, y: band.bottom + 160 } : to);
          setThread({ id: a.id, from: { x: start.x, y: start.y }, to, color: lineFor(a.id).color, key: `${a.id}:${clockRef.current}` });
          later(() => ignite(a.id), THREAD_MS);
        }
      } else if (a.type === 'whole') {
        if (!reduced) {
          setWhole(true);
          later(() => setWhole(false), WHOLE_RUN_MS);
        }
        playSfx('wonder');
        narrateTeaching(a.script);
      }
    }

    // The card holds while the runner says it does (play clock), then fades.
    if (card && !card.out && !(st.active?.phase === 'card' && st.active.id === card.id)) fadeCard();
  }, [hudData]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A panel opened: the card for it leaves, its key's dot goes, and it may light silently. */
  const panelOpened = useCallback((panel) => {
    openedRef.current?.add(panel);
    setFresh((s) => {
      const n = new Set([...s].filter((id) => lineFor(id)?.panel !== panel));
      return n.size === s.size ? s : n;
    });
    setCard((c) => (c && lineFor(c.id)?.panel === panel ? null : c));
  }, []);

  const onLineClick = useCallback((id) => {
    const line = lineFor(id);
    if (!line) return;
    if (lit.has(id)) { openRef.current?.(line.panel); return; }
    if (narrateTeaching(darkAskLine(id), { now: true })) pulseLine(id);
  }, [lit, pulseLine]);

  const registerSlot = useCallback((id, el) => { slotsRef.current[id] = el; }, []);
  const registerBand = useCallback((el) => { bandRef.current = el; }, []);
  const onThreadDone = useCallback((id) => setThread((t) => (t?.id === id ? null : t)), []);

  return {
    lit, pending, igniting, card, thread, fresh, pulse, whole, reduced,
    count: lit.size,
    registerSlot, registerBand, onLineClick, onThreadDone, panelOpened,
  };
}
