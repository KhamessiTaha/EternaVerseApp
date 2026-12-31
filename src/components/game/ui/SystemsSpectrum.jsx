// src/components/game/ui/SystemsSpectrum.jsx
//
// The spectrum of what you know: twelve spectral lines, one per system. Lit
// lines are systems you know (click to open); dark lines are notches with a
// "?" (click and the Curator answers with a riddle). First in the HUD's
// top-centre column. Only the lines take the pointer.
import { useEffect, useRef, useState } from 'react';
import { SPECTRUM } from '../content/spectrum.js';
import { MENU_GROUPS } from './pauseCopy.js';
import { Key } from './primitives';

const DESCRIPTION = Object.fromEntries(MENU_GROUPS.flatMap((g) => g.entries).map((e) => [e.id, e.description]));

const CSS = `
.ts-continuum { position: absolute; inset: 0; border-radius: 3px; opacity: .62;
  background: linear-gradient(90deg, #5a3fd8, #4f7dff 12%, #4fc7ff 27%, #6fe0b0 41%, #e7ea7a 56%, #ffb45a 71%, #ff5a4a 87%, #8a2230);
  box-shadow: 0 0 22px rgba(160,170,255,.12); }
.ts-continuum::after { content: ""; position: absolute; inset: 0; border-radius: 3px;
  background: linear-gradient(180deg, rgba(2,2,6,.45), transparent 35%, transparent 65%, rgba(2,2,6,.45)); }
.ts-ln { position: absolute; top: 0; height: 20px; width: 20px; margin-left: -10px; padding: 0; background: none; border: 0; cursor: help; pointer-events: auto; }
.ts-ln:focus-visible { outline: 1px solid rgba(238,232,218,.6); outline-offset: 10px; border-radius: 3px; }
.ts-ln::before { content: ""; position: absolute; left: 50%; transform: translateX(-50%); }
.ts-dark::before { top: -1px; bottom: -1px; width: 7px; background: #020206; border-radius: 1px;
  box-shadow: 0 0 2px 1px rgba(2,2,6,.9), 0 0 0 1px rgba(238,232,218,.07); }
.ts-dark::after { content: ""; position: absolute; left: 50%; top: -9px; bottom: -9px; width: 1px; transform: translateX(-50%);
  background: linear-gradient(180deg, rgba(238,232,218,.28) 0 9px, transparent 9px calc(100% - 9px), rgba(238,232,218,.28) calc(100% - 9px)); }
.ts-pending::before { animation: ts-pend 1.3s ease-in-out infinite; }
.ts-pending::after { animation: ts-pend-ghost 1.3s ease-in-out infinite; }
@keyframes ts-pend { 50% { background: #15161c; box-shadow: 0 0 0 1px rgba(238,232,218,.7), 0 0 14px 4px var(--c), 0 0 30px 6px var(--c); } }
@keyframes ts-pend-ghost { 50% { background: linear-gradient(180deg, var(--c) 0 9px, transparent 9px calc(100% - 9px), var(--c) calc(100% - 9px)); } }
.ts-lit { cursor: pointer; }
.ts-lit::before { top: -9px; bottom: -9px; width: 2px; background: var(--c); box-shadow: 0 0 6px var(--c), 0 0 16px var(--c); }
.ts-igniting::before { animation: ts-ignite 1.6s cubic-bezier(.2,.7,.2,1) both; }
@keyframes ts-ignite {
  0% { width: 4px; top: 0; bottom: 0; background: #020206; box-shadow: none; }
  12% { width: 12px; top: -26px; bottom: -26px; background: #fff; box-shadow: 0 0 18px 6px #fff, 0 0 60px 14px var(--c); }
  100% { width: 2px; top: -9px; bottom: -9px; background: var(--c); box-shadow: 0 0 6px var(--c), 0 0 16px var(--c); }
}
.ts-key { position: absolute; top: 33px; left: 50%; transform: translateX(-50%); }
.ts-lit .ts-key { transition: opacity .6s .6s; }
.ts-whole::after { content: ""; position: absolute; top: -14px; bottom: -14px; width: 90px; left: -90px; pointer-events: none;
  background: radial-gradient(ellipse at center, rgba(255,255,255,.7), rgba(255,255,255,0) 70%); mix-blend-mode: screen;
  animation: ts-run 2.6s ease-in-out forwards; }
@keyframes ts-run { 85% { opacity: 1; } to { left: calc(100% - 90px); opacity: 0; } }
.ts-flick { animation: ts-flick .9s ease-out; }
@keyframes ts-flick { 0% { color: #fff; text-shadow: 0 0 12px #fff; } }
@media (prefers-reduced-motion: reduce) {
  .ts-pending::before, .ts-pending::after, .ts-igniting::before, .ts-flick { animation: none; }
}
`;

