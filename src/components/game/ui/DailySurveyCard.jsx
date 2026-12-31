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
const TIER_COLOR = ['#72DBBB', '#8AAEFF', '#F5BA4E']; // oiii, hbeta, sodium

const readCollapsed = () => {
  try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
};

/** "5h 12m" / "12m" until the UTC reset. */
const timeLeft = (resetsAt, now = Date.now()) => {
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

const Streak = ({ streak }) => (
  <span
    className={`text-[14px] tabular-nums ${streak > 0 ? 'text-sodium' : 'text-star-3'}`}
    title={streak > 0 ? `${streak}-day streak` : 'No streak - finish today to start one'}
  >
    {streak > 0 ? `${streak}-day streak` : 'no streak'}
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
    <div className="w-[300px] pointer-events-auto select-none">
      <button type="button" onClick={toggle} className="w-full flex items-baseline justify-between text-left">
        <span className="font-serif text-[18px] text-star">
          Daily survey <span className="font-cond text-[14px] text-star-2 ml-1">{doneCount} of 3</span>
        </span>
        <span className="flex items-baseline gap-2">
          <Streak streak={daily.streak} />
          <span className="text-[13px] text-star-3">{collapsed ? 'show' : 'hide'}</span>
        </span>
      </button>

      {!collapsed && (
        <div className="mt-1.5">
          {daily.completed ? (
            <p className="text-[15px] text-oiii leading-snug py-1">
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
                    <span className={`text-[15px] leading-snug ${t.done ? 'text-star-3 line-through' : 'text-star'}`}>
                      {t.title}
                    </span>
                    <span className="text-[14px] tabular-nums shrink-0" style={{ color: TIER_COLOR[t.tier] }}>
                      {t.target > 1 ? `${t.progress} of ${t.target}` : t.done ? 'done' : '0 of 1'}
                    </span>
                  </div>
                  <div className="mt-1 h-[2px] bg-star/15 rounded-[1px] overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-500"
                      style={{ width: `${(t.progress / t.target) * 100}%`, backgroundColor: TIER_COLOR[t.tier] }}
                    />
                  </div>
                  {open === i && (
                    <p className="mt-1 font-serif text-[15px] text-star-2 leading-snug">
                      <span style={{ color: TIER_COLOR[t.tier] }}>{TIER_LABEL[t.tier]}, +{t.reward} research. </span>
                      {t.hint}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="mt-2 flex justify-between text-[14px] text-star-3">
            <span>{daily.completed ? `Best streak ${daily.bestStreak}` : `All three: +${daily.bonus} research`}</span>
            <span>Resets in {timeLeft(daily.resetsAt)}</span>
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
    <div key={celebration.key} className="pointer-events-none absolute inset-x-0 top-[26%] z-[60] flex justify-center">
      <style>{`
        @keyframes daily-in { 0% { opacity: 0; transform: scale(.96) } 100% { opacity: 1; transform: none } }
        @keyframes daily-out { 0%, 85% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
      <div
        className="hud-text text-center px-10 py-5"
        style={{ animation: 'daily-in .4s ease-out, daily-out 6s linear forwards' }}
      >
        <div className="font-serif italic text-[18px] text-star-2">The daily survey is complete</div>
        <div className="mt-2 font-serif font-light text-[58px] leading-none tabular-nums text-sodium">{streak}</div>
        <div className="mt-1 text-[16px] text-star">
          {streak === 1 ? 'A streak has started' : `${streak}-day streak`}
          {streak > 1 && streak >= bestStreak && <span className="text-sodium">, your best ever</span>}
        </div>
        <div className="mt-3 text-[16px] text-sodium tabular-nums">+{bonus} research</div>
        <div className="mt-1 font-serif text-[15px] text-star-2">Come back tomorrow to keep it alive.</div>
      </div>
    </div>
  );
};
