// src/components/game/ui/TeachCard.jsx
//
// The moment a hidden system becomes known: under the spectrum, four lines
// sweep in (newly known, its name, what it gives you, its key) over a soft
// radial shade - never a box. useTeaching decides when it shows and fades.
import { Fragment } from 'react';
import { lineFor } from '../content/spectrum.js';
import { Key } from './primitives';

const CSS = `
.tc { transition: opacity 1.2s ease; }
.tc-out { opacity: 0; }
.tc-sweep { -webkit-mask-image: linear-gradient(90deg, #000 40%, rgba(0,0,0,.25) 48%, transparent 55%);
  mask-image: linear-gradient(90deg, #000 40%, rgba(0,0,0,.25) 48%, transparent 55%);
  -webkit-mask-size: 260% 100%; mask-size: 260% 100%; -webkit-mask-position: 0 0; mask-position: 0 0;
  animation: tc-sweep 1.5s cubic-bezier(.3,.6,.2,1) both; }
.tc-l2 { animation-delay: .25s; } .tc-l3 { animation-delay: .6s; } .tc-l4 { animation-delay: 1s; }
@keyframes tc-sweep {
  from { -webkit-mask-position: 100% 0; mask-position: 100% 0; opacity: 0; }
  1% { opacity: 1; }
  to { -webkit-mask-position: 0 0; mask-position: 0 0; opacity: 1; }
}
.tc-still .tc-sweep { animation: tc-fade .8s ease both; -webkit-mask-image: none; mask-image: none; }
@keyframes tc-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .tc-sweep { animation: tc-fade .8s ease both; -webkit-mask-image: none; mask-image: none; } }
`;

// `**word**` marks the words drawn in star white.
const Body = ({ text }) => text.split('**').map((part, i) => (
  <Fragment key={i}>{i % 2 ? <span className="text-star">{part}</span> : part}</Fragment>
));

export function TeachCard({ teach }) {
  const card = teach.card;
  const line = card ? lineFor(card.id) : null;
  if (!line) return null;
  return (
    <div
      key={card.id}
      className={`tc relative isolate w-[600px] max-w-[calc(100vw_-_820px)] text-center pointer-events-none ${card.out ? 'tc-out' : ''} ${teach.reduced ? 'tc-still' : ''}`}
      style={{ '--c': line.color }}
      role="status"
      data-testid="teach-card"
    >
      <style>{CSS}</style>
      <div
        className="absolute left-1/2 -translate-x-1/2 -z-10"
        style={{ top: -30, width: 760, height: 300, background: 'radial-gradient(ellipse at 50% 30%, rgba(2,2,6,.82), rgba(2,2,6,.55) 45%, transparent 72%)' }}
      />
      <div className="tc-sweep inline-flex items-center gap-[9px] font-cond font-medium text-[15px]" style={{ color: line.color }}>
        <i className="inline-block w-[2px] h-4" style={{ background: line.color, boxShadow: `0 0 8px ${line.color}` }} />
        <span>Newly known</span>
      </div>
      <h3 className="tc-sweep tc-l2 font-serif font-light text-[44px] leading-[1.1] text-star mt-1.5 mb-2">{line.name}</h3>
      <div className="tc-sweep tc-l3 font-serif italic font-light text-[20px] leading-[1.45] text-star-2 max-w-[31em] mx-auto">
        <Body text={line.body} />
      </div>
      <div className="tc-sweep tc-l4 mt-3.5 inline-flex items-center font-cond font-medium text-[17px] text-star">
        <Key>{line.key}</Key>{line.act}
      </div>
    </div>
  );
}