const lineState = (teach, id) => {
  if (teach.lit.has(id)) return teach.igniting === id ? 'ts-lit ts-igniting' : 'ts-lit';
  return teach.pending.has(id) || teach.pulse === id ? 'ts-dark ts-pending' : 'ts-dark';
};

export function SystemsSpectrum({ teach }) {
  const [tip, setTip] = useState(null);
  const [flick, setFlick] = useState(false);
  const prevCount = useRef(teach.count);
  useEffect(() => {
    if (prevCount.current === teach.count) return;
    prevCount.current = teach.count;
    setFlick(false);
    const raf = requestAnimationFrame(() => setFlick(true));
    return () => cancelAnimationFrame(raf);
  }, [teach.count]);

  const tipLine = tip ? SPECTRUM.find((l) => l.id === tip) : null;
  const tipLit = tipLine && teach.lit.has(tipLine.id);

  return (
    <div className="relative w-[min(540px,calc(100vw_-_820px))] min-w-[300px] select-none" data-testid="systems-spectrum">
      <style>{CSS}</style>
      <div ref={teach.registerBand} className={`relative h-5 mt-2.5 ${teach.whole ? 'ts-whole' : ''}`}>
        <div className="ts-continuum" />
        {SPECTRUM.map((l) => {
          const isLit = teach.lit.has(l.id);
          return (
            <button
              key={l.id}
              type="button"
              ref={(el) => teach.registerSlot(l.id, el)}
              className={`ts-ln ${lineState(teach, l.id)}`}
              style={{ left: `${l.x * 100}%`, '--c': l.color }}
              aria-label={isLit ? `${l.name}, open with ${l.key}` : 'A dark line, not yet known'}
              onMouseEnter={() => setTip(l.id)}
              onMouseLeave={() => setTip((t) => (t === l.id ? null : t))}
              onFocus={() => setTip(l.id)}
              onBlur={() => setTip((t) => (t === l.id ? null : t))}
              // A click must not leave it focused: Space (the ability) would press it again.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => teach.onLineClick(l.id)}
            >
              <span className={`ts-key font-cond font-medium text-[13px] text-star-3 ${isLit ? '' : 'opacity-70'}`}>
                {isLit ? l.key : '?'}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex justify-between items-baseline mt-[30px]">
        <span className="font-serif italic font-light text-[16px] text-star-2">What you know</span>
        <span className={`font-cond font-medium text-[15px] text-star-2 ${flick ? 'ts-flick' : ''}`}>{teach.count} of {SPECTRUM.length}</span>
      </div>
      {tipLine && (
        <div
          className="absolute z-10 w-[280px] -ml-[140px] text-center pointer-events-none rounded-lg px-3.5 pt-2.5 pb-3 bg-space border border-star/10 [text-shadow:none]"
          style={{ top: 56, left: `${tipLine.x * 100}%`, boxShadow: '0 8px 30px rgba(0,0,0,.6)' }}
          role="tooltip"
        >
          {tipLit ? (
            <>
              <div className="font-serif text-[19px] text-star">{tipLine.name}<Key>{tipLine.key}</Key></div>
              <div className="font-serif italic font-light text-[16px] leading-[1.35] text-star-2 mt-0.5">{DESCRIPTION[tipLine.panel]}</div>
              <div className="font-cond text-[14px] text-star-3 mt-1">Click to open</div>
            </>
          ) : (
            <>
              <div className="font-serif text-[19px] text-star">Not yet known</div>
              <div className="font-serif italic font-light text-[16px] leading-[1.35] text-star-2 mt-0.5">{tipLine.riddle}</div>
              <div className="font-cond text-[14px] text-star-3 mt-1">Click, or ask the Curator</div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
