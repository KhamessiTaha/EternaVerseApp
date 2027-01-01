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
  setNarratorSpeechDriven, onNarrationQueued, onSkip, skipLine, lineSpoken, deriveMood,
} from '../narrator.js';
import { parseLine } from '../curator/script.js';
import { chunkLine } from '../curator/chunks.js';
import { emotionOf, MOODS } from '../curator/moods.js';
import { createBrain, lineStarted, lineEnded, applyReaction, feel } from '../curator/director.js';
import { finishSpeech } from '../curator/speech.js';
import { paceOf } from '../curator/pace.js';
import { voiceEnabled, prefetchLine, startLine, stopLine, warmVoice } from '../curator/voice.js';
import { buildCuratorWorld, diffWorld, reaction } from '../curator/mind.js';
import { createAdvisorMemory, noteActivity, advise } from '../curator/advisor.js';
import { getSettings } from '../settings.js';
import { STILL } from '../curator/lines.js';
import { currentDirective } from '../content/directives.js';
import { getDirectivesDone } from '../wardenProgress.js';
import { civDesignation } from '../utils';
import { playSfx } from '../audio.js';
import { CuratorEye } from './CuratorEye';
import { session, wakeUp } from './curatorSession';

const SLEEPY_MS = 9000;           // mind.baseMood: still this long and it dozes
const ADVISE_EVERY_MS = 2000;     // how often the advisor takes a look
const AWAY_MS = 300000;           // this long still, or hidden, and it welcomes you back
// Reactions that mean the player is busy with something on purpose.
const ACTIVITY = new Set(['scanStart', 'scanDone', 'warmer', 'colder', 'learned', 'seal', 'choose', 'climb']);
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
  const track = useRef({ stillMs: 0, lastAt: null, lostAt: null, lastChosenId: null, directive: null, directiveAt: -1e9, advisedAt: -1e9 });
  const advisorRef = useRef(null);
  if (!advisorRef.current) advisorRef.current = createAdvisorMemory();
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
  // The Eye drives the narrator's speech: it reports when a line is said and
  // each beat. Queued lines fetch their voice early.
  useEffect(() => {
    setNarratorSpeechDriven(true);
    if (getSettings().curatorVoice === 'spoken') warmVoice();
    const offQueued = onNarrationQueued(prefetchLine);
    return () => { setNarratorSpeechDriven(false); offQueued(); stopLine(); };
  }, []);
  // The player's skip: the line shows whole, the voice stops, a short hold.
  useEffect(() => onSkip((id) => {
    if (brain.lineId !== id) { lineSpoken(id); return; }
    const text = finishSpeech(brain.speech);
    stopLine();
    if (textRef.current) textRef.current.textContent = text;
    if (caretRef.current) caretRef.current.style.display = 'none';
    lineSpoken(id);
  }), [brain]);
  // A tab hidden for five minutes or more counts as being away.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    let hiddenAt = null;
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt != null && Date.now() - hiddenAt >= AWAY_MS) track.current.away = true;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  useEffect(() => {
    setCuratorWorldGetter(() => worldRef.current);
    setCuratorLogOpener(() => logRef.current?.());
    return () => { setCuratorWorldGetter(null); setCuratorLogOpener(null); };
  }, []);

  // Reactions: its face, an act, a look or a beam (the narrator decides any line).
  useEffect(() => onCuratorReaction(({ kind, data }) => {
    if (ACTIVITY.has(kind)) noteActivity(advisorRef.current, performance.now());
    const world = worldRef.current;
    applyReaction(brain, reaction(kind, data, world || undefined), { marks: world?.marks, play: playSfx, reduced });
  }), [brain, reduced]);

  // A live question owns the Eye; otherwise the current line does.
  const active = prompt ? { ...prompt, isPrompt: true } : line;
  const activeKey = active ? `${active.isPrompt ? 'p' : 'l'}:${active.id}` : null;
  useEffect(() => {
    if (!active) { stopLine(); if (brain.active) lineEnded(brain); return; }
    if (textRef.current) textRef.current.textContent = '';
    setShownItem({ key: activeKey, isPrompt: !!active.isPrompt, isAsk: !!active.isAsk, options: active.options || [] });
    const s = getSettings();
    const pace = paceOf(s.curatorTextSpeed);
    const quick = !!active.isAsk;
    // George says it when the voice is on; otherwise the Eye types it, with
    // blips or silently. A question is chunked here, at its own mood, the
    // way the bake did (curator/voiceCatalog.js).
    const charMs = (mood) => (MOODS[mood] || MOODS.dry).speed * pace.char;
    let voice = null;
    if (voiceEnabled()) {
      let said = active;
      if (active.isPrompt) {
        const script = active.script ?? active.text ?? '';
        const parsed = parseLine(script);
        said = { chunks: chunkLine(script), voiceMood: parsed.lead.mood || deriveMood(parsed.plain) };
      }
      voice = startLine(said, { beat: pace.beat, charMs, quick });
    } else {
      stopLine();
    }
    const blips = s.curatorVoice === 'blips' || (s.curatorVoice === 'spoken' && !voice);
    lineStarted(brain, { ...active, id: activeKey, lineId: active.isPrompt ? null : active.id }, {
      marks: worldRef.current?.marks, play: playSfx, reduced, quick,
      pace, timeline: voice?.plan ?? null, voiceNow: voice?.now ?? null, blips,
    });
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
    // Travel only ticks at the galactic scale; below it, the ship's speed says it.
    const movingNow = !!(hudData?.travel?.moving || (hudData?.velocity ?? 0) > 60);
    if (!paused && !hudData?.minigame) {
      if (movingNow) {
        if (tr.stillMs > SLEEPY_MS) wakeUp(brain, { reduced });
        tr.stillMs = 0;
        // Back after a long while: still for five minutes, or the tab away.
        if (tr.away) { tr.away = false; curatorReact('welcomeBack'); }
      } else {
        tr.stillMs += dtMs;
        if (tr.stillMs >= AWAY_MS) tr.away = true;
      }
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
    // The advisor: now and then, where the thing you need is.
    if (!paused && !hudData?.minigame && now - tr.advisedAt >= ADVISE_EVERY_MS) {
      tr.advisedAt = now;
      const chatter = getSettings().curatorChatter === 'talkative';
      const said = advise(world, advisorRef.current, now, { chatter });
      if (said) narrate(said.script, undefined, { urgency: said.urgency, topic: said.topic ?? null });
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

  // N skips the line: the first press finishes it, a second ends it. Not while
  // typing somewhere, with a question open, or behind a menu.
  useEffect(() => {
    if (paused || prompt) return undefined;
    const onKey = (ev) => {
      if (ev.key !== 'n' && ev.key !== 'N') return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const el = ev.target;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (skipLine()) ev.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, prompt]);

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
              {/* A click on a line skips it, as N does (questions wait for an answer). */}
              <p
                className={`font-serif italic font-light text-[21px] leading-snug text-star${active && !shownItem.isPrompt ? ' pointer-events-auto cursor-pointer' : ''}`}
                onClick={active && !shownItem.isPrompt ? () => skipLine() : undefined}
                title={active && !shownItem.isPrompt ? 'Skip (N)' : undefined}
              >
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
