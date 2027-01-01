// src/components/game/narrator.js
//
// The Curator: an omniscient narrator in the Solar 2 tradition - dry,
// ancient, faintly amused by you. Module singleton (same pattern as
// settings/loadout stores) so both Phaser systems and React can speak
// through it; NarratorOverlay renders whatever is currently being said.
// One line at a time, queued, auto-paced by line length.

import { pickUnaskedPrompt } from "./content/curatorPrompts.js";
import { resolveMood } from "./curator/moods.js";
import { parseLine } from "./curator/script.js";
import { ASK } from "./curator/lines.js";
import { whatNow, howPeople, whatsThat, reaction } from "./curator/mind.js";
import { paceOf, estimateSpeechMs, readHoldMs } from "./curator/pace.js";
import { chunkLine } from "./curator/chunks.js";
import { getSettings } from "./settings.js";

let listeners = new Set();
let historyListeners = new Set();
let promptListeners = new Set();
let queue = [];
let current = null;
let currentPrompt = null; // an active two-choice question, if any
let promptTimer = null;
const said = new Set();
const history = []; // everything the Curator has said this session (for the log)
let seq = 0;

const emit = () => listeners.forEach((fn) => fn(current));
const emitHistory = () => historyListeners.forEach((fn) => fn(history));
const emitPrompt = () => promptListeners.forEach((fn) => fn(currentPrompt));

// ------------------------------------------------------------------- pause
// While the game is paused (a menu or panel is open) the Curator holds its
// tongue: the line on screen keeps its remaining time, new lines wait in the
// queue, and a question can't time out behind a menu. Every narrator timer is
// one of these, so pausing freezes them all.
let paused = false;
const pauseListeners = new Set();
const liveTimers = new Set();
// The narrator's own clock: wall time minus every paused stretch, so a line
// waiting behind a menu doesn't grow stale while nobody could hear it.
let pausedAt = 0;
let pausedTotal = 0;
const activeNow = () => Date.now() - pausedTotal - (paused ? Date.now() - pausedAt : 0);

function arm(t) {
  t.startedAt = Date.now();
  t.id = setTimeout(() => { liveTimers.delete(t); t.fn(); }, t.remaining);
}

function pausableTimeout(fn, ms) {
  const t = { fn, remaining: ms, startedAt: 0, id: null };
  liveTimers.add(t);
  if (!paused) arm(t);
  return t;
}

function clearPausable(t) {
  if (!t) return;
  clearTimeout(t.id);
  liveTimers.delete(t);
}

/** Freeze or release the Curator (driven by the game's own pause). */
export function setNarratorPaused(next) {
  next = !!next;
  if (next === paused) return;
  if (next) pausedAt = Date.now();
  else pausedTotal += Math.max(0, Date.now() - pausedAt);
  paused = next;
  for (const t of liveTimers) {
    if (paused) {
      clearTimeout(t.id);
      t.id = null;
      // A clock set backwards must not extend the wait.
      const elapsed = Math.max(0, Date.now() - t.startedAt);
      t.remaining = Math.max(0, t.remaining - elapsed);
    } else {
      arm(t);
    }
  }
  pauseListeners.forEach((fn) => fn(paused));
  if (!paused) pump();
}

/** Subscribe to the pause state (fires immediately with the current one). */
export function onNarratorPause(fn) {
  pauseListeners.add(fn);
  fn(paused);
  return () => pauseListeners.delete(fn);
}

// ----------------------------------------------------------------- rapport
// How the Curator regards YOU. Persisted GLOBALLY (not per-universe): the
// Curator is an eternal entity that remembers you across every universe it has
// watched you tend. Choices in its two-choice prompts nudge this, and it
// quietly biases the tone of ambient lines (biasMood).
const CUR_KEY = "eterna:curator";
let rapport = 0;
const askedPrompts = new Set();
// What you answered (prompt id -> option index): the Eye brings it back later.
let answers = {};
// Things that happen once ever (e.g. "poked7": it laughed at being poked).
const flags = new Set();
const isAnswerMap = (a) => a && typeof a === "object" && !Array.isArray(a);
(function loadRapport() {
  try {
    const s = JSON.parse(localStorage.getItem(CUR_KEY) || "null");
    if (s) {
      rapport = s.rapport || 0;
      (s.asked || []).forEach((id) => askedPrompts.add(id));
      if (isAnswerMap(s.answers)) answers = { ...s.answers };
      (Array.isArray(s.flags) ? s.flags : []).forEach((f) => flags.add(f));
    }
  } catch { /* first run / private mode */ }
})();
function saveRapport() {
  try {
    localStorage.setItem(CUR_KEY, JSON.stringify({ rapport, asked: [...askedPrompts], answers, flags: [...flags] }));
  } catch { /* ignore */ }
}
export const getRapport = () => rapport;
export const hasAskedPrompt = (id) => askedPrompts.has(id);
/** The option index you chose for a prompt, or undefined if never answered. */
export const getCuratorAnswer = (id) => answers[id];
export const hasCuratorFlag = (name) => flags.has(name);
export function setCuratorFlag(name) {
  if (flags.has(name)) return;
  flags.add(name);
  saveRapport();
}

// The Curator remembers you across every universe it has watched - which was
// only true until you cleared your cookies. Part of the account-wide Self now
// (see selfSync.js); these two are how it joins that payload.
export const exportRapport = () => ({ rapport, asked: [...askedPrompts], answers: { ...answers }, flags: [...flags] });

export function importRapport(state) {
  if (!state) return;
  // The server merged generously (max rapport, unioned prompts), so adopting
  // can only ever add to what this device knew.
  if (Number.isFinite(state.rapport)) rapport = state.rapport;
  (state.asked || []).forEach((id) => askedPrompts.add(id));
  // An answer given on this device stands; others are adopted. Older blobs
  // have neither field.
  if (isAnswerMap(state.answers)) {
    for (const [id, i] of Object.entries(state.answers)) {
      if (answers[id] === undefined && Number.isInteger(i)) answers[id] = i;
    }
  }
  (Array.isArray(state.flags) ? state.flags : []).forEach((f) => flags.add(f));
  saveRapport();
}

// Warm rapport occasionally softens a neutral line to warm/amused; cold rapport
// sharpens it to annoyed. Only ever nudges the baseline "dry" tone, and only
// when a call site didn't set an explicit mood.
function biasMood(mood) {
  if (mood !== "dry") return mood;
  if (rapport > 0.3 && Math.random() < 0.35) return Math.random() < 0.5 ? "fond" : "amused";
  if (rapport < -0.3 && Math.random() < 0.35) return "annoyed";
  return "dry";
}

// The Curator's tone, inferred from the words when a call site doesn't set it.
// Mood drives the Eye's colour + motion, the text tint, and the voice-blip
// pitch - so a warning reads and SOUNDS different from an idle musing without
// having to retag hundreds of existing lines.
// Order matters: earlier patterns win. See curator/moods.js for the twenty
// feelings; only some are reachable from words alone.
const MOOD_PATTERNS = [
  ["warning", /collapse|imminent|critical|dying|distress|incoming|supernova|detonat|unstable|\btear|fray|hostile|missile|shooting|weaponized|erupts|\bwar\b|danger|too fast|careful/i],
  ["grief", /\bgone\b|\bdead\b|exploded|extinct|destroyed|ends here|lost to|\bfell\b|tragedy|too late|\bmourn|eulogy|no un-seeing|\bomen\b|silence|dark age/i],
  ["wistful", /going out|evening|the end of|used to|remember when|once was/i],
  ["awe", /heavens|transcend|ascend|legacy|legend|worship|billion|magnificent|miracle|exceptional|reached the stars|first fire|the light|colossal|monument|forged inside/i],
  ["annoyed", /poisoned|weaponized|\bbold\b|historic|angrily|declined|must you|sweet that you|it bites|remarkable\.|nine seconds|patience/i],
  ["proud", /noted|recorded|etched|impressed|well done|\bprogress\b|worthy|ledger|achievement|congratulations|almost impressed/i],
  ["fond", /came down|worship the memory|held.*open|mercy|shepherd|your people|will never.*forget|faith/i],
  ["curious", /\?|wonder|curious|interesting|somewhere|debating|scheming|question|\bwhy\b/i],
  ["amused", /\bha\b|charming|adorable|frankly|honestly|I'll admit|top twenty|I once|I named|don't quote me|awkward|delegation|jazz/i],
];
export function deriveMood(text) {
  for (const [mood, re] of MOOD_PATTERNS) if (re.test(text)) return mood;
  return "dry"; // the Curator's baseline: dry, ancient, faintly amused
}

