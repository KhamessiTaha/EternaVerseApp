// src/components/game/ui/WonderReveal.jsx
//
// The payoff of The Hunt. A Wonder is the rarest thing in the game and it is
// found on purpose, after a chase - so it gets a card in the middle of the
// screen, not the corner toast every other scan gets. Kept short (6s) and
// click-through so it never costs the player control of the ship.
import { useEffect, useState } from 'react';
import { wonderKind } from '../world/wonders';
import { GRAND_SET, setById } from '../world/wonderSets';

export const WonderReveal = ({ reveal }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!reveal) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 6500);
    return () => clearTimeout(t);
  }, [reveal]);

  if (!reveal || !visible) return null;
  const { discovery, found, total, isNewKind, set } = reveal;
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
          {set && (
            <>
              <span className="text-ink-faint">·</span>
              <span className={set.got >= set.total ? 'text-accent' : 'text-ink-dim'}>
                {set.label} {set.got}/{set.total}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * A Wonder set (world/wonderSets.js) just completed - server-confirmed, with
 * the bonus it paid. Waits `delayMs` so it follows the Wonder card rather
 * than stacking on it.
 */
export const SetCompleteBanner = ({ celebration, delayMs = 0 }) => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!celebration) return;
    const show = setTimeout(() => setVisible(true), delayMs);
    const hide = setTimeout(() => setVisible(false), delayMs + 6500);
    return () => { clearTimeout(show); clearTimeout(hide); };
    // delayMs is read once per celebration on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebration]);

  if (!celebration?.sets?.length || !visible) return null;
  const grand = celebration.sets.find((s) => s.id === GRAND_SET.id);
  const main = grand ?? celebration.sets[0];
  const info = setById(main.id);
  const total = celebration.sets.reduce((s, x) => s + (x.bonus || 0), 0);

  return (
    <div key={celebration.key} className="pointer-events-none absolute inset-x-0 top-[24%] z-30 flex justify-center">
      <style>{`
        @keyframes set-in { 0% { opacity: 0; transform: scale(.92); letter-spacing: .5em } 100% { opacity: 1; transform: none; letter-spacing: .35em } }
        @keyframes set-out { 0%, 85% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
      <div
        className="text-center font-mono px-10 py-5 bg-void/75 backdrop-blur-sm border border-accent/60"
        style={{ animation: 'set-in .6s cubic-bezier(.2,.8,.2,1), set-out 6.5s linear forwards', boxShadow: '0 0 70px #dfa73f40' }}
      >
        <div className="text-[10px] uppercase tracking-[0.35em] text-accent">
          {grand ? 'Every Wonder found' : 'Wonder set complete'}
        </div>
        <div className="mt-2 font-sans text-[30px] leading-none text-ink" style={{ textShadow: '0 0 24px #dfa73f' }}>
          {main.label}
        </div>
        {info?.members && !grand && (
          <div className="mt-2 text-[10px] uppercase tracking-[0.2em] text-ink-dim">
            {info.members.map((m) => wonderKind(m)?.label ?? m).join('  ·  ')}
          </div>
        )}
        {info?.blurb && <p className="mt-2 max-w-sm mx-auto text-[11px] text-ink-faint font-sans">{info.blurb}</p>}
        <div className="mt-3 text-[12px] text-accent tabular-nums">+{total} RP bonus</div>
      </div>
    </div>
  );
};
