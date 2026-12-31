// src/pages/MainMenu.jsx - the game's main menu (/menu).
//
// One world at a time: the account's universe is alive, dead (ended, waiting
// to be erased) or none. The menu shows that one universe and what you can do
// with it, over the living sky where the Curator keeps watch. Replaces the
// Dashboard and the universe-creation page. Layout and copy follow the
// approved prototype (docs/superpowers/specs/2026-12-31-one-world-*), on a
// fixed 1920x1080 stage scaled to fit the window.
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { createUniverse, deleteUniverse, giveUpUniverse } from "../api/universeApi";
import { useMenuData } from "../components/menu/useMenuData.js";
import { menuState, menuItems, universeRows, quitCopy, stageWorld } from "../components/menu/menuModel.js";
import { beginUniverse } from "../components/menu/menuActions.js";
import { eraseUniverseRecords } from "../components/menu/universeRecords.js";
import MenuStage from "../components/menu/MenuStage.jsx";
import UniverseScreen from "../components/menu/screens/UniverseScreen.jsx";
import MemorialScreen from "../components/menu/screens/MemorialScreen.jsx";
import BeginScreen from "../components/menu/screens/BeginScreen.jsx";
import WardenScreen from "../components/menu/screens/WardenScreen.jsx";
import QuitScreen from "../components/menu/screens/QuitScreen.jsx";
import { UniverseEndPanel } from "../components/game/ui/UniverseEndPanel.jsx";
import { SettingsPanel } from "../components/game/ui/SettingsPanel.jsx";
import { AchievementsPanel } from "../components/ui/AchievementsPanel.jsx";
import { HangarPanel } from "../components/ui/HangarPanel.jsx";
import { getDirectivesDone } from "../components/game/wardenProgress.js";
import { setCurrentUniverse } from "../components/game/universeScope.js";
import { DIRECTIVES } from "../components/game/content/directives.js";
import { getLit } from "../components/game/teach/knownStore.js";
import { startMusic, setMusicState, stopMusic } from "../components/game/music.js";
import { APP_VERSION, desktopInfo, versionLabel } from "../version.js";
import "../components/menu/mainMenu.css";

const W = 1920;
const H = 1080;
const HUE = { star: "var(--star)", "star-2": "var(--star2)", hbeta: "var(--hbeta)", halpha: "var(--halpha)", oiii: "var(--oiii)", sodium: "var(--sodium)", curator: "var(--curator)" };
// The title band: twelve spectral lines; a universe lights them in this order.
const LINES = [[0.07, "#8b7bff"], [0.14, "#5b8cff"], [0.21, "#4fb6ff"], [0.28, "#4fd6e0"], [0.36, "#6fe0b0"], [0.44, "#a8e88a"],
  [0.52, "#e7ea7a"], [0.6, "#ffd35a"], [0.68, "#ffb45a"], [0.76, "#ff8a4f"], [0.84, "#ff5a4a"], [0.92, "#e0414f"]];