// ------------------------------------------------------------ in time
// Every line knows how urgent it is and how long it stays worth saying
// (spec 2027-01-01-curator-voice-design.md §1). A line on screen lives in two
// phases: "speaking" (until the Eye says it finished, or the estimate runs
// out when nothing drives the speech) and "reading" (the read hold).
const RANK = { alert: 0, guidance: 1, event: 2, chatter: 3 };
const TTL_MS = { alert: 8000, guidance: 45000, event: 12000, chatter: 6000 };
const MAX_WAITING = 4;
const CUT_FALLBACK_MS = 1500; // a cut with nobody reporting beats
const BREATH_MS = 700;

let currentTimer = null; // the line on screen's phase timer
let breathTimer = null;  // the pause before the next line
let lastLineAt = -Infinity; // when the last line went on screen (Date.now)
let phase = null;        // "speaking" | "reading" while a line is on screen
let holdShortened = false;
let speechDriven = false; // the overlay reports when speech ends (lineSpoken/lineBeat)
const queuedListeners = new Set();
const skipListeners = new Set();

const currentPace = () => paceOf(getSettings().curatorTextSpeed);
const remainingOf = (t) => (!t ? 0 : paused || t.id === null ? t.remaining : Math.max(0, t.remaining - (Date.now() - t.startedAt)));
const safeTrue = (fn) => { try { return !!fn(); } catch { return false; } };

function show(line) {
  current = line;
  phase = "speaking";
  if (line.onceKey) said.add(line.onceKey);
  lastLineAt = Date.now();
  history.push(line);
  if (history.length > 80) history.shift();
  emit();
  emitHistory();
  armSpeech();
}

function armSpeech() {
  clearPausable(currentTimer);
  const line = current;
  const ms = speechDriven ? Math.max(2 * line.speechMs, 20000) : line.speechMs;
  currentTimer = pausableTimeout(() => spokenNow(line.id), ms);
}

function spokenNow(id) {
  if (!current || current.id !== id || phase !== "speaking") return;
  current.spoken = true;
  phase = "reading";
  holdShortened = false;
  clearPausable(currentTimer);
  if (current.cut) { endCurrent({ breath: false }); return; }
  const ms = readHoldMs(current.text.length, currentPace(), { waiting: queue.length > 0, skipped: current.skipped });
  currentTimer = pausableTimeout(() => endCurrent(), ms);
}

function endCurrent({ breath = true } = {}) {
  clearPausable(currentTimer); currentTimer = null;
  clearPausable(breathTimer); breathTimer = null;
  current = null;
  phase = null;
  emit();
  if (breath) breathTimer = pausableTimeout(() => { breathTimer = null; pump(); }, BREATH_MS);
  else pump();
}

// The line on screen gives way at its next beat (a cut line gets no hold).
function cutCurrent() {
  if (!current || current.cut) return;
  current.cut = true;
  if (phase === "reading") { endCurrent({ breath: false }); return; }
  if (!speechDriven) {
    const left = remainingOf(currentTimer);
    const line = current;
    clearPausable(currentTimer);
    currentTimer = pausableTimeout(() => spokenNow(line.id), Math.min(left, CUT_FALLBACK_MS));
  }
}

// Something waits while the line on screen is being read: read faster, once.
function shortenHold() {
  if (phase !== "reading" || holdShortened || !currentTimer) return;
  holdShortened = true;
  const left = remainingOf(currentTimer);
  clearPausable(currentTimer);
  currentTimer = pausableTimeout(() => endCurrent(), Math.min(left, Math.max(1200, left / 2)));
}

// An alert outranks everything but the player: a musing stops now, anything
// else at its next beat, and an open question closes (the Curator's own is
// asked again some other time).
function alertArrived() {
  if (currentPrompt) {
    if (currentPrompt.isAsk) {
      clearPausable(promptTimer); promptTimer = null;
      currentPrompt = null;
      emitPrompt();
    } else {
      clearPausable(promptTimer); promptTimer = null;
      askedPrompts.delete(currentPrompt.id);
      saveRapport();
      currentPrompt = null;
      emitPrompt();
    }
  }
  if (!current || current.urgency === "alert") return;
  if (current.urgency === "chatter") interrupt({ keepQueue: true });
  else cutCurrent();
}

function pump() {
  // A live prompt owns the channel - don't talk over a question you asked.
  if (paused || current || currentPrompt) return;
  while (queue.length) {
    const next = queue.shift();
    if (activeNow() - next.queuedAt > next.ttlMs) continue;          // its moment passed
    if (next.stillTrue && !safeTrue(next.stillTrue)) continue;      // no longer true
    if (next.onceKey && said.has(next.onceKey)) continue;
    show(next);
    return;
  }
}

function enqueue(line) {
  if (chatter === "essential" && !line.asked && (line.urgency === "event" || line.urgency === "chatter")) return false;
  if (line.topic) {
    queue = queue.filter((q) => q.topic !== line.topic);
    if (current?.topic === line.topic && current.urgency !== "alert") cutCurrent();
  }
  let at = queue.findIndex((q) => RANK[q.urgency] > RANK[line.urgency]);
  if (at < 0) at = queue.length;
  queue.splice(at, 0, line);
  while (queue.length > MAX_WAITING) {
    let worst = 0;
    queue.forEach((q, i) => { if (RANK[q.urgency] > RANK[queue[worst].urgency]) worst = i; });
    queue.splice(worst, 1);
  }
  queuedListeners.forEach((fn) => fn(line));
  if (line.urgency === "alert") alertArrived();
  shortenHold();
  pump();
  return true;
}

/**
 * Say a line. The text may carry stage directions ({mood}, {p}, {act:...},
 * {point:...}, see curator/script.js), or be an entry { script, more } whose
 * `more` is kept for the log. Listeners get the plain `text` and the raw
 * `script`. opts: { muse, urgency, ttlMs, topic, stillTrue, asked }.
 */
export function narrate(text, mood, opts = {}) {
  return enqueue(makeLine(text, mood, opts));
}

function makeLine(entry, mood, { muse = false, urgency, ttlMs, topic = null, stillTrue = null, asked = false, onceKey = null, guidance = false } = {}) {
  const script = entry && typeof entry === "object" ? String(entry.script ?? "") : String(entry ?? "");
  const parsed = parseLine(script);
  // Explicit mood wins, then the line's own first mood; otherwise infer, and
  // let rapport tint the baseline.
  const m = mood ? resolveMood(mood) : parsed.lead.mood || biasMood(deriveMood(parsed.plain));
  const u = RANK[urgency] !== undefined ? urgency
    : muse ? "chatter" : guidance ? "guidance" : m === "warning" ? "alert" : "event";
  const pace = currentPace();
  const speechMs = estimateSpeechMs(script, pace, { mood: m });
  return {
    id: ++seq, text: parsed.plain, script, mood: m, at: Date.now(),
    // The voice is baked at the line's own mood (curator/voiceCatalog.js), so
    // a call site's mood or the rapport tint changes the face, not the file.
    voiceMood: parsed.lead.mood || deriveMood(parsed.plain),
    more: entry && typeof entry === "object" ? entry.more ?? null : null,
    // `muse` marks idle chatter: a teaching moment may cut it short.
    muse: muse || u === "chatter",
    urgency: u, ttlMs: ttlMs ?? TTL_MS[u], topic, stillTrue, asked, onceKey,
    chunks: chunkLine(script),
    speechMs,
    // The whole expected life, for whatever wants a duration (the Eye's beams).
    holdMs: speechMs + readHoldMs(parsed.plain.length, pace),
    spoken: false, cut: false, skipped: false,
    queuedAt: activeNow(),
  };
}

