// src/components/game/ui/EchoReveal.jsx
//
// The payoff of finding a legacy echo (world/echoes.js): a card in the middle
// of the screen, like a Wonder's, but about the player's OWN past - who they
// raised, what they built, which universe they lost. A remnant carries the
// note they wrote on it, word for word: the most personal line in the game.
// Click-through and short, so it never costs control of the ship.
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
    <div key={reveal.key} className="pointer-events-none absolute inset-x-0 top-[20%] z-30 flex justify-center">
      <style>{`
        @keyframes echo-in { 0% { opacity: 0; transform: translateY(10px); filter: blur(6px); letter-spacing: .6em }
                             100% { opacity: 1; transform: none; filter: none; letter-spacing: .35em } }
        @keyframes echo-out { 0%, 86% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
      <div
        className="text-center font-mono px-10 py-6 bg-void/75 backdrop-blur-sm border"
        style={{
          borderColor: `${hex}66`,
          boxShadow: `0 0 70px ${hex}33`,
          animation: `echo-in 1s cubic-bezier(.2,.8,.2,1), echo-out ${REVEAL_MS / 1000}s linear forwards`,
        }}
      >
        <div className="text-[10px] uppercase tracking-[0.35em]" style={{ color: hex }}>
          {kind?.kicker ?? 'Echo found'}
        </div>
        <div className="mt-2 font-sans text-[32px] leading-none text-ink" style={{ textShadow: `0 0 24px ${hex}` }}>
          {echo ? echoTitle(echo) : discovery.name}
        </div>
        {echo && (
          <div className="mt-1.5 text-[11px] tracking-[0.25em] uppercase text-ink-dim">{echoSubtitle(echo)}</div>
        )}
        {echo && (
          <p className="mt-3 max-w-md mx-auto text-[12px] leading-relaxed text-ink-dim font-sans">{echoLore(echo)}</p>
        )}
        {note && (
          <p className="mt-3 max-w-md mx-auto text-[13px] italic font-sans" style={{ color: hex }}>
            &ldquo;{note}&rdquo;
          </p>
        )}
        <div className="mt-4 flex items-center justify-center gap-4 text-[11px] tabular-nums">
          <span style={{ color: hex }}>+{discovery.research} RP</span>
          {mats && (
            <>
              <span className="text-ink-faint">·</span>
              <span className="text-ink">{mats}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
