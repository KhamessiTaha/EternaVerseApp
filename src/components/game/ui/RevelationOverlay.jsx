// src/components/game/ui/RevelationOverlay.jsx
//
// The summit payoff: a full-bleed authored sequence that names what the presence
// in the vessel IS. Plays REVELATIONS[selfId].lines one at a time, then onDone.
// Spectral lines: the title in Spectral light, each line in the Curator's
// italic, on plain space. Timings are unchanged.
import { useEffect, useState } from 'react';
import { REVELATIONS } from '../content/revelations';
import { Button } from './primitives';

export const RevelationOverlay = ({ selfId, onDone }) => {
  const rev = selfId ? REVELATIONS[selfId] : null;
  const [line, setLine] = useState(0);

  useEffect(() => { setLine(0); }, [selfId]);

  useEffect(() => {
    if (!rev) return;
    if (line >= rev.lines.length) {
      const t = setTimeout(onDone, 3200);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setLine((l) => l + 1), 5200);
    return () => clearTimeout(t);
  }, [rev, line, onDone]);

  if (!rev) return null;
  const done = line >= rev.lines.length;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-space px-6 text-center text-star">
      <div className="text-[15px] text-star-3 mb-4">You remember what you are</div>
      <h1 className="font-serif font-light text-[64px] leading-none text-sodium mb-10">{rev.title}</h1>
      <p
        key={line}
        className="font-serif italic font-light text-[24px] text-star-2 max-w-2xl leading-relaxed min-h-[5rem]"
        style={{ animation: 'fadeIn 1.2s ease-out' }}
      >
        {done ? '' : rev.lines[line]}
      </p>
      <Button variant={done ? 'secondary' : 'quiet'} onClick={onDone} className="mt-10">
        {done ? 'Continue' : 'Skip'}
      </Button>
    </div>
  );
};