/** The overlay drives the speech: it reports when a line finishes and its beats. */
export function setNarratorSpeechDriven(on) {
  on = !!on;
  if (on === speechDriven) return;
  speechDriven = on;
  if (current && phase === "speaking") armSpeech();
}

/** The Eye finished saying line `id` (typing or voice): the read hold begins. */
export function lineSpoken(id) {
  spokenNow(id);
}

/** Line `id` reached the end of one of its chunks: a cut line gives way here. */
export function lineBeat(id) {
  if (current && current.id === id && current.cut && phase === "speaking") endCurrent({ breath: false });
}

/**
 * The player's skip (a click on the line, or N): the first finishes the line
 * (all of it shows, the voice stops, a short hold), the second ends it.
 */
export function skipLine() {
  if (!current) return null;
  if (!current.spoken) {
    current.skipped = true;
    const id = current.id;
    if (speechDriven && skipListeners.size) skipListeners.forEach((fn) => fn(id));
    else spokenNow(id);
    return "finished";
  }
  endCurrent();
  return "ended";
}

export function onSkip(fn) {
  skipListeners.add(fn);
  return () => skipListeners.delete(fn);
}

/** Every line as it is queued (the voice fetches its audio early). */
export function onNarrationQueued(fn) {
  queuedListeners.add(fn);
  return () => queuedListeners.delete(fn);
}

/**
 * Is the Curator saying (or about to say, or asking) something that matters?
 * Musings don't count: a teaching moment talks over those.
 */
export function curatorChannelHeld() {
  return !!currentPrompt || (!!current && !current.muse) || queue.some((q) => !q.muse);
}

/**
 * A teaching moment's line. It waits for the Curator's own questions and the
 * ask menu (returns false, says nothing), cuts a musing short, and ignores
 * Talkative/Quiet: each moment happens once and is teaching, not chatter.
 * `now` (the player asked, by clicking a dark line) cuts any line short.
 */
export function narrateTeaching(text, { now = false } = {}) {
  if (currentPrompt) return false;
  queue = queue.filter((q) => !q.muse);
  if (current && (now || current.muse)) interrupt({ keepQueue: true });
  const line = makeLine(text, undefined, { guidance: true });
  // First in line after any alert.
  let at = queue.findIndex((q) => q.urgency !== "alert");
  if (at < 0) at = queue.length;
  queue.splice(at, 0, line);
  queuedListeners.forEach((fn) => fn(line));
  pump();
  return true;
}

/** Drop whatever is on screen or waiting (and any open question, silently). */
function interrupt({ keepQueue = false } = {}) {
  if (!keepQueue) queue = [];
  clearPausable(currentTimer); currentTimer = null;
  clearPausable(breathTimer); breathTimer = null;
  phase = null;
  if (current) { current = null; emit(); }
}

/** Say this now: whatever was being said, or asked, gives way. */
export function narrateNow(text, mood, opts) {
  if (currentPrompt) {
    clearPausable(promptTimer); promptTimer = null;
    currentPrompt = null;
    emitPrompt();
  }
  interrupt();
  narrate(text, mood, { ...opts, asked: true });
}

/**
 * Say a line only once per session (first-time guidance, greetings). The key
 * counts as said only when the line is actually shown: one dropped for being
 * stale can come back on its next trigger. Returns true if it was queued, so a
 * caller can pair other first-time guidance (a control hint) with the line.
 */
export function narrateOnce(key, text, mood, opts = {}) {
  if (said.has(key) || current?.onceKey === key || queue.some((q) => q.onceKey === key)) return false;
  return enqueue(makeLine(text, mood, { guidance: true, ...opts, onceKey: key }));
}

