// src/components/game/ui/SurveyStreakOverlay.jsx
//
// The visible heartbeat of the Survey Streak (see systems/ScanSystem.js).
// Chaining scans builds a combo that scans faster and pays more research; a
// decay line drains between scans, so the display exists to create the "keep
// it alive!" tension that turns scanning from a chore into a flow game. Fed
// live from the HUD payload each frame, so the line drains smoothly.
//
// Research is sodium; a fresh streak starts in steady blue and warms into it.
import { PALETTE } from './theme';

const tier = (s) =>
  s >= 15 ? { color: PALETTE.sodium, glow: 0.9, label: 'Blazing' }
  : s >= 10 ? { color: PALETTE.sodium, glow: 0.6, label: 'On fire' }
  : s >= 5 ? { color: PALETTE.sodium, glow: 0.3, label: 'Streak' }
  : { color: PALETTE.hbeta, glow: 0.2, label: 'Streak' };

export const SurveyStreakOverlay = ({ survey }) => {
  const streak = survey?.streak ?? 0;
  if (streak < 2) return null;

  const t = tier(streak);
  const remaining = Math.max(0, Math.min(1, survey.remaining ?? 0));
  const bonus = Math.round(((survey.mult ?? 1) - 1) * 100);

  return (
    <div className="pointer-events-none flex flex-col items-center" style={{ animation: 'toast-in 0.25s ease-out' }}>
      <style>{`@keyframes streak-pop { 0% { transform: scale(1.4); } 60% { transform: scale(0.95); } 100% { transform: scale(1); } }`}</style>

      <div
        key={streak}
        className="flex items-baseline gap-1 font-serif font-light leading-none"
        style={{ animation: 'streak-pop 0.3s ease-out', color: t.color, textShadow: `0 0 ${6 + t.glow * 18}px ${t.color}66` }}
      >
        <span className="text-[21px]">×</span>
        <span className="text-[40px] tabular-nums">{streak}</span>
      </div>

      <div className="mt-0.5 font-cond text-[14px]" style={{ color: t.color }}>
        {t.label}
        {bonus > 0 && <span className="text-star-2">, {bonus}% more research</span>}
      </div>

      {/* The decay line - the tension. Drains between scans; refills on each scan. */}
      <div className="mt-1.5 h-[2px] w-32 bg-star/15 overflow-hidden">
        <div
          className="h-full transition-[width] duration-100 ease-linear"
          style={{ width: `${remaining * 100}%`, backgroundColor: t.color }}
        />
      </div>
    </div>
  );
};