const LIT_ORDER = [6, 0, 3, 9, 1, 11, 4, 8, 2, 10, 5, 7];
const SEEN_KEY = "ev:menu:seen";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function useFit() {
  const [fit, setFit] = useState({ s: 1, x: 0, y: 0 });
  useLayoutEffect(() => {
    const on = () => {
      const s = Math.min(window.innerWidth / W, window.innerHeight / H);
      setFit({ s, x: (window.innerWidth - W * s) / 2, y: (window.innerHeight - H * s) / 2 });
    };
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return fit;
}

export default function MainMenu({ fixture = null } = {}) {
  const navigate = useNavigate();
  const { user, logout, offline } = useContext(AuthContext);
  const owner = user?.userId ? String(user.userId) : user?.username || null;
  const { loading, error, summary, fallen, reload } = useMenuData({ owner, fixture });
  const state = menuState({ loading, error, universe: summary });
  const desktop = !!desktopInfo();
  const items = useMemo(() => menuItems(state, { summary, desktop }), [state, summary, desktop]);
  const fit = useFit();
  const [reduced] = useState(reducedMotion);

  const [screen, setScreen] = useState("menu");
  const [sel, setSel] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hideAll, setHideAll] = useState(false);
  const [ending, setEnding] = useState(null); // the ended universe, for its end card
  const [sub, setSub] = useState(null); // 'achievements' | 'hangar'
  const [say, setSay] = useState(null); // { text, small }
  const [fade, setFade] = useState({ o: 0, white: false, ms: 900 });
  const [beginError, setBeginError] = useState("");
  const [slow, setSlow] = useState(false);
  const [nudge, setNudge] = useState(-1);

  const stageRef = useRef(null);
  const stageEl = useRef(null);
  const itemEls = useRef([]);
  const panelEl = useRef(null);
  const greeted = useRef(false);

  // This is the account's one universe: per-universe readers use its scope.
  useEffect(() => { if (state === "alive" || state === "dead") setCurrentUniverse(summary?.id ?? null); }, [state, summary]);

  // Behind the end card the stage is paused; the change it covers snaps, so
  // the memorial opens on a universe already gone cold.
  const world = useMemo(() => ({ ...stageWorld(state, summary), slow, snap: !!ending }), [state, summary, slow, ending]);
  const litCount = state === "alive" ? Math.min(12, 6 + getLit(summary?.id).length) : 0;

  // ---------------------------------------------------------------- music
  useEffect(() => {
    startMusic("menu");
    return () => stopMusic();
  }, []);
  useEffect(() => {
    if (state === "alive") setMusicState({ warmth: 0.35, tear: 0 });
    else if (state === "dead") setMusicState({ warmth: 0, tear: 0.3 });
    else setMusicState({ warmth: 0, tear: 0 });
  }, [state]);

  // ---------------------------------------------------------------- the Curator's welcome
  useEffect(() => {
    if (state === "loading" || greeted.current) return;
    greeted.current = true;
    let seen = null;
    try { seen = localStorage.getItem(SEEN_KEY); } catch { /* private mode */ }
    if (state === "alive" && seen !== summary?.id) {
      stageRef.current?.event("born"); // a fresh universe, first seen from here
    } else {
      stageRef.current?.greet(1.6);
    }
    try { if (summary?.id) localStorage.setItem(SEEN_KEY, summary.id); } catch { /* private mode */ }
  }, [state, summary]);

  // ---------------------------------------------------------------- where things are, for the Eye
  const pointOf = useCallback((el) => {
    const st = stageEl.current;
    if (!el || !st) return null;
    const r = el.getBoundingClientRect();
    const s = st.getBoundingClientRect();
    if (!s.width) return null;
    const k = W / s.width;
    return { x: (r.left + Math.min(r.width, 320) / 2 - s.left) * k, y: (r.top + r.height / 2 - s.top) * k };
  }, []);

  useEffect(() => {
    stageRef.current?.setUi({
      screen, confirming, busy: busy || !!ending,
      selId: items[sel]?.id ?? null,
      selPoint: pointOf(itemEls.current[sel]),
    });
  }, [screen, confirming, busy, ending, sel, items, pointOf]);

  // ---------------------------------------------------------------- selection and screens
  useEffect(() => { setSel(0); }, [state]); // the primary item, on arrival
  const selRef = useRef(0);
  selRef.current = sel;
  const select = useCallback((i, user = false) => {
    if (user && selRef.current !== i) stageRef.current?.onSelect(items[i]);
    selRef.current = i;
    setSel(i);
  }, [items]);

  const focusItem = (i) => itemEls.current[i]?.focus({ preventScroll: true });

  const openScreen = (name) => {
    setScreen(name);
    setConfirming(false);
    setBeginError("");
    stageRef.current?.onPanel(name);
  };
  const back = useCallback(() => {
    if (busy) return;
    if (confirming) { setConfirming(false); return; }
    setScreen("menu");
  }, [busy, confirming]);

  // Focus: the screen's default control when a screen opens, the selected
  // item when the menu returns.
  useEffect(() => {
    if (busy || hideAll) return;
    const t = setTimeout(() => {
      if (screen === "menu") focusItem(sel);
      else panelEl.current?.querySelector("[data-default]")?.focus({ preventScroll: true });
    }, 30);
    return () => clearTimeout(t);
  }, [screen, confirming, busy, hideAll, state]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- actions
  const setHold = (kind, p) => {
    const el = panelEl.current?.querySelector(".mm-hold");
    stageRef.current?.setHold(p > 0 ? { kind, progress: p, point: pointOf(el) } : null);
  };

  const enter = async () => {
    if (busy || !summary) return;
    setBusy(true);
    const dive = stageRef.current?.dive();
    await wait(reduced ? 0 : 500);
    setFade({ o: 1, white: false, ms: reduced ? 200 : 700 });
    await Promise.all([dive, wait(reduced ? 200 : 700)]);
    navigate(`/gameplay/${summary.id}`);
  };

  const confirmGiveUp = async () => {
    if (!summary) return;
    setBusy(true);
    try {
      const ended = await giveUpUniverse(summary.id);
      setConfirming(false);
      setSlow(true);
      stageRef.current?.event("ended");
      setEnding(ended);
      reload(); // the sky goes cold behind the end card
    } catch {
      setSay({ text: "Couldn't end it.", small: "Check your connection and try again." });
      await wait(2400);
      setSay(null);
    }
    setBusy(false);
  };

  const afterEndCard = () => {
    setEnding(null);
    setScreen("memorial");
    stageRef.current?.onPanel("memorial");
  };

  const erase = async () => {
    if (!summary) return;
    const { id, name } = summary;
    setBusy(true);
    try {
      await deleteUniverse(id);
    } catch {
      setSay({ text: "Couldn't erase it.", small: "Check your connection and try again." });
      await wait(2400);
      setSay(null);
      setBusy(false);
      return;
    }
    eraseUniverseRecords(id);
    setHideAll(true);
    setSlow(true);
    stageRef.current?.event("erased");
    reload();
    await wait(reduced ? 300 : 1400);
    setSay({ text: `${name} is gone.`, small: "The Warden remembers it." });
    await wait(2400);
    setSay(null);
    setScreen("menu");
    setHideAll(false);
    setBusy(false);
  };

  const begin = async (payload) => {
    if (busy) return;
    setBusy(true);
    setBeginError("");
    const res = await beginUniverse({ create: createUniverse, reload, payload });
    if (res.ok) {
      setSlow(false);
      await stageRef.current?.bang();
      setFade({ o: 1, white: true, ms: reduced ? 150 : 500 });
      await wait(reduced ? 150 : 500);
      navigate(`/big-bang/${res.universe._id}`, { state: { universe: res.universe } });
      return;
    }
    if (res.reason === "exists") setScreen("menu");
    else setBeginError(res.message);
    setBusy(false);
  };

  const quit = async () => {
    setBusy(true);
    stageRef.current?.event("quit");
    setFade({ o: 1, white: false, ms: 800 });
    await wait(800);
    const shell = desktopInfo();
    setSay({ text: desktop ? "Goodbye, warden." : "Signed out." });
    await wait(1600);
    if (desktop && typeof shell?.quit === "function") { shell.quit(); return; }
    if (desktop) {
      // An older desktop shell without quit: come back rather than hang.
      setSay(null);
      setFade({ o: 0, white: false, ms: 900 });
      setScreen("menu");
      setBusy(false);
      return;
    }
    logout();
    navigate("/login");
  };

  const activate = (it, i) => {
    if (!it || busy) return;
    if (it.off) {
      setNudge(i);
      setTimeout(() => setNudge(-1), 300);
      return;
    }
    const run = {
      continue: enter,
      universe: () => openScreen("universe"),
      memorial: () => openScreen("memorial"),
      begin: () => openScreen("begin"),
      warden: () => openScreen("warden"),
      settings: () => openScreen("settings"),
      quit: () => openScreen("quit"),
      retry: () => reload(),
    }[it.id];
    run?.();
  };

  // ---------------------------------------------------------------- keys
  useEffect(() => {
    const onKey = (e) => {
      if (busy || ending) return;
      if (sub) { if (e.key === "Escape") setSub(null); return; }
      if (screen === "settings") { if (e.key === "Escape") back(); return; }
      if (screen === "menu") {
        if (!items.length) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const d = e.key === "ArrowDown" ? 1 : -1;
          const i = (sel + d + items.length) % items.length;
          select(i, true);
          focusItem(i);
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate(items[sel], sel);
        }
        return;
      }
      if (e.key === "Escape") { e.preventDefault(); back(); return; }
      const nav = [...(panelEl.current?.querySelectorAll("[data-nav]") || [])];
      if (!nav.length) return;
      const inText = e.target?.tagName === "INPUT";
      const fwd = e.key === "ArrowDown" || (!inText && e.key === "ArrowRight");
      const bwd = e.key === "ArrowUp" || (!inText && e.key === "ArrowLeft");
      if (!fwd && !bwd) return;
      e.preventDefault();
      const at = nav.indexOf(document.activeElement);
      const next = at < 0 ? 0 : (at + (fwd ? 1 : -1) + nav.length) % nav.length;
      nav[next].focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The Eye glances at whatever control has focus on a screen.
  const onPanelFocus = (e) => stageRef.current?.setUi({ navPoint: pointOf(e.target) });

  // ---------------------------------------------------------------- render
  const deep = screen !== "menu" && screen !== "settings";
  const lit = new Set(LIT_ORDER.slice(0, litCount));
  const tagline = state === "alive" ? `${summary.name} is still turning.`
    : state === "dead" ? `${summary.name} has gone cold.`
      : state === "none" ? "Nothing yet. Everything, soon." : "";
  const name = user?.username || "Warden";
  const shell = desktopInfo();
  let k = 0;

  const screenBody = () => {
    switch (screen) {
      case "universe":
        return state === "alive" && summary ? (
          <UniverseScreen
            summary={summary}
            rows={universeRows(summary, { directivesDone: getDirectivesDone().length, directiveTotal: DIRECTIVES.length, litCount })}
            confirming={confirming}
            onEnter={enter}
            onGiveUp={() => { setConfirming(true); stageRef.current?.event("giveup"); }}
            onConfirmGiveUp={confirmGiveUp}
            onKeep={() => setConfirming(false)}
            onBack={back}
            onHoldProgress={setHold}
          />
        ) : null;
      case "memorial":
        return state === "dead" && summary ? <MemorialScreen summary={summary} onErase={erase} onBack={back} onHoldProgress={setHold} /> : null;
      case "begin":
        return state === "none" ? <BeginScreen onBegin={begin} onBack={back} busy={busy} error={beginError} taken={fallen.map((f) => f.name)} /> : null;
      case "warden":
        return <WardenScreen fallen={fallen} onOpen={setSub} onBack={back} />;
      case "quit":
        return <QuitScreen copy={quitCopy(state, summary?.name, desktop)} onConfirm={quit} onBack={back} />;
      default:
        return null;
    }
  };

  return (
    <div className="mm-root" data-menu data-menu-state={state}>
      <div
        ref={stageEl}
        className={`mm-stage${deep ? " mm-deep" : ""}`}
        style={{ transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.s})` }}
      >
        <MenuStage ref={stageRef} world={world} reduced={reduced} paused={!!ending} />

        <div className="mm-title">
          <h1>EternaVerse</h1>
          <div className="mm-band" aria-hidden="true">
            <div className="mm-cont" style={{ opacity: state === "alive" ? 0.55 : state === "dead" ? 0.2 : 0.07 }} />
            {LINES.map(([x, c], i) => (
              <i key={i} className={lit.has(i) ? "" : "mm-dark"} style={{ left: `${x * 100}%`, "--c": c, animationDelay: `${200 + i * 60}ms` }} />
            ))}
          </div>
          <div className="mm-tagline">{tagline}</div>
        </div>

        {state === "loading" && <div className="mm-loading">Finding your universe…</div>}

        <nav
          key={state}
          className={`mm-screen mm-enter${screen !== "menu" || hideAll ? " mm-hidden" : ""}`}
          aria-label="Main menu"
          aria-hidden={screen !== "menu" || hideAll}
        >
          {items.map((it, i) => {
            const delay = `${700 + (k++) * 80}ms`;
            return (
              <div key={it.id}>
                {it.id === "warden" && <div className="mm-gap" />}
                <button
                  ref={(el) => { itemEls.current[i] = el; }}
                  type="button"
                  className={`mm-item${it.primary ? " mm-primary" : ""}${it.off ? " mm-off" : ""}${sel === i ? " mm-sel" : ""}${nudge === i ? " mm-nudge" : ""}`}
                  style={{ "--c": HUE[it.color] || "var(--star)", animationDelay: reduced ? undefined : delay }}
                  aria-disabled={it.off || undefined}
                  tabIndex={sel === i ? 0 : -1}
                  onPointerEnter={() => { if (!busy) select(i, true); }}
                  onFocus={() => select(i, false)}
                  onClick={(e) => { e.preventDefault(); select(i, true); activate(it, i); }}
                >
                  {it.label}
                  {it.sub && <span className="mm-sub">{it.sub}</span>}
                </button>
              </div>
            );
          })}
        </nav>

        <section
          ref={panelEl}
          className={`mm-screen mm-panel${screen === "warden" ? " mm-wide" : ""}${!deep || hideAll ? " mm-hidden" : ""}`}
          aria-hidden={!deep || hideAll}
          onFocus={onPanelFocus}
        >
          {deep && screenBody()}
        </section>

        <div className="mm-who">{offline ? "Playing offline as " : "Signed in as "}<b>{name}</b></div>
        <div className="mm-hints" aria-hidden="true">
          <kbd>↑</kbd><kbd>↓</kbd> choose<span style={{ marginLeft: 22 }} /><kbd>Enter</kbd> select<span style={{ marginLeft: 22 }} /><kbd>Esc</kbd> back
        </div>
        <div className="mm-ver">
          {versionLabel(APP_VERSION)}
          <br />
          {shell ? `Desktop${shell.appVersion ? `, app ${versionLabel(shell.appVersion)}` : ""}` : "Web"}
        </div>

        <div className={`mm-fade${fade.white ? " mm-white" : ""}`} style={{ opacity: fade.o, transition: `opacity ${fade.ms}ms ease` }} />
        <div className="mm-say" style={{ opacity: say ? 1 : 0 }} aria-live="polite">
          {say?.text}
          {say?.small && <small>{say.small}</small>}
        </div>
      </div>

      {screen === "settings" && <SettingsPanel isOpen onClose={back} />}
      <AchievementsPanel isOpen={sub === "achievements"} onClose={() => setSub(null)} />
      <HangarPanel isOpen={sub === "hangar"} onClose={() => setSub(null)} />
      {ending && (
        <div className="mm-overlay">
          <UniverseEndPanel universe={ending} onReturn={afterEndCard} />
        </div>
      )}
    </div>
  );
}