export function onNarration(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Subscribe to the transmissions log (fires immediately with the backlog). */
export function onCuratorHistory(fn) {
  historyListeners.add(fn);
  fn(history);
  return () => historyListeners.delete(fn);
}
export function getCuratorHistory() {
  return history;
}

// ------------------------------------------------------------ interaction
// The Curator asks you a two-choice question. Only fires when the channel is
// idle (never interrupts a line or another prompt). Auto-declines after a
// while so an ignored question doesn't sit forever.
export function onPrompt(fn) {
  promptListeners.add(fn);
  fn(currentPrompt);
  return () => promptListeners.delete(fn);
}

export function askCurator(prompt) {
  if (paused || current || currentPrompt || !prompt) return false;
  currentPrompt = prompt;
  askedPrompts.add(prompt.id);
  saveRapport();
  emitPrompt();
  clearPausable(promptTimer);
  promptTimer = pausableTimeout(() => {
    if (currentPrompt && currentPrompt.id === prompt.id) declineCurator();
  }, 17000);
  return true;
}

/** Answer the active prompt by option index - applies rapport + a reply. */
export function answerCurator(index) {
  if (!currentPrompt) return;
  if (currentPrompt.isAsk) { answerAskMenu(index); return; }
  const prompt = currentPrompt;
  const opt = prompt.options[index];
  clearPausable(promptTimer);
  currentPrompt = null;
  emitPrompt();
  if (!opt) { pump(); return; }
  rapport = Math.max(-1, Math.min(1, rapport + (opt.rapport || 0)));
  answers[prompt.id] = index; // the Eye brings it back later
  saveRapport();
  if (opt.reply) narrate(opt.reply, opt.mood, { asked: true });
  else pump();
}

/** Let the question pass unanswered (timeout, or player dismiss). */
export function declineCurator() {
  if (!currentPrompt) return;
  if (currentPrompt.isAsk) { closeAskMenu(); return; }
  clearPausable(promptTimer);
  currentPrompt = null;
  emitPrompt();
  narrate(CURATOR.lines.declined);
}

// ------------------------------------------------------------- the ask menu
// You can ask the Eye things (click it, or T). It is a prompt like the others
// (onPrompt, number keys, pause-safe), except it's yours: it pushes the line on
// screen aside, never marks anything asked, and closes quietly when ignored.
let askWorld = null;      // () => World, from whoever opened the menu
let worldGetter = null;   // () => World, set by the overlay (reactions use it)
let logOpener = null;     // () => void, opens the Curator log
const NO_WORLD = { people: { state: "none" }, marks: {}, answers: {} };

export const setCuratorWorldGetter = (fn) => { worldGetter = fn || null; };
export const setCuratorLogOpener = (fn) => { logOpener = fn || null; };

/** Open the ask menu (or close it, if it's open). False if it can't open now. */
export function openAskMenu(getWorld) {
  if (paused) return false;
  if (currentPrompt && !currentPrompt.isAsk) return false; // its own question waits
  if (currentPrompt?.isAsk) { closeAskMenu(); return true; }
  askWorld = getWorld || worldGetter;
  interrupt({ keepQueue: true });
  currentPrompt = { id: "ask", isAsk: true, text: ASK.text, mood: "curious", options: ASK.options.map((o) => ({ ...o })) };
  emitPrompt();
  clearPausable(promptTimer);
  promptTimer = pausableTimeout(closeAskMenu, 25000);
  return true;
}

export function closeAskMenu() {
  if (!currentPrompt?.isAsk) return;
  clearPausable(promptTimer); promptTimer = null;
  currentPrompt = null;
  emitPrompt();
  pump();
}

function answerAskMenu(index) {
  const world = (askWorld || worldGetter)?.() || NO_WORLD;
  clearPausable(promptTimer); promptTimer = null;
  currentPrompt = null;
  emitPrompt();
  if (index === 0) narrateNow(whatNow(world).text);
  else if (index === 1) narrateNow(howPeople(world).text);
  else if (index === 2) narrateNow(whatsThat(world).text);
  else if (index === 3) muse({ now: true });
  else { if (index === 4) logOpener?.(); pump(); }
}

// --------------------------------------------------------------- reactions
// The Eye reacts to things that happen: mostly with its face, sometimes with
// a line. At most one reaction per kind every 4 s, so a battle doesn't spin
// it; none while paused (a flinch is of the moment). A reaction's line never
// lands on top of a line that has only just started, unless it matters
// (`force`: your people chosen, ascended, lost; the universe's dusk).
const reactionListeners = new Set();
const reactedAt = {};
const REACT_GAP_MS = 4000;
const FRESH_LINE_MS = 3000;

export function onCuratorReaction(fn) {
  reactionListeners.add(fn);
  return () => reactionListeners.delete(fn);
}

export function curatorReact(kind, data) {
  if (paused) return false;
  const now = Date.now();
  if (reactedAt[kind] !== undefined && now - reactedAt[kind] < REACT_GAP_MS) return false;
  reactedAt[kind] = now;
  const event = { kind, data, at: now };
  reactionListeners.forEach((fn) => fn(event));
  const r = reaction(kind, data, worldGetter?.() || NO_WORLD);
  if (r?.line && Math.random() < r.lineChance && (r.force || now - lastLineAt >= FRESH_LINE_MS)) {
    // Reactions are chatter; the ones that matter (force) are events.
    narrate(r.line, undefined, { urgency: r.force ? "event" : "chatter" });
  }
  return true;
}

// ------------------------------------------------------- talkative / quiet
let chatter = "talkative";
/** "quiet" stops the musings and the Curator's own questions; nothing else. */
export function setCuratorChatter(next) {
  chatter = next === "quiet" || next === "essential" ? next : "talkative";
}

// ------------------------------------------------------ its own questions
// While it still has questions you haven't answered, it asks one every four
// to six minutes of play - never while the scene says it's busy (combat, a
// situation, a surge). Every wait is pausable.
let cadenceTimer = null;
let cadenceBusy = () => false;
const cadenceGap = () => 240000 + Math.random() * 120000;
const CADENCE_RETRY_MS = 30000;

function armCadence(ms) {
  clearPausable(cadenceTimer);
  cadenceTimer = pausableTimeout(cadenceTick, ms);
}

function cadenceTick() {
  cadenceTimer = null;
  // Quiet waits rather than stopping, so switching back resumes the questions.
  if (chatter !== "talkative") { armCadence(cadenceGap()); return; }
  const next = pickUnaskedPrompt(hasAskedPrompt);
  if (!next) return; // nothing left to ask
  if (cadenceBusy()) { armCadence(CADENCE_RETRY_MS); return; }
  armCadence(askCurator(next) ? cadenceGap() : CADENCE_RETRY_MS);
}

export function startPromptCadence(isBusy) {
  cadenceBusy = isBusy || (() => false);
  armCadence(cadenceGap());
}

export function stopPromptCadence() {
  clearPausable(cadenceTimer);
  cadenceTimer = null;
}

export const pick = (lines) =>
  Array.isArray(lines) ? lines[Math.floor(Math.random() * lines.length)] : lines;

// ------------------------------------------------------------ idle musings
// The Solar 2 signature: sometimes the entity simply talks. Shuffle-bag so
// nothing repeats until the whole pool has been heard.

export const MUSINGS = [
  "{awe}Every atom in your hull was forged inside a dying star.{p}{dry} Try to bring them back in one piece.",
  "I've watched fourteen universes end.{p}{curious} This one is...{p} promising.{p}{amused} Don't quote me.",
  "Dark matter outweighs everything you can see five to one. Your people named it 'dark matter' and moved on. Remarkable.",
  "Somewhere out there, a civilization just invented jazz.{p}{delighted} It happens in every universe.{p}{curious} Nobody knows why.",
  "You could scan something. Just a thought. [V]",
  "The universe is expanding. So is my patience. Only one of these is accelerating.",
  "Entropy always wins. But it's polite to make it work for the victory.",
  "That nebula you passed will be stars someday. Everything out here is just waiting to become something else.",
  "I once curated a universe made entirely of soup. Don't ask. The Great Filter got them anyway.",
  "At your current speed, crossing this universe would take longer than it has existed. Boost won't help. It's sweet that you try.",
  "The photons hitting your sensors are older than most civilizations. Show a little respect.",
  "If a supernova detonates and nobody scans it, does it grant research points? No. No, it does not.",
  "Black holes don't suck. Things fall. Everything falls. You fall prettier than most, I'll admit.",
  "Your species' first question was 'are we alone?' You weren't. You aren't. You won't be.",
  "I don't sleep.{p} I tried once.{p}{grief} There was an incident with a false vacuum.{p}{annoyed} We don't discuss it.",
  "Time dilation means somewhere, this conversation is already over. Lucky them.",
  "The anomalies aren't personal. The universe breaks things; you fix things. It's a healthy arrangement.",
  "Gravity: the weakest force, yet it always collects in the end. There's a lesson there. I won't be explaining it.",
  "A civilization below is currently debating whether you exist. The evidence is literally in orbit.",
  "You've been quiet. I respect that. I also fill silences. It's my one flaw.",
  "Kardashev Type III is a civilization using an entire galaxy's energy. Type IV is when they stop returning my calls.",
  "Somewhere a proton just decayed. Or didn't. Physics is still deciding. I find that charming.",
  "Salvage drifts. Hulls mend. The universe wastes nothing except, occasionally, my time.",
  "I named a comet after you.{p}{amused} It missed everything and left.{p}{dry} The resemblance ends there, I hope.",
];

// Mechanic teachings in the same voice - the Curator as reluctant tutor.
// Interleaved with musings so idle chatter also quietly teaches the game.
export const TIPS = [
  "When two civilizations go to war, visit either one [G]. Arm a side, or make them stop. Both choices are remembered. Differently.",
  "Those amber shards drifting about are salvage. Fly through them; your hull mends. The universe litters, you profit.",
  "Hulls matter. The Bastion shrugs off anomaly exposure; the Tachyon is made of speed and regret. Choose in the Hangar.",
  "Your ship has one special ability on [SPACE]. Each hull's is different. The cooldown is not a suggestion.",
  "Treat a young civilization kindly and they may start worshipping you. Worshippers pay tribute. Gods have income streams.",
  "Objectives escalate: finish one and its successor asks more and pays more. The board never empties. I see to that.",
  "Dormant anomalies are field turbulence - small, honest work. The awake ones, ringed in red, are draining the universe as we speak. Hunt accordingly.",
  "That gamma readout by your velocity? Lorentz factor. Past 1.3, your engines fight your own mass. Einstein wins every argument.",
  "The universe keeps simulating while you're gone. Leave. Come back. Read what happened. Some call that neglect; I call it delegation.",
  "Uplifting an aggressive species can backfire in proportion to the aggression meter. It says so right on the panel. Read panels.",
  "Anomalies pull. Gravitational ones drag you in; dark energy pushes you out. Your thrusters outmuscle both, barely.",
  "New ships unlock through achievements. The locked ones in the Hangar tell you exactly what they want from you. Ambition, itemized.",
];

let museBag = [];
let tipBag = [];
/**
 * The Curator fills a silence. Unprompted (the scene's idle loop) it's quiet
 * when the player asked for quiet; its questions have their own cadence now
 * (startPromptCadence). Asked ("Tell me something", `now`), it always answers:
 * a musing, a tip, or now and then one of its questions.
 */
export function muse({ now = false } = {}) {
  if (!now && chatter !== "talkative") return;
  const say = (line) => (now ? narrateNow : narrate)(line, undefined, { muse: true });
  // Asked, and something is still dark: half the time, a dark line's riddle.
  if (now && darkLineHint && Math.random() < 0.5) {
    const hint = darkLineHint();
    if (hint) { narrateNow(hint); return; }
  }
  if (now && Math.random() < 0.3) {
    if (askCurator(pickUnaskedPrompt(hasAskedPrompt))) return;
  }
  // ~1 in 3 remaining idle lines is a teaching; the rest are atmosphere
  if (Math.random() < 0.35) {
    if (tipBag.length === 0) tipBag = [...TIPS].sort(() => Math.random() - 0.5);
    say(tipBag.pop());
    return;
  }
  if (museBag.length === 0) museBag = [...MUSINGS].sort(() => Math.random() - 0.5);
  say(museBag.pop());
}

let darkLineHint = null; // () => script | null, set by the spectrum while any line is dark
/** What "Tell me something" may answer with instead: a dark line's riddle. */
export const setDarkLineHint = (fn) => { darkLineHint = fn || null; };

// ---------------------------------------------------------------- the voice
// Multi-line pools; call sites use pick(). Once-keys still vary per session.

export const CURATOR = {
  // First Light: the scripted opening. A guaranteed, gentle anomaly spawns by
  // the player and the Curator walks them through resolving it - which cannot
  // be failed. This is the authored minute-one moment, so a new warden never
  // stares into empty void wondering what to do.
  firstLight: {
    intro: "There you are — and the universe with you. Young, hot, and already tearing at the seams. See that fracture, just off your prow? Fly to it and press [F] to mend it. Go on. I'll watch. Watching is rather my whole thing.",
    forgive: [
      "Not quite — but the young cosmos forgives a first attempt. Consider it mended. We'll call that skill and never speak of it again.",
      "Messy. Effective, though. The fracture is closed, which is what history will record. History is me.",
    ],
    resolve: [
      "There. Your first repair, in a universe that will beg for ten billion more. The rest is yours now — go find what's out there. Scan a galaxy with [V] when one catches your eye.",
      "Mended. Feel that? That was the universe deciding you're worth keeping around. Don't let it down. Off you go.",
    ],
  },
  genesis: {
    open: "So. A new warden, a fresh universe, and me to watch you fumble through both. I've left you a short list of first acts - top left. Complete them and I'll stop hovering. Mostly.",
    complete: "Mend, scan, listen, hunt, speak, choose. That is the whole of it - the rest is just scale. You know the loop now. Everything from here is depth. Try not to drown.",
  },
  greetings: {
    dark_ages: "In the beginning there was nothing. Then you showed up. I'm still deciding whether that's an improvement.",
    reionization: "First light. The fog is burning off, the first stars are screaming into existence, and you've arrived just in time to take the credit. Welcome.",
    galaxy_formation: "The galaxies are still condensing out of the dark - proto-things, unfinished, luminous. A young universe, and you its first witness. Try not to break it before it's grown.",
    stellar_peak: "Stars are burning at their fullest. Life is scheming on a billion worlds. And you're here to poke at all of it. Wonderful.",
    gradual_decline: "The great star-forming is behind us now. Still bright, still busy - but the gas is thinning. Enjoy the light while it's generous.",
    twilight_era: "The long evening has begun. Red suns, cooling worlds, the last great civilizations arguing over the embers. A beautiful time to arrive. A sad one to stay.",
    degenerate_era: "Welcome to the long twilight. The stars are dying, the dwarfs are cooling, and you're still here. So am I. Awkward.",
    fallback: "Ah. You're back. The universe continued without you, in case you were wondering. It does that.",
  },
  firstScan: [
    "You pointed an instrument at something and wrote down what you saw. Congratulations - that's science. Keep doing it. [V]",
    "Your first catalog entry. Billions of objects to go. I'd pace yourself, but the universe won't.",
  ],
  // THE main goal, stated plainly once - the north star every session works
  // toward (The Ascension). Reinforced always by the Purpose panel.
  purpose: [
    "Here is the only goal that matters, warden. This universe will die - they all do. The single question worth answering is what you raise before it does. Find a people. Take them from first fire to the stars. Everything else is how you pass the time until then.",
    "You'll want a purpose out here, so I'll give you the true one: choose a people, and shepherd them all the way to transcendence before the dark takes this universe. Do that, and you'll have made the one thing that outlasts an ending.",
  ],
  needPeople: [
    "You've no chosen people yet. Find a civilization, meet them [G], and champion one - that's where the real game begins. The rest is prologue.",
    "Still no people to your name. Somewhere below, a species is taking its first steps. Go choose them, or the universe ends with nothing to show for you.",
  ],
  survey: {
    rhythm: [
      "Five in a row. There it is - the surveyor's rhythm. Keep the chain and the instruments warm up; they scan faster when they're not bored.",
      "A streak. You've found the flow every good cartographer eventually does. Don't stop now - momentum is the only currency the void respects.",
    ],
    hot: [
      "Ten unbroken. You're not exploring anymore, you're DEVOURING. I've curated tidier surveys, but never a hungrier one.",
      "A ten-chain. The catalog can barely keep up with you. Neither, frankly, can I.",
    ],
    blazing: [
      "The streak is incandescent. Slow down and you'll lose it; keep going and I'll run out of superlatives. Pick your poison.",
      "Still going. At this point the universe is just handing itself to you. Take it. Take all of it.",
    ],
  },
  // Classify Before Scan: the one mechanic where knowing real astronomy pays.
  // The Curator's job here is to make it clear that being wrong is free.
  classify: {
    firstCorrect: [
      "You called it before the instruments did. Do you understand what that means, warden? You didn't measure that galaxy - you RECOGNISED it. That is the difference between an instrument and an astronomer.",
      "Correct, and correct before the scan confirmed it. Shape encodes history, and you just read some. The catalog pays better for knowing than for waiting.",
    ],
    firstWrong: [
      "Wrong, and it cost you nothing - I want that established early. A missed call pays exactly what a silent one does. The only thing you lose by guessing is your ignorance, eventually.",
      "Not that one. Keep calling them anyway: a wrong guess is the cheapest tuition in existence, and I'll tell you what to look for every single time.",
    ],
    // The density-morphology relation, offered once, where it's actionable.
    clusterPrior: [
      {
        script: "{curious}A word before you guess, warden: this is a cluster.{p} Crowds mean collisions, and collisions make ellipticals.{p}{dry} Out in the empty field, it's mostly spirals.",
        more: "A word before you guess in here, warden: this is a cluster. Ellipticals crowd together - they're what galaxies become after they collide, and crowds mean collisions. Out in the empty field it's mostly spirals, still calmly turning gas into stars. Where you are is evidence about what you're looking at.",
      },
    ],
  },
  // THE HUNT (Deep Sweep + Wonders). The Curator's job here is to make the
  // fuzziness feel like a game rather than a broken instrument: the wedge is
  // wide on purpose, and getting warmer is the fun.
  hunt: {
    firstDetect: [
      "Wait. Do you hear that? Not noise - structure. Something out there is louder than it has any right to be. Sweep for it, warden.",
      "There's a signal under the static. Faint, and far, and absolutely not random. I'd very much like to know what's making it.",
    ],
    firstSweep: [
      "The sweep gives you a direction, not a destination - that wedge is everywhere it could be. Fly into it and sweep again. It narrows as you close.",
      "Rough bearing only, I'm afraid; the instruments are honest about how little they know. Head that way and ask again. Warmer, colder - you'll feel it.",
    ],
    warmer: [
      "Warmer. Keep going.",
      "Stronger than last time. You're closing on it.",
    ],
    colder: [
      "Colder. We've drifted wide of it - turn back toward the wedge.",
      "Weaker. Whatever it is, it isn't this way. Sweep again and correct.",
    ],
    locked: [
      "LOCKED. It's right in front of you. Look.",
      "There. Close enough to see. Bring the scanner to bear - this one is worth the wait.",
    ],
    quiet: [
      "Nothing in range. The sky is quiet here - wonders keep to their own neighbourhoods. Move on and listen again.",
      "Silence. Some marvels prefer crowded clusters, some prefer the empty voids. Wherever they are, it isn't within earshot. Fly, then sweep.",
    ],
    // RUMOURS (world/rumours.js): leads beyond sweep range. `where` is the
    // live bearing ("NE, 24 sectors out, along a filament").
    rumour: {
      wonder: (sig, where) => `That one wasn't alone. Further out, past where the sweep can hear: "${sig}" ${where}. I've marked it on your map.`,
      anomaly: (sig, where) => `Sealing that tear cleared the static for a moment, and I caught something underneath it: "${sig}" ${where}. It's on your map.`,
      daily: (sig, where) => `A survey that thorough turns up things nobody asked for. A faint one: "${sig}" ${where}. Marked on your map.`,
      backfill: (sig, where) => `I've been listening while you flew. There's something out past sweep range: "${sig}" ${where}. It's on your map [M].`,
      // The Genesis Directive's hand-off: the induction ends, and the hunt
      // that will carry the rest of the game begins.
      genesis: (sig, where) => `One more thing before I stop telling you what to do. Out past sweep range there's another one: "${sig}" ${where}. I've marked where on your map [M]. From here on, the universe is yours to chase.`,
      forSet: (label) => `If I'm right about what it is, it would finish ${label}.`,
      arrived: [
        "This is where the rumour pointed. It's in here somewhere - sweep [E].",
        "We're inside the area I marked. Close enough for the sweep to hear it. Listen.",
      ],
      full: "Your log already holds three leads. Chase one down and I'll pass on the next.",
    },
    setComplete: (label) => `${label} - complete. Three marvels that belong together, found by the same hands. That's a collection, warden, not a coincidence.`,
    atlasComplete: "Every kind. All twelve, in one universe. I've never had a complete atlas before. I'm not sure anyone has.",
  },
  // THE DAILY SURVEY. Once-a-day greeting, a nod per task, and a proper beat
  // for finishing - the streak is the thing being protected, so name it.
  daily: {
    intro: [
      "New day, new survey. Three things I'd like catalogued before the clock turns over - they're on your left.",
      "Today's survey is in. Nothing heroic, warden - just three good reasons to go somewhere you haven't been.",
    ],
    introStreak: (n) => `Day ${n + 1} if you finish today's survey. I've been counting. Don't make me stop.`,
    task: [
      "One down. Survey noted.",
      "Logged. That's one off today's list.",
      "Good. The survey ledger approves - it rarely does.",
    ],
    complete: (n) => n > 1
      ? `Survey complete. That's ${n} days running. The universe notices consistency; so do I.`
      : "Survey complete. Come back tomorrow and we'll start a streak worth protecting.",
  },
  // SITUATIONS: the large beat, one every 15-20 minutes. These lines carry the
  // stakes and the clock, because a situation the player doesn't NOTICE is
  // just ambient noise with a countdown attached.
  situation: {
    cascade: [
      {
        script: "{warning}Warden, the fabric is going.{p} Not a tear: a cascade. Each one makes the next likelier.{p} Seal them fast, or this stops being something you can contain. Move.",
        more: "Warden — the fabric is going. Not a tear, a CASCADE: they're opening faster than they're closing and each one makes the next likelier. You have a few minutes before this stops being something you can contain and starts being something you survive. Move.",
      },
      "Cascade failure. I want to be clear about what that means: the tears are now causing each other. Seal them fast enough and it stops. Don't, and it won't.",
    ],
    distress: [
      "A world is dying while we speak, and you are the only thing in the sky that can reach it. There is a clock on this one, warden, and it is not a generous one. Locator [B].",
      "Distress call, and this time you have a deadline. Somebody's fleet is over an inhabited world and the bombers do not stop to negotiate. Go now or don't go at all.",
    ],
    windfall: [
      "Something out there is putting out a reading I can't account for, and it's decaying. Not dangerous, for once - just brief. Reach it before it stops being interesting.",
      "Anomalous signature, and a short window on it. Go and look. Curiosity is the cheapest thing you'll ever be paid for.",
    ],
    resolved: [
      "Handled. That was a real thing that was really happening, and you were really there for it. Sessions blur together, warden - that one won't.",
      "Contained, in time. I keep a private list of the moments that actually mattered. That one's on it.",
    ],
    missed: {
      cascade: [
        "The cascade burned itself out without you. The universe is thinner for it - not fatally, not yet, but thinner. Some of these you don't get to walk away from twice.",
      ],
      distress: [
        "The call stopped. I won't tell you what that means, because you already know, and because I'd rather you felt it than heard it from me.",
      ],
      windfall: [
        "The signature decayed. Nothing lost but a reading and whatever you'd have learned from it, which is - admittedly - the only thing out here that lasts.",
      ],
      generic: [
        "That one resolved itself without you. They mostly do. That's rather the problem with a universe this size.",
      ],
    },
  },
  firstResolve: [
    "One anomaly contained. The universe has taken notice. The universe also forgets very quickly.",
    "Containment successful. The fabric of spacetime thanks you, in its way, which is silence.",
  ],
  firstContact: [
    "They have seen you now. There is no un-seeing you.",
    "First contact. Every one of their languages just gained a new word. Most of them mean 'omen'.",
  ],
  firstMissile: [
    "They're shooting at you. I'd take that personally. Missiles turn poorly - you don't.",
    "Incoming ordnance. A gift, culturally speaking. Decline it. Turn hard.",
  ],
  hullCritical: [
    "Your hull is coming apart. I mention this only because you seem busy.",
    "Structural integrity is now a courtesy. Find salvage. The amber shards. Quickly.",
  ],
  deaths: [
    "You exploded. I've seen worse. I've seen better, too.",
    "The vessel is gone. You, apparently, are not. Curious arrangement.",
    "A brief lesson in event horizons, concluded. Shall we try again?",
    "That was the seventeenth most graceful destruction I've ever witnessed. Top twenty. Genuinely.",
    "Don't mourn. That ship was mostly empty space anyway. Now it's entirely empty space.",
    "Filed under 'learning experiences'. The file is getting thick.",
  ],
  backfire: [
    "You gave advanced technology to an aggressive species. Bold. Historic, even - they'll write about this. Angrily.",
    "The gift has been weaponized. In their defense, you did hand fire to something that bites.",
    "Uplift declined, hostility accepted. Diplomacy is a contact sport out here.",
  ],
  achievement: (title) => ([
    `"${title}". Noted, recorded, filed for eternity. I'm almost impressed.`,
    `"${title}". I've etched it into the ledger. The ledger is me. I felt that.`,
    `"${title}". Achievements are how mortals count coup against the void. It's working, slowly.`,
  ]),
  missionComplete: [
    "Objective complete. Collect your reward before entropy does. [O]",
    "Done. The universe pays its debts - slowly, and in research points. [O]",
  ],
  claims: [
    "Reward collected. I'll devise something harder next time.",
    "Objective closed. The board refills. It always refills. That's rather the point of me.",
  ],
  boostLocked: [
    "Boost reactor depleted. Physics recommends patience. I recommend it louder.",
    "You've drained the reactor. Coast a while. The universe is 13 billion years old; it can wait nine seconds.",
  ],
  firstSalvage: [
    "You caught a drifting shard and fed it to your hull. Frugal. The void approves of recycling.",
  ],
  surge: {
    start: [
      "The fabric is fraying - a whole cluster of it, right on top of you. An anomaly surge. Contain it or ride it out; either way it noticed you first.",
      "Rift storm. Several tears at once, and the universe is very much hoping you're the tidy sort. Get in there.",
      "There - the void just tore in a dozen places at once. This is the work, warden. All of it. At once. Have fun.",
    ],
    escalate: [
      "You're too slow. The tears are spreading - they always spread when ignored. Fewer choices now, and worse ones.",
      "It's growing. I did mention rifts breed. You have less time than you did, and I have less optimism.",
    ],
    contained: [
      "Contained. All of it, before it could root. THAT is what a warden is for - not the scanning, not the sightseeing. This.",
      "Surge sealed. The fabric holds because you made it. Enjoy the quiet; I'll arrange for it to end eventually.",
      "Every tear closed. I've watched wardens flee smaller storms. You stayed. Noted - and not in the usual ledger.",
    ],
    fizzled: [
      "The surge burned itself out while you were elsewhere. It'll leave scars, but it won't be your triumph. Pity.",
      "You let that one go. The universe healed the hard way, without you. It does that, when it must.",
    ],
  },
  fleet: {
    siege: [
      "A war has come to someone's doorstep, warden. Those are not their ships in orbit - they belong to the people trying to erase them. You could fly on. You could also not.",
      "Raiders in orbit over an inhabited world. Somewhere below, a species is watching the sky and hoping it means something. It might, if you make it.",
    ],
    provoked: [
      "You shot at them. They noticed. Civilizations are funny that way - they remember artillery far longer than diplomacy.",
      "First blood against a people who can build ships. I'd expect a reply. I'd also expect it to be rude.",
    ],
    siegeBroken: [
      "The last raider is scattered light. You just saved a world, warden - not with research points, not from orbit's edge, but by getting in the way. They will build religions on less.",
      "Siege broken. The war just turned, and it turned because you were there. That is a rarer thing than you know.",
    ],
    fleetDestroyed: [
      "Their fleet is gone. Every hull, every crew. Whatever they did to deserve that, they'll be telling the story differently.",
      "You burned a people's navy to nothing. The ledger records it. So, I imagine, will they.",
    ],
    reinforcements: [
      "More of them. Of course there are more of them - you cleared a wave, not a war. Whoever sent these has more where they came from.",
      "Second flight inbound. This is what a siege actually is, warden: not one fight you win, but a question of how long you can keep answering.",
      "Reinforcements. They're committed now. Somebody down there has decided this world is worth emptying their shipyards over.",
    ],
    // The FIRST siege a warden ever sees. This one teaches: what is happening,
    // why it matters, and the two buttons that turn it into something you can
    // do. Every siege after it gets the shorter `distress` lines.
    // Kept to one breath on purpose: the overlay types this out a character at
    // a time, so a lecture here is a lecture the player watches instead of the
    // thing it's warning them about.
    firstSiege: [
      {
        script: "{warning}Warden, stop.{p} A people who cross the stars have come to erase a younger world.{p} Locator [B], the one in red, then Intervene.{p}{dry} Kill the heavy ones first.",
        more: "Warden — stop. A people who cross between stars have decided a younger world shouldn't exist, and they've brought the ships to settle it. Locator [B], the one in red, Intervene. Kill the heavy ones first; the fast ones are only there to keep you busy.",
      },
    ],
    // The distress call. A siege the player never finds is content that never
    // happened, so this line's only job is to make them open the Locator.
    distress: [
      "Distress call, warden - a real one. Somebody's fleet is over an inhabited world that did not ask for the company. Open the Locator [B] if you intend to do something about it. I'd think quickly.",
      "A world is under attack. Not decaying, not unlucky - attacked, by people who decided it should stop existing. The Locator [B] will point you at it. Whether you go is the interesting part.",
      "Somewhere out there a species is watching ships it didn't build come over the horizon. You can reach them. That is not a sentence I get to say often, so I'm saying it clearly: [B], go.",
    ],
    bombardment: [
      "The heavy ones are in position. Those aren't warships, warden - they're a decision about a planet. Stop them or watch what they were built for.",
      "Bombers over the world. Every few seconds one of those lances is a city. The escorts want you to chase them. Don't.",
    ],
  },
  siege: {
    gate: [
      "That anomaly has grown teeth, warden - the tear is defending itself. Clear the rift-spawn first [X], then contain it.",
      "You can't mend a wound while it's biting. Deal with the spawn - hold [X] to fire - and THEN we'll talk containment.",
    ],
    firstKill: [
      "You shot a piece of the unraveling and it died. File that under 'things I did not know were possible'. Carry on.",
      "First blood against the void itself. The universe notices its defenders, warden. So do I.",
    ],
    cleared: [
      "Siege broken. The tear stands naked now - go and close it before it grows new teeth.",
      "The last of the spawn is stardust. The anomaly is undefended. Finish the work.",
    ],
  },
  slingshot: [
    "A textbook gravity assist. Newton would weep - with joy, I think. Hard to tell with Newton.",
    "You stole momentum from a star and it didn't even notice. That's the good kind of theft.",
    "Whipping around masses to go faster. Every probe humanity ever launched did the same. You're just prettier about it.",
    "That's how you cross a void, warden - let the universe's own gravity do the pushing. Elegant. Lazy. I approve of both.",
  ],
  firstUpgrade: [
    "New hardware bolted on. The ship is now marginally less likely to disintegrate. Progress.",
  ],
  exceptional: [
    "Now THAT is worth cataloging. I haven't seen one of those since the last universe.",
    "An exceptional find. Frame this one. Metaphorically. Your ship has no walls to speak of.",
  ],
  firstAbility: [
    "Ah, you found the button. Every hull hides one trick. This is yours.",
    "Your ship has exactly one party trick, and you just used it. Use it wisely. Or don't - I'm a curator, not a coach.",
  ],
  war: {
    explainer: "A war, then. You have three options: arm a side [G], broker peace [G], or watch. The dead won't know which you chose. The survivors will.",
    armed: [
      "Weapons delivered. Somewhere, a factory cheers and a border town goes quiet. This is on both of us now.",
      "You've picked a side. History will call it foresight if they win. If they lose, history will call it something else.",
    ],
    brokered: [
      "Peace, purchased. The fleets turn home and both species owe you a debt they'll romanticize for centuries.",
      "You stopped a war with paperwork and research points. More than most gods manage, frankly.",
    ],
  },
  // Arriving in a NEW universe with species you raised in previous ones still
  // out there. The one line in the game that reaches across runs - it exists
  // so a finished universe leaves something you meet again, rather than a save
  // file you stop opening.
  pantheonEcho: (entries) => {
    const names = entries
      .map((e) => e.designation || e.civId)
      .filter(Boolean);
    const shown = names.slice(0, 3);
    const rest = names.length - shown.length;
    const list = shown.join(", ") + (rest > 0 ? `, and ${rest} more` : "");

    if (names.length === 1) {
      return `Before we begin, warden: ${list} is still out there. You raised them in a cosmos that no longer exists, and they went on anyway. This universe has never heard of them. Give it time.`;
    }
    return `Before we begin, warden: ${list}. Peoples you raised, in universes that are gone. They outlived the places that made them - which is more than the places managed. This one has never heard of any of them. Yet.`;
  },
  // Works you left in universes that no longer exist. The pantheon names who
  // you RAISED; this names what you BUILT - the only two things that survive a
  // cosmos, and the reason building matters at all.
  worksEcho: (works) => {
    const names = works.map((w) => w.label).filter(Boolean);
    const counts = names.reduce((a, n) => ((a[n] = (a[n] || 0) + 1), a), {});
    const list = Object.entries(counts)
      .map(([label, n]) => (n > 1 ? `${n} ${label}s` : `a ${label}`))
      .join(", ");
    const where = works[0]?.universeName;

    return `You have left things behind, warden. ${list}${where ? `, one of them in ${where}` : ""} — standing in universes that no longer exist. Nobody will ever see them. They are still there, which I have come to think is the entire point.`;
  },
  // Legacy echoes (world/echoes.js, systems/EchoSystem.js): what your past
  // universes left in this one, as places you can actually go. When a universe
  // has any, these replace pantheonEcho/worksEcho - the memory became a site.
  echo: {
    arrival: (counts) => {
      const parts = [
        counts.ascendant && `${counts.ascendant === 1 ? "a people" : `${counts.ascendant} peoples`} you raised`,
        counts.remnant && `${counts.remnant === 1 ? "something" : `${counts.remnant} things`} you built`,
        counts.elegy && `${counts.elegy === 1 ? "a universe" : `${counts.elegy} universes`} you lost`,
      ].filter(Boolean);
      const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
      return `Warden - this universe is new, and it is already haunted. I can hear ${list}. Not memories: echoes, out there in the dark, in places you can fly to. I've marked roughly where on your map.`;
    },
    arrived: [
      "This is where it's coming from. Somewhere close. Sweep - you'll know its voice.",
      "We're inside the echo. It's faint, and it's familiar. Find it.",
      "Here. Whatever reached across from your old universe, it landed near here.",
    ],
    found: {
      ascendant: (name) => `${name}. They don't know this universe, and it doesn't know them - but they knew you. Of everything that can cross between cosmoses, it turns out loyalty travels best.`,
      remnant: (name) => `Your ${name}, or the shape of it. You built it for a universe that ended, and some of it came looking for you. I've put what it was made of back in the hold.`,
      elegy: (name) => `The last light of ${name}. You kept that universe until it couldn't be kept. Something of it fell here, and it waited for you. Well. Now you've seen it.`,
    },
  },
  // Travel is the clock: said once, the first time flight moves the universe.
  travelClock: "Did you feel that? An age just went by. This universe only moves when you cross it, warden - every three sectors, another stretch of time. Hold still and nothing happens to it at all. Where you go is when it goes.",
  rescue: [
    "You came down for them. Do you understand what that means to a people who thought the sky was empty? They will build ten thousand years of faith on this single hour.",
    "A whole world, saved by hand. Not with research spent from afar - with your own arrival. They will never, ever forget it.",
    "You descended into their dying light and held it open. That is not diplomacy, warden. That is legend.",
  ],
  petition: [
    "A civilization is calling out to you. They think you're listening. You might as well prove them right.",
    "Someone down there wants a decision from the sky. How it feels, to be prayed to and petitioned at once.",
    "A world has a request for its god. Do try to answer before they give up on you.",
    "They're hailing you, warden. Whatever you choose, they'll build a story around it. They always do.",
  ],
  events: {
    supernova: (dir) => ([
      `A star to the ${dir} has begun its death spiral. Ninety seconds, give or take. Front-row seats are... educational. Briefly.`,
      `Stellar collapse imminent, ${dir} of you. Get close for the data. Then get very, very far.`,
    ]),
    supernovaCaptured: [
      "Spectral data captured. Now would be an excellent time to be somewhere else.",
      "You have the data. The star has seconds. Do the arithmetic while accelerating.",
    ],
    // The kilonova. The only source of the heavy elements, in this game and in
    // reality - so these lines carry the one fact that makes it worth the trip.
    merger: (dir) => ([
      {
        script: `{awe}Two neutron stars to the ${dir}, falling into each other.{p} Everything heavier than iron is made in a moment like this.{p}{warning} Go. Now.`,
        more: `Two neutron stars to the ${dir}, warden, and they are falling into each other. Whatever you are doing is less important than this. Everything heavier than iron was made in a moment like the one about to happen — there is no other kitchen. GO.`,
      },
      {
        script: `{awe}Inspiral, ${dir} of you.{p} Two dead stars about to forge more gold in two seconds than every star that ever lived.{p}{warning} Forty seconds. Go.`,
        more: `Inspiral, ${dir} of you. Two dead stars spiralling into a collision that will forge more gold in two seconds than every star that ever lived. You have about forty seconds to be there for it.`,
      },
    ]),
    mergerCaptured: [
      "You took matter out of a kilonova. Gold, platinum, things heavier than a star can build — the r-process, in your hold. Very few things have ever done what you just did, and most of them were stars.",
      "Harvested. Do you understand what that is? Not mined, not manufactured — witnessed into your possession at the exact instant the universe invented it.",
    ],
    mergerMissed: [
      "They merged without you. The heavy elements are out there now, scattered into gas you will never separate them from. The universe makes these rarely, warden. It does not schedule them around you.",
    ],
    comet: (dir) => ([
      `A comet is crossing to the ${dir}. Older than most civilizations, faster than most regrets. Skim it.`,
      `Comet inbound from the ${dir}. Its tail is full of usable ice. Its head is full of momentum. Respect both.`,
    ]),
    derelict: (dir) => ([
      `A dead ship drifts to the ${dir}. Someone else's story, abandoned mid-sentence. Salvage rights are yours - finders keepers is universal law.`,
      `Derelict vessel, ${dir}. No life signs. No distress call. Just cargo, patience, and questions I recommend not asking.`,
    ]),
    derelictLooted: [
      "Salvage complete. The previous owners won't mind. The previous owners won't anything.",
      "Their hull feeds yours now. Out here, that's what passes for a eulogy.",
    ],
  },
  // One-off lines that used to be written inline at their call sites. They
  // live here so the voice catalog (curator/voiceCatalog.js) can bake them.
  lines: {
    docked: "Docked. Their airlock still opens. Press F to go aboard.",
    blackBox: (shipName) => `{awe}The black box of ${shipName}.{p} Their last heading is on your map now.{p} Somebody should finish the trip.`,
    emptyDerelict: "{grim}Nothing worth the air.{p} The dead keep their secrets sometimes.",
    recoveryLate: "Your recovery came too late. The universe you were keeping is gone.",
    recoveryBack: "You are back — but the cosmos frayed while you were away. Deaths are not free out here.",
    declined: "{dry}No answer, then. I'll file the silence — it says as much as words, usually.",
    directiveDone: (label, reward) => `{proud}${label} — done.{p} ${reward}`,
    materialFirst: (tell) => `{awe}${tell}`,
    selfHint: "That was a memory, warden - a piece of what you are, come back. I keep what you recover where you can read it. Press [J] when you want to look at yourself.",
    extinctByWar: "{grim}They are gone.{p} Not by entropy, not by bad luck: by a decision someone else made, and you were close enough to contest.{p} That is the weight of being here, warden.",
    certified: (name) => `{proud}You don't need to be asked about ${name} galaxies any more.{p} You know one when you see it. The bonus is yours from here.`,
  },
  // The Life Comet (systems/LifeCometSystem.js): catch it, carry it down,
  // throw it at a world, and skip four billion years.
  lifeComet: {
    announce: (dir) => ([
      `Something's coming in from the ${dir} - and it's carrying passengers.`,
      `A comet to the ${dir}, warden, and it isn't empty. Ice, carbon, and the first stubborn chemistry of life. Catch it before it goes.`,
    ]),
    caught: [
      "You have it. Mind the tail - that ice is the oldest nursery in the galaxy. Now find it a world.",
      "Latched. A comet full of beginnings, on a leash. Carry it down into a star system and pick somewhere worth beginning.",
      "Got it. It's melting already, so don't admire it for long. Down, warden. Into a system.",
    ],
    melting60: [
      "One minute before it boils away. Whatever you're looking for, look faster.",
      "Sixty seconds of ice left. After that you're towing a memory.",
    ],
    melting15: [
      "Fifteen seconds. Throw it at something.",
      "It's nearly gone, warden. Any world will do better than none.",
    ],
    melted: [
      "Gone. Boiled into vapour between the stars. Another will come - they always do, eventually.",
      "It melted. Life waits; it's very good at waiting. Less so at being dragged around.",
    ],
    wrongScale: [
      "Not here. Carry it into a star system - it needs a world, not a void.",
    ],
    thrown: [
      "Released. Now we find out whether you can aim.",
      "Off it goes. If it lands well, this is the most consequential thing you'll do today.",
    ],
    birth: [
      "I just watched you skip four billion years. Don't make a habit of it.",
      "Oceans, then green, then fire. They'll tell stories about the night the sky fell on them - and they'll get you slightly wrong.",
      "Life, on demand. The universe took billions of years to manage that the first time. You took an afternoon.",
    ],
    refused: [
      "The water's going back where it came from. It didn't take.",
      "Nothing. The seed broke on the rock. It happens - even to the sky.",
    ],
    brokeUp: [
      "Gas giants don't do gardens.",
      "That world was never going to hold it. Steam, and then nothing. Pick one with ground, or water, or both.",
    ],
    lostWithShip: [
      "The comet went down with you. Whatever lives was going to live there will have to wait.",
    ],
    capped: [
      "This universe can hold no more of your seeds.",
    ],
    hail: [
      "They have a word for you already. It translates, roughly, as 'the one who threw the sky'.",
      "Your people, warden. They've been watching the place where you came from since the first night. Say something worth their faith.",
    ],
  },
};
