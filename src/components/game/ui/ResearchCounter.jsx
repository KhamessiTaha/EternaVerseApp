// src/components/game/ui/ResearchCounter.jsx
//
// Research Points - the game's main currency - as a permanent headline
// readout at the top of the HUD's left column. RP is earned by cataloging the
// cosmos, tribute and knowledge trades, and event rewards; it's spent on ship
// upgrades and petition interventions. A currency that drives two sinks
// belongs on the main screen, not buried in a panel. Sodium yellow is its
// colour everywhere.
//
// Gains float a brief "+N" so the player can always see WHAT paid - the
// feedback that teaches the economy without a tutorial.
import { useEffect, useRef, useState } from 'react';

export const ResearchCounter = ({ universe }) => {
  const points = universe?.research?.points ?? 0;
  const prevRef = useRef(points);
  const [gain, setGain] = useState(null);

  useEffect(() => {
    const delta = points - prevRef.current;
    prevRef.current = points;
    if (delta <= 0) return; // spending shouldn't throw confetti

    const entry = { id: Date.now() + Math.random(), amount: delta };
    setGain(entry);
    const timer = setTimeout(
      () => setGain((current) => (current?.id === entry.id ? null : current)),
      1400
    );
    return () => clearTimeout(timer);
  }, [points]);

  if (!universe) return null;

  return (
    <div className="relative w-fit pointer-events-auto">
      <div className="flex items-baseline gap-1.5 text-[15px] text-star-2">
        <span className="text-[21px] font-semibold tabular-nums text-sodium leading-none">{points.toLocaleString()}</span>
        research
      </div>

      {gain && (
        <span
          key={gain.id}
          className="absolute -top-3 -right-10 text-[14px] font-medium tabular-nums text-oiii pointer-events-none"
          style={{ animation: 'rp-gain 1.4s ease-out forwards' }}
        >
          +{gain.amount.toLocaleString()}
        </span>
      )}
    </div>
  );
};
