// src/components/game/ui/SurgeAlarmOverlay.jsx
//
// The alarm face of an Anomaly Surge (see systems/SurgeSystem.js). Pulsing red
// words while a surge is live, so the tension spike is unmistakable and the
// player always knows how many tears are left to seal. Fed from the HUD
// payload each frame. No box: the title, the count, and one 2px line split
// into the tears, sealed ones in oiii.
import { PALETTE } from './theme';

const SurgeAlarmOverlay = ({ surge }) => {
  if (!surge?.active) return null;
  const remaining = surge.remaining ?? 0;
  const total = surge.total ?? 0;
  const sealed = total - remaining;

  return (
    <div className="pointer-events-none flex flex-col items-center font-cond">
      <style>{`@keyframes surge-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }`}</style>
      <div className="flex items-baseline gap-3" style={{ animation: 'surge-pulse 1s ease-in-out infinite' }}>
        <span className="font-serif text-[24px] text-halpha leading-tight">Rift surge</span>
        <span className="text-[16px] text-star tabular-nums">
          {total > 0 ? `${sealed} of ${total} tears sealed` : `${remaining} ${remaining === 1 ? 'tear' : 'tears'} left`}
          {surge.escalated ? ', and spreading' : ''}
        </span>
      </div>
      {total > 0 && (
        <div className="mt-2 flex gap-[3px] w-72">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className="h-[2px] flex-1"
              style={{ backgroundColor: i < sealed ? PALETTE.oiii : `${PALETTE.halpha}80` }}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default SurgeAlarmOverlay;
