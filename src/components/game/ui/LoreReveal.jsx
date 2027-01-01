// src/components/game/ui/LoreReveal.jsx
//
// What a lore object taught you, in the middle of the screen for a few
// seconds (like a Wonder's or an echo's reveal): a comet's ices as an
// absorption spectrum, what a dying star forged, or the ship you just came
// back from. Click-through, so it never costs control of the ship. The full
// text lives in the Codex's Lore tab.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
import { useEffect, useState } from 'react';
import { moleculeById } from '../content/cometChemistry';
import { FORGED } from '../content/forge';
import { PALETTE } from './theme';

const SHOW_MS = { sample: 8000, forge: 9000, derelict: 10000 };

// The spectrum strip: a smear of colour with dark absorption lines where each
// molecule in the sample drinks its light.
const Spectrum = ({ molecules }) => (
  <div
    className="relative mx-auto mt-4 h-[18px] w-[440px]"
    style={{ background: `linear-gradient(90deg, ${PALETTE.hbeta}, ${PALETTE.oiii} 35%, ${PALETTE.sodium} 65%, ${PALETTE.halpha})`, opacity: 0.85 }}
  >
    {molecules.flatMap((id) => (moleculeById(id)?.lines ?? []).map((x) => (
      <div key={`${id}:${x}`} className="absolute inset-y-0 w-[2px] bg-black" style={{ left: `${x * 100}%` }} />
    )))}
  </div>
);

const Sample = ({ reveal }) => {
  const { molecules, fresh = [], progress, completedNow } = reveal;
  const newest = [...fresh].reverse().map(moleculeById).find(Boolean) ?? moleculeById(molecules.at(-1));
  return (
    <>
      <div className="text-[15px] text-oiii">Comet sample</div>
      <div className="mt-3 flex items-end justify-center gap-8">
        {molecules.map((id) => {
          const m = moleculeById(id);
          if (!m) return null;
          return (
            <div key={id} className="text-center">
              <div className="font-serif font-light text-[34px] leading-none text-star" style={{ textShadow: `0 0 22px ${PALETTE.oiii}` }}>{m.formula}</div>
              <div className="mt-1 text-[14px] text-star-2">
                {m.name}{fresh.includes(id) && <span className="ml-2 text-sodium">new</span>}
              </div>
            </div>
          );
        })}
      </div>
      <Spectrum molecules={molecules} />
      {newest && <p className="mt-4 max-w-md mx-auto font-serif italic text-[17px] text-star-2">{newest.lore}</p>}
      {progress && (
        <div className={`mt-3 text-[15px] tabular-nums ${completedNow ? 'text-sodium' : 'text-star-2'}`}>
          {completedNow
            ? 'All six ingredients of life. The Life Comet carries exactly this.'
            : `Ingredients of life: ${progress.have} of ${progress.of}`}
        </div>
      )}
    </>
  );
};

const Forge = ({ reveal }) => (
  <>
    <div className="text-[15px] text-sodium">Supernova captured</div>
    <div className="mt-2 font-serif font-light text-[44px] leading-none text-star" style={{ textShadow: `0 0 26px ${PALETTE.sodium}` }}>
      {FORGED.title}
    </div>
    <div className="mt-4 flex justify-center gap-7">
      {FORGED.elements.map((e) => (
        <div key={e.symbol} className="w-[88px] text-center">
          <div className="font-serif text-[30px] leading-none text-star">{e.symbol}</div>
          <div className={`mt-1 text-[14px] ${reveal.fresh?.includes(e.symbol) ? 'text-sodium' : 'text-star-2'}`}>{e.name}</div>
          <div className="mt-1 text-[13px] leading-snug text-star-3">{e.where}</div>
        </div>
      ))}
    </div>
    <p className="mt-4 max-w-md mx-auto font-serif italic text-[17px] text-star-2">{FORGED.lede}</p>
    <div className="mt-1 text-[14px] text-star-3">{FORGED.gold}</div>
  </>
);

const Derelict = ({ reveal }) => {
  const { shipName, people, era, logs = [], blackBox, crates } = reveal;
  const quote = blackBox?.text ?? logs.at(-1)?.text;
  return (
    <>
      <div className="text-[15px] text-star-2">Back from the wreck of</div>
      <div className="mt-2 font-serif font-light text-[48px] leading-none text-star" style={{ textShadow: `0 0 26px ${blackBox ? PALETTE.halpha : PALETTE.star2}` }}>
        {shipName}
      </div>
      <div className="mt-2 text-[15px] text-star-2">A ship of {people}. {era}.</div>
      {quote && (
        <p className="mt-4 max-w-lg mx-auto font-serif italic text-[18px]" style={{ color: blackBox ? PALETTE.halpha : PALETTE.star }}>
          &ldquo;{quote}&rdquo;
        </p>
      )}
      <div className="mt-4 flex items-baseline justify-center gap-6 text-[15px] tabular-nums">
        <span className="text-oiii">{logs.length} of 3 logs</span>
        <span className="text-sodium">{crates} {crates === 1 ? 'crate' : 'crates'} of salvage</span>
        {blackBox && <span className="text-halpha">Black box: a new lead</span>}
      </div>
      {(logs.length > 0 || blackBox) && <div className="mt-2 text-[14px] text-star-3">Kept in the Codex, under Lore</div>}
    </>
  );
};

export const LoreReveal = ({ reveal }) => {
  const [visible, setVisible] = useState(false);
  const ms = SHOW_MS[reveal?.kind] ?? 8000;

  useEffect(() => {
    if (!reveal) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), ms);
    return () => clearTimeout(t);
  }, [reveal, ms]);

  if (!reveal || !visible) return null;
  const Body = reveal.kind === 'sample' ? Sample : reveal.kind === 'forge' ? Forge : reveal.kind === 'derelict' ? Derelict : null;
  if (!Body) return null;

  return (
    <div key={reveal.key} className="hud-text pointer-events-none absolute inset-x-0 top-[18%] z-30 flex justify-center">
      <style>{`
        @keyframes lore-in { 0% { opacity: 0; transform: translateY(10px); filter: blur(6px) }
                             100% { opacity: 1; transform: none; filter: none } }
        @keyframes lore-out { 0%, 88% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
      <div
        className="relative text-center px-10"
        style={{ animation: `lore-in 1s cubic-bezier(.2,.8,.2,1), lore-out ${ms / 1000}s linear forwards` }}
      >
        <div className="hud-shade" style={{ left: '50%', top: '50%', width: 900, height: 480, transform: 'translate(-50%,-50%)' }} />
        <div className="relative">
          <Body reveal={reveal} />
        </div>
      </div>
    </div>
  );
};
