// src/components/game/ui/WonderReveal.jsx
//
// The payoff of The Hunt. A Wonder is the rarest thing in the game and it is
// found on purpose, after a chase - so it gets the middle of the screen, not
// the corner notice every other scan gets. Kept short (6s) and click-through
// so it never costs the player control of the ship.
//
// Spectral lines: no card. The name is set large in Spectral over a soft
// shade, lit in the Wonder's own colour; the readings sit under it in sodium,
// the colour Wonders carry everywhere else.
import { useEffect, useState } from 'react';
import { wonderKind } from '../world/wonders';
import { GRAND_SET, setById } from '../world/wonderSets';
import { HEX } from './theme';

const listWords = (words) =>
  words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

const REVEAL_KEYFRAMES = `
  @keyframes reveal-in { 0% { opacity: 0; transform: translateY(12px) scale(.97) } 100% { opacity: 1; transform: none } }
  @keyframes reveal-out { 0%, 85% { opacity: 1 } 100% { opacity: 0 } }
`;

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
  const hex = kind?.color != null ? `#${kind.color.toString(16).padStart(6, '0')}` : HEX.sodium;

  return (
    <div key={reveal.key} className="hud-text pointer-events-none absolute inset-x-0 top-[22%] z-30 flex justify-center">
      <style>{REVEAL_KEYFRAMES}</style>
      <div className="relative text-center px-10" style={{ animation: 'reveal-in .7s cubic-bezier(.2,.8,.2,1), reveal-out 6.5s linear forwards' }}>
        <div className="hud-shade" style={{ left: '50%', top: '50%', width: 820, height: 420, transform: 'translate(-50%,-50%)' }} />
        <div className="relative">
          <div className="text-[15px] text-sodium">{isNewKind ? 'A Wonder, found' : 'Another of its kind, catalogued'}</div>
          <div className="mt-2 font-serif font-light text-[58px] leading-none text-star" style={{ textShadow: `0 0 28px ${hex}, 0 1px 2px rgba(0,0,0,.9)` }}>
            {kind?.label ?? discovery.objectClass}
          </div>
          <div className="mt-2 font-serif italic text-[19px]" style={{ color: hex }}>{discovery.name}</div>
          {kind?.codex && (
            <p className="mt-3 max-w-md mx-auto font-serif text-[16px] leading-relaxed text-star-2">{kind.codex}</p>
          )}
          <div className="mt-4 flex items-baseline justify-center gap-6 text-[15px] tabular-nums">
            <span className="text-sodium">+{discovery.research} research</span>
            <span className="text-star">{found} of {total} Wonders</span>
            {set && (
              <span className={set.got >= set.total ? 'text-sodium' : 'text-star-2'}>
                {set.label}, {set.got} of {set.total}
              </span>
            )}
          </div>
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
    <div key={celebration.key} className="hud-text pointer-events-none absolute inset-x-0 top-[24%] z-30 flex justify-center">
      <style>{REVEAL_KEYFRAMES}</style>
      <div className="relative text-center px-10" style={{ animation: 'reveal-in .6s cubic-bezier(.2,.8,.2,1), reveal-out 6.5s linear forwards' }}>
        <div className="hud-shade" style={{ left: '50%', top: '50%', width: 760, height: 360, transform: 'translate(-50%,-50%)' }} />
        <div className="relative">
          <div className="text-[15px] text-sodium">{grand ? 'Every Wonder, found' : 'A set, complete'}</div>
          <div className="mt-2 font-serif font-light text-[48px] leading-none text-star" style={{ textShadow: `0 0 28px ${HEX.sodium}, 0 1px 2px rgba(0,0,0,.9)` }}>
            {main.label}
          </div>
          {info?.members && !grand && (
            <div className="mt-2 font-serif italic text-[17px] text-star-2">
              {listWords(info.members.map((m) => wonderKind(m)?.label ?? m))}
            </div>
          )}
          {info?.blurb && <p className="mt-2 max-w-sm mx-auto font-serif text-[15px] text-star-3">{info.blurb}</p>}
          <div className="mt-3 text-[16px] text-sodium tabular-nums">+{total} research, a bonus</div>
        </div>
      </div>
    </div>
  );
};
