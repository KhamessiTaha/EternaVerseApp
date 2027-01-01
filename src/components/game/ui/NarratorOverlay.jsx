// src/components/game/ui/NarratorOverlay.jsx
//
// The Curator: an Eye that watches the game with you, feels things about it,
// and talks. This component owns what the Eye knows: the narrator's lines and
// questions, its reactions, and a plain snapshot of the world rebuilt from the
// HUD feed (curator/mind.js), which it diffs to notice what changed. The Eye
// itself (CuratorEye) owns the drawing loop, the gaze, pokes and stares.
//
// The Eye is always there, bottom centre: a 140x150 slot that never jumps.
// Behind a menu (paused) or during a minigame the whole overlay steps aside,
// and the line resumes mid-word on return.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  onNarration, onPrompt, onNarratorPause, onCuratorReaction, answerCurator, closeAskMenu,
  setCuratorWorldGetter, setCuratorLogOpener, exportRapport, narrate, curatorReact,
} from '../narrator.js';
import { emotionOf } from '../curator/moods.js';
import { createBrain, lineStarted, lineEnded, applyReaction, feel } from '../curator/director.js';
import { buildCuratorWorld, diffWorld, reaction } from '../curator/mind.js';
import { STILL } from '../curator/lines.js';
import { currentDirective } from '../content/directives.js';
import { getDirectivesDone } from '../wardenProgress.js';
import { civDesignation } from '../utils';
import { playSfx } from '../audio.js';
import { CuratorEye } from './CuratorEye';
import { session, wakeUp } from './curatorSession';

const SLEEPY_MS = 9000;           // mind.baseMood: still this long and it dozes
const STILL_LINE_MS = SLEEPY_MS + 16000;

