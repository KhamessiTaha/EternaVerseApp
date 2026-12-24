// src/components/game/ui/WonderReveal.jsx
//
// The payoff of The Hunt. A Wonder is the rarest thing in the game and it is
// found on purpose, after a chase - so it gets a card in the middle of the
// screen, not the corner toast every other scan gets. Kept short (6s) and
// click-through so it never costs the player control of the ship.
import { useEffect, useState } from 'react';
import { wonderKind } from '../world/wonders';

export const WonderReveal = ({ reveal }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!reveal) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 6500);
    return () => clearTimeout(t);
  }, [reveal]);

  if (!reveal || !visible) return null;
  const { discovery, found, total, isNewKind } = reveal;
  const kind = wonderKind(discovery.objectClass);
  const hex = `#${(kind?.color ?? 0xdfa73f).toString(16).padStart(6, '0')}`;

  return (
    <div key={reveal.key} className="pointer-events-none absolute inset-x-0 top-[22%] z-30 flex justify-center">
      <style>{`
        @keyframes wonder-in { 0% { opacity: 0; transform: translateY(12px) scale(.96); letter-spacing: .6em }
                               100% { opacity: 1; transform: none; letter-spacing: .35em } }
        @keyframes wonder-out { 0%, 85% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
      <div
        className="text-center font-mono px-10 py-6 bg-void/70 backdrop-blur-sm border border-accent/40"
        style={{ animation: 'wonder-in .7s cubic-bezier(.2,.8,.2,1), wonder-out 6.5s linear forwards', boxShadow: `0 0 60px ${hex}33` }}
      >
        <div className="text-[10px] uppercase tracking-[0.35em] text-accent">
          {isNewKind ? 'Wonder discovered' : 'Wonder catalogued'}
        </div>
        <div className="mt-2 font-sans text-[34px] leading-none text-ink" style={{ textShadow: `0 0 24px ${hex}` }}>
          {kind?.label ?? discovery.objectClass}
        </div>
        <div className="mt-1.5 text-[11px] tracking-[0.25em] uppercase" style={{ color: hex }}>
          {discovery.name}
        </div>
        {kind?.codex && (
          <p className="mt-3 max-w-md mx-auto text-[12px] leading-relaxed text-ink-dim font-sans">{kind.codex}</p>
        )}
        <div className="mt-4 flex items-center justify-center gap-4 text-[11px] tabular-nums">
          <span className="text-accent">+{discovery.research} RP</span>
          <span className="text-ink-faint">·</span>
          <span className="text-ink">Wonders {found}/{total}</span>
        </div>
      </div>
    </div>
  );
};
