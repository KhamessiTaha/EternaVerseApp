// src/components/game/ui/DiscoveryToast.jsx
import { useEffect, useState } from 'react';

// Rarity climbs the spectrum: plain, then life-green, blue, and the sodium
// gold that marks Wonders everywhere else.
const RARITY_COLOR = {
  common: 'text-star-2',
  uncommon: 'text-oiii',
  rare: 'text-hbeta',
  exceptional: 'text-sodium',
  legendary: 'text-sodium',
};

// Bottom-left transient notice for scan completions. Keyed remount per toast
// restarts the animation; auto-hides after 4s. Unboxed, like the rest of the
// HUD: legibility comes from .hud-text and a soft shade, never a panel.
export const DiscoveryToast = ({ toast }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!toast) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast || !visible) return null;
  const { discovery } = toast;

  return (
    <div key={toast.key} className="hud-text absolute bottom-7 left-10 z-20 pointer-events-none">
      <div className="hud-shade" style={{ left: -120, bottom: -100, width: 520, height: 260 }} />
      <div className="relative border-l-2 border-sodium pl-3.5">
        <div className="flex items-baseline gap-3 text-[14px]">
          <span className="text-sodium">New discovery</span>
          {/* First of its kind: the collector's itch. A new Codex entry. */}
          {toast.isNewClass && <span className="text-oiii">New class for the Codex</span>}
        </div>
        <div className="font-serif text-[22px] leading-tight text-star mt-0.5">{discovery.name}</div>
        <div className="text-[15px] mt-0.5">
          <span className={RARITY_COLOR[discovery.rarity] || 'text-star-2'}>{discovery.objectClass}</span>
          <span className="text-star-3 ml-3 tabular-nums">+{discovery.research} research</span>
        </div>
      </div>
    </div>
  );
};