// The universe the Curator last watched, so a reload isn't "a new one".
const LAST_WATCHED_KEY = 'ev:curator-last-universe';
const readLastWatched = () => { try { return localStorage.getItem(LAST_WATCHED_KEY); } catch { return null; } };
const writeLastWatched = (id) => { try { if (id) localStorage.setItem(LAST_WATCHED_KEY, id); } catch { /* private mode */ } };

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const NarratorOverlay = ({ universe, hudData, onOpenLog }) => {
  const brainRef = useRef(null);
  if (!brainRef.current) brainRef.current = createBrain();
  const brain = brainRef.current;
  const worldRef = useRef(null);
  const textRef = useRef(null);
  const caretRef = useRef(null);
  const logRef = useRef(onOpenLog);
  logRef.current = onOpenLog;
  const track = useRef({ stillMs: 0, lastAt: null, lostAt: null, lastChosenId: null, directive: null, directiveAt: -1e9 });
  const reduced = useMemo(prefersReducedMotion, []);

  const [line, setLine] = useState(null);
  const [prompt, setPrompt] = useState(null);
  const [paused, setPaused] = useState(false);
  const [moodId, setMoodId] = useState(brain.eye.m);
  const [readyKey, setReadyKey] = useState(null);
  const [shownItem, setShownItem] = useState(null);

  useEffect(() => { brain.onMood = setMoodId; return () => { brain.onMood = null; }; }, [brain]);
  useEffect(() => onNarration(setLine), []);
  useEffect(() => onPrompt(setPrompt), []);
  useEffect(() => onNarratorPause(setPaused), []);
  useEffect(() => {
    setCuratorWorldGetter(() => worldRef.current);
    setCuratorLogOpener(() => logRef.current?.());
    return () => { setCuratorWorldGetter(null); setCuratorLogOpener(null); };
  }, []);

  // Reactions: its face, an act, a look or a beam (the narrator decides any line).
  useEffect(() => onCuratorReaction(({ kind, data }) => {
    const world = worldRef.current;
    applyReaction(brain, reaction(kind, data, world || undefined), { marks: world?.marks, play: playSfx, reduced });
  }), [brain, reduced]);

  // A live question owns the Eye; otherwise the current line does.
  const active = prompt ? { ...prompt, isPrompt: true } : line;
  const activeKey = active ? `${active.isPrompt ? 'p' : 'l'}:${active.id}` : null;
  useEffect(() => {
    if (!active) { if (brain.active) lineEnded(brain); return; }
    if (textRef.current) textRef.current.textContent = '';
    setShownItem({ key: activeKey, isPrompt: !!active.isPrompt, isAsk: !!active.isAsk, options: active.options || [] });
    lineStarted(brain, { ...active, id: activeKey }, { marks: worldRef.current?.marks, play: playSfx, reduced, quick: !!active.isAsk });
    if (active.isAsk) setReadyKey(activeKey); // the menu's options show at once
  }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The world, on every HUD push: rebuilt, diffed, and every change becomes
  // a reaction. Also: how long you've held still (it dozes), and waking.
  useEffect(() => {
    if (!universe?._id) return;
    const tr = track.current, now = performance.now();
    const dtMs = tr.lastAt == null ? 0 : Math.min(500, now - tr.lastAt);
    tr.lastAt = now;
    if (brain.stillReset) { tr.stillMs = 0; brain.stillReset = false; }
    if (!paused && !hudData?.minigame) {
      if (hudData?.travel?.moving) {
        if (tr.stillMs > SLEEPY_MS) wakeUp(brain, { reduced });
        tr.stillMs = 0;
      } else tr.stillMs += dtMs;
    }
    if (tr.stillMs >= STILL_LINE_MS && !session.still) { session.still = true; narrate(STILL); }
    if (universe.chosenCivId) tr.lastChosenId = universe.chosenCivId;
    if (now - tr.directiveAt > 2000) { tr.directive = currentDirective(getDirectivesDone()); tr.directiveAt = now; }
    const world = buildCuratorWorld(universe, hudData, {
      stillMs: tr.stillMs,
      lostAgoMs: tr.lostAt == null ? Infinity : Date.now() - tr.lostAt,
      answers: exportRapport().answers,
      lastChosenId: tr.lastChosenId,
      directive: tr.directive,
      nameOf: civDesignation,
    });
    const first = !worldRef.current;
    const events = diffWorld(worldRef.current, world, first ? { lastSeen: readLastWatched() } : undefined);
    if (first || worldRef.current.universeId !== world.universeId) writeLastWatched(world.universeId);
    worldRef.current = world;
    for (const ev of events) {
      if (ev.kind === 'reset') tr.lostAt = null;
      if (ev.kind === 'lost') tr.lostAt = Date.now();
      curatorReact(ev.kind, ev.data);
    }
  }, [hudData, universe]); // eslint-disable-line react-hooks/exhaustive-deps

  // Number keys answer; Esc closes the ask menu. Capture phase, swallowed,
  // so the game never also sees them.
  const optionsReady = !!prompt && readyKey === activeKey;
  useEffect(() => {
    if (!optionsReady || paused) return;
    const onKey = (ev) => {
      const n = parseInt(ev.key, 10);
      if (n >= 1 && n <= (prompt.options?.length || 0)) {
        ev.stopPropagation(); ev.preventDefault();
        playSfx('uiClick');
        answerCurator(n - 1);
      } else if (ev.key === 'Escape' && prompt.isAsk) {
        ev.stopPropagation(); ev.preventDefault();
        playSfx('uiClose');
        closeAskMenu();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [optionsReady, prompt, paused]);

  // Considering an answer: the Eye leans the way that answer would.
  const considerOption = (el, opt) => { brain.hoverOpt = el; if (opt.lean) feel(brain, opt.lean); };
  const leaveOption = () => { brain.hoverOpt = null; if (prompt?.isAsk) feel(brain, 'curious'); };

  // Hidden behind a menu or a minigame; it picks up where it was.
  if (paused || hudData?.minigame) return null;
  const e = emotionOf(moodId);

  return (
    <div className="pointer-events-none w-[min(92vw,640px)]">
      <style>{`
        @keyframes cur-caret { 50% { opacity: 0; } }
        .cur-caret { animation: cur-caret 0.9s steps(1) infinite; margin-left: 1px; }
      `}</style>
      <div className="flex items-center gap-3">
        <CuratorEye
          brain={brain}
          worldRef={worldRef}
          reduced={reduced}
          textRef={textRef}
          caretRef={caretRef}
          onTypingDone={(l) => setReadyKey(l.id)}
        />
        <div className="min-w-0 flex-1 text-left" style={{ opacity: active ? 1 : 0, transition: 'opacity .55s ease' }}>
          {shownItem && (
            <>
              <div className="text-[14px] mb-0.5" style={{ color: e.color, transition: 'color .6s' }}>
                {shownItem.isPrompt ? 'The Curator, asking' : 'The Curator'}
              </div>
              <p className="font-serif italic font-light text-[21px] leading-snug text-star">
                <span ref={textRef} />
                <span ref={caretRef} className="cur-caret not-italic" style={{ color: e.color }}>▌</span>
              </p>

              {/* A question's answers: number keys or a click. */}
              {active && shownItem.isPrompt && optionsReady && (
                <div className="mt-2.5 flex flex-col items-start gap-1" style={{ animation: 'toast-in 0.3s ease-out' }}>
                  {shownItem.options.map((opt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => { playSfx('uiClick'); answerCurator(i); }}
                      onMouseEnter={(ev) => considerOption(ev.currentTarget, opt)}
                      onFocus={(ev) => considerOption(ev.currentTarget, opt)}
                      onMouseLeave={leaveOption}
                      onBlur={leaveOption}
                      className="pointer-events-auto flex items-center gap-2.5 text-left text-[16px] text-star-2 hover:text-star transition-colors py-0.5"
                    >
                      <span
                        className="inline-block min-w-[22px] px-1.5 text-center font-medium text-[13px] leading-[18px] border border-b-2 rounded [text-shadow:none]"
                        style={{ borderColor: `${e.color}99`, color: e.color }}
                      >
                        {i + 1}
                      </span>
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
