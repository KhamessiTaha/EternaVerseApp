// src/components/game/ui/SituationBanner.jsx
//
// The face of a SITUATION (see systems/SituationDirector.js) - the large beat,
// one every 15-20 minutes.
//
// It states the three things that separate a situation from a mission counter:
// WHAT is happening, HOW LONG you have, and WHAT you get. A counter can be
// completed by accident; this cannot be misread as background.
//
// Sits above the surge alarm because a Cascade Failure outranks the routine
// tears it's made of, and the two can legitimately be on screen together.
// No box: a serif title, the clock, and a 2px line that drains with the time.
import { formatClock, formatDistance } from '../situations/situationModel.js';
import { PALETTE } from './theme';

const TONE = {
  cascade: PALETTE.halpha,
  distress: PALETTE.sodium,
  windfall: PALETTE.hbeta,
};

const SituationBanner = ({ situation }) => {
  if (!situation) return null;
  const color = TONE[situation.kind] ?? TONE.cascade;

  // The last 30 seconds pulse. Before that the clock is information, not
  // pressure - a banner that screams for six minutes stops being heard.
  const urgent = situation.remainingMs <= 30000;

  return (
    <div className="pointer-events-none flex flex-col items-center text-center font-cond">
      <style>{`@keyframes situation-urgent { 0%,100% { opacity: 1; } 50% { opacity: 0.45; } }`}</style>

      <div
        className="flex items-baseline gap-4"
        style={{ animation: urgent ? 'situation-urgent 0.7s ease-in-out infinite' : undefined }}
      >
        <span className="font-serif text-[24px] leading-tight" style={{ color }}>{situation.title}</span>
        <span className={`text-[21px] font-medium tabular-nums ${urgent ? 'text-halpha' : 'text-star'}`}>
          {formatClock(situation.remainingMs)}
        </span>
      </div>

      {/* WHAT, and how far along you are. A brief with no running count is a
          demand you can't tell you're meeting. */}
      <div className="mt-0.5 text-[15px] text-star">
        {situation.brief}
        {situation.progress && (
          <span className="ml-2 font-medium tabular-nums" style={{ color }}>
            {situation.progress.done} of {situation.progress.total}
          </span>
        )}
      </div>

      <div className="mt-0.5 flex items-baseline gap-3 text-[14px] text-star-2">
        <span>{situation.payoff}</span>
        {/* WHERE. Staging always knew; the player never did, so a situation
            could time out while they were looking for it. */}
        {situation.bearing && (
          <span className="tabular-nums" style={{ color }}>
            {situation.bearing.arrow} {formatDistance(situation.bearing.distance)}
          </span>
        )}
      </div>

      {/* Time remaining as a line - readable at a glance without reading. */}
      <div className="mt-2 h-[2px] w-72 bg-star/15">
        <div
          className="h-full transition-[width] duration-500 ease-linear"
          style={{
            width: `${Math.max(0, Math.min(1, situation.fraction)) * 100}%`,
            backgroundColor: urgent ? PALETTE.halpha : color,
          }}
        />
      </div>
    </div>
  );
};

export default SituationBanner;
