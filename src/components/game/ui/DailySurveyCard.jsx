// src/components/game/ui/DailySurveyCard.jsx
//
// THE DAILY SURVEY on screen (backend utils/dailySurvey.js owns the rules).
//
// DailySurveyCard: the always-visible tracker in the left column - three
// tasks, progress, the streak and the time left. Visible by default because
// a daily goal you have to go looking for isn't a daily goal. Click the
// header to fold it to one line (remembered).
//
// DailyCompleteBanner: the payoff when all three are done.
import { useEffect, useState } from 'react';

const COLLAPSE_KEY = 'ev:daily-collapsed';
const TIER_LABEL = ['Easy', 'Medium', 'Hard'];
const TIER_COLOR = ['#4fd1a5', '#4ec9e0', '#dfa73f'];

const readCollapsed = () => {
  try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
};

/** "5h 12m" / "12m" until the UTC reset. */
const timeLeft =(resetsAt, now = Date.now()) => {
  const ms = Math.max(0, new Date(resetsAt).getTime() - now);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

const useMinuteTick = () => {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);
};

const Flame = ({ streak }) => (
  <span
    className="font-mono text-[11px] tabular-nums"
    style={{ color: streak > 0 ? '#ff9d4a' : '#565a72' }}
    title={streak > 0 ? `${streak}-day streak` : 'No streak - finish today to start one'}
  >
    🔥{streak}
  </span>
);

export const DailySurveyCard = ({ daily }) => {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [open, setOpen] = useState(null); // index of the task whose hint is shown
  useMinuteTick();

  if (!daily?.tasks?.length) return null;
  const doneCount = daily.tasks.filter((t) => t.done).length;

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch { /* session only */ }
  };

  return (
    <div className="w-[260px] bg-void-raised/80 backdrop-blur-sm border border-line font-mono select-none">
      <button
        onClick={toggle}
        className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-void-raised/60 transition-colors"
      >
        <span className="text-[9px] uppercase tracking-[0.2em] text-accent">
          Daily Survey <span className="text-ink-faint">· {doneCount}/3</span>
        </span>
        <span className="flex items-center gap-2">
          <Flame streak={daily.streak} />
          <span className="text-[9px] text-ink-faint">{collapsed ? '▸' : '▾'}</span>
        </span>
      </button>

      {!collapsed && (
        <div className="px-3 pb-2.5">
          {daily.completed ? (
            <p className="text-[11px] text-good leading-snug py-1">
              Survey complete. Next one in {timeLeft(daily.resetsAt)}.
            </p>
          ) : (
            <div className="space-y-2">
              {daily.tasks.map((t, i) => (
                <div
                  key={t.templateId}
                  className="cursor-pointer"
                  onClick={() => setOpen(open === i ? null : i)}
                  title="Click for a hint"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`text-[11px] leading-snug ${t.done ? 'text-ink-faint line-through' : 'text-ink'}`}>
                      {t.done ? '✓ ' : ''}{t.title}
                    </span>
                    <span className="text-[10px] tabular-nums shrink-0" style={{ color: TIER_COLOR[t.tier] }}>
                      {t.target > 1 ? `${t.progress}/${t.target}` : t.done ? '1/1' : '0/1'}
                    </span>
                  </div>
                  <div className="mt-1 h-[2px] bg-line/70 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{ width: `${(t.progress / t.target) * 100}%`, backgroundColor: TIER_COLOR[t.tier] }}
                    />
                  </div>
                  {open === i && (
                    <p className="mt-1 text-[10px] text-ink-dim leading-snug">
                      <span style={{ color: TIER_COLOR[t.tier] }}>{TIER_LABEL[t.tier]} · +{t.reward} RP. </span>
                      {t.hint}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="mt-2.5 pt-2 border-t border-line flex justify-between text-[9px] uppercase tracking-wider text-ink-faint">
            <span>{daily.completed ? `Best streak ${daily.bestStreak}` : `All 3: +${daily.bonus} RP`}</span>
            <span>Resets {timeLeft(daily.resetsAt)}</span>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * All three done: the streak is the headline. `delayMs` holds it back while
 * another centre-screen card (a Wonder reveal) is still up - the Wonder is
 * very often the very task that finished the survey.
 */
export const DailyCompleteBanner = ({ celebration, delayMs = 0 }) => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!celebration) return;
    const show = setTimeout(() => setVisible(true), delayMs);
    const hide = setTimeout(() => setVisible(false), delayMs + 6000);
    return () => { clearTimeout(show); clearTimeout(hide); };
    // delayMs is read once per celebration on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebration]);

  if (!celebration || !visible) return null;
  const { streak, bonus, bestStreak } = celebration;

  return (
    <div key={celebration.key} className="pointer-events-none absolute inset-x-0 top-[26%] z-30 flex justify-center">
      <style>{`
        @keyframes daily-in { 0% { opacity: 0; transform: scale(.9) } 60% { transform: scale(1.03) } 100% { opacity: 1; transform: none } }
        @keyframes daily-out { 0%, 85% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
      <div
        className="text-center font-mono px-10 py-5 bg-void/75 backdrop-blur-sm border border-[#ff9d4a]/50"
        style={{ animation: 'daily-in .5s ease-out, daily-out 6s linear forwards', boxShadow: '0 0 50px #ff9d4a33' }}
      >
        <div className="text-[10px] uppercase tracking-[0.35em] text-accent">Daily survey complete</div>
        <div className="mt-2 text-[40px] leading-none tabular-nums" style={{ color: '#ff9d4a', textShadow: '0 0 20px #ff9d4a' }}>
          🔥 {streak}
        </div>
        <div className="mt-1 text-[11px] uppercase tracking-[0.25em] text-ink">
          {streak === 1 ? 'Streak started' : `${streak}-day streak`}
          {streak > 1 && streak >= bestStreak && <span className="text-accent"> · best ever</span>}
        </div>
        <div className="mt-3 text-[12px] text-accent tabular-nums">+{bonus} RP bonus</div>
        <div className="mt-1 text-[10px] text-ink-faint">Come back tomorrow to keep it alive.</div>
      </div>
    </div>
  );
};
