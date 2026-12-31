// src/components/game/ui/EchoReveal.jsx
//
// The payoff of finding a legacy echo (world/echoes.js): the middle of the
// screen, like a Wonder's, but about the player's OWN past - who they raised,
// what they built, which universe they lost. A remnant carries the note they
// wrote on it, word for word: the most personal line in the game.
// Click-through and short, so it never costs control of the ship.
//
// Spectral lines: no card. The title is set in Spectral over a soft shade,
// lit in the echo's own colour; the note is the one italic quote.
import { useEffect, useState } from 'react';
import {
  echoKind, echoHex, echoTitle, echoSubtitle, echoLore, materialsText, ECHO_REVEAL_MS as REVEAL_MS,
} from '../world/echoes';

export const EchoReveal = ({ reveal }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!reveal) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), REVEAL_MS);
    return () => clearTimeout(t);
  }, [reveal]);

  if (!reveal || !visible) return null;
  const { discovery, echo } = reveal;
  const kindId = echo?.kind ?? discovery.objectClass;
  const kind = echoKind(kindId);
  const hex = echoHex(kindId);
  const note = echo?.kind === 'remnant' ? echo.source?.note : null;
  const mats = materialsText(echo?.materials);

  return (
    <div key={reveal.key} className="hud-text pointer-events-none absolute inset-x-0 top-[20%] z-30 flex justify-center">
      <style>{`
        @keyframes echo-in { 0% { opacity: 0; transform: translateY(10px); filter: blur(6px) }
                             100% { opacity: 1; transform: none; filter: none } }
        @keyframes echo-out { 0%, 86% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
      <div
        className="relative text-center px-10"
        style={{ animation: `echo-in 1s cubic-bezier(.2,.8,.2,1), echo-out ${REVEAL_MS / 1000}s linear forwards` }}
      >
        <div className="hud-shade" style={{ left: '50%', top: '50%', width: 820, height: 460, transform: 'translate(-50%,-50%)' }} />
        <div className="relative">
          <div className="text-[15px]" style={{ color: hex }}>{kind?.kicker ?? 'Echo found'}</div>
          <div className="mt-2 font-serif font-light text-[52px] leading-none text-star" style={{ textShadow: `0 0 28px ${hex}, 0 1px 2px rgba(0,0,0,.9)` }}>
            {echo ? echoTitle(echo) : discovery.name}
          </div>
          {echo && <div className="mt-2 text-[15px] text-star-2">{echoSubtitle(echo)}</div>}
          {echo && (
            <p className="mt-3 max-w-md mx-auto font-serif text-[16px] leading-relaxed text-star-2">{echoLore(echo)}</p>
          )}
          {note && (
            <p className="mt-3 max-w-md mx-auto font-serif italic text-[19px]" style={{ color: hex }}>
              &ldquo;{note}&rdquo;
            </p>
          )}
          <div className="mt-4 flex items-baseline justify-center gap-6 text-[15px] tabular-nums">
            <span className="text-sodium">+{discovery.research} research</span>
            {mats && <span className="text-star">{mats}</span>}
          </div>
        </div>
      </div>
    </div>
  );
};
