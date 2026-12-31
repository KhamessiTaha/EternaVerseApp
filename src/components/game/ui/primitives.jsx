// src/components/game/ui/primitives.jsx
//
// Spectral lines building blocks for the in-game UI. Readings are Barlow
// Semi Condensed, names and headings Spectral; nothing under 13px, no caps.
import { spectrumPosition, spectrumColor } from './theme';

// Colour words: the new meanings, plus the legacy keys callers still pass.
const BG = {
  star: 'bg-star', hbeta: 'bg-hbeta', halpha: 'bg-halpha', oiii: 'bg-oiii', sodium: 'bg-sodium', curator: 'bg-curator',
  accent: 'bg-sodium', good: 'bg-oiii', warn: 'bg-sodium', critical: 'bg-halpha',
};
const TEXT = {
  star: 'text-star', hbeta: 'text-hbeta', halpha: 'text-halpha', oiii: 'text-oiii', sodium: 'text-sodium', curator: 'text-curator',
  accent: 'text-sodium', good: 'text-oiii', warn: 'text-sodium', critical: 'text-halpha',
};

export const StatLine = ({ label, value, valueClass = '' }) => (
  <div className="flex justify-between items-baseline gap-4 py-[3px] text-[15px] leading-snug">
    <span className="text-star-2">{label}</span>
    <span className={`font-medium tabular-nums text-star text-right ${valueClass}`}>{value}</span>
  </div>
);

// A flat gauge for the few things that aren't spectra (ascension and the like).
export const Meter = ({ label, value, color = 'star' }) => {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="mb-2 last:mb-0">
      <div className="flex justify-between text-[14px] mb-1">
        <span className="text-star-2">{label}</span>
        <span className="tabular-nums text-star">{pct.toFixed(0)}%</span>
      </div>
      <div className="h-[3px] bg-hair-bright relative rounded-[1px]">
        <div className={`absolute inset-y-0 left-0 rounded-[1px] ${BG[color] || BG.star}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

// Fixed absorption lines, so every spectrum reads as the same instrument.
const ABSORPTION = [0.09, 0.31, 0.33, 0.57, 0.76];

// The signature instrument: a faint continuum with one bright emission line.
// value in [0,1]: steady sits blue on the left, torn red on the right.
export const SpectrumMeter = ({ label, value, readout, ends, ceiling }) => {
  const pos = spectrumPosition(value);
  const color = spectrumColor(pos);
  return (
    <div className="w-[270px]">
      <div className="flex justify-between text-[15px] mb-2">
        <span className="text-star-2">{label}</span>
        <span className="tabular-nums text-star">{readout}</span>
      </div>
      <div className="relative h-2 rounded-[1px]">
        <div
          className="absolute inset-0 rounded-[1px] opacity-60"
          style={{ background: 'linear-gradient(90deg, #5d7bff, #8fd0ff 22%, #eef2b0 48%, #ffb45a 72%, #ff4545)' }}
        />
        {ABSORPTION.map((p) => (
          <i key={p} className="absolute top-0 bottom-0 w-px bg-black/75" style={{ left: `${p * 100}%` }} />
        ))}
        {typeof ceiling === 'number' && ceiling < 0.995 && (
          <i
            className="absolute -top-1 w-px h-4 bg-star-3"
            style={{ left: `${spectrumPosition(ceiling) * 100}%` }}
            title={`Ceiling ${Math.round(ceiling * 100)}%: cosmic health caps recovery`}
          />
        )}
        <div
          className="absolute -top-1.5 h-5 w-[2px] rounded-[1px]"
          style={{ left: `calc(${pos * 100}% - 1px)`, background: color, boxShadow: `0 0 10px 2px ${color}` }}
        />
      </div>
      {ends && (
        <div className="flex justify-between text-[13px] text-star-3 mt-1">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      )}
    </div>
  );
};

// Hull, boost, heat and the travel clock: short bars, filled from the left.
export const Segments = ({ count = 10, filled = 0, color = 'star', pulse = false, width = 7, height = 14 }) => (
  <div className="flex gap-[3px] items-end">
    {Array.from({ length: count }).map((_, i) => (
      <i
        key={i}
        className={`block rounded-[1px] ${i < filled ? BG[color] || BG.star : 'bg-star/15'} ${pulse ? 'animate-pulse' : ''}`}
        style={{ width, height }}
      />
    ))}
  </div>
);

// Plain coloured words; the old bordered pill is gone.
export const StatusPill = ({ label, color = 'oiii' }) => (
  <span className={`text-[14px] ${TEXT[color] || TEXT.oiii}`}>{label}</span>
);

export const SectionTitle = ({ children }) => (
  <h3 className="font-serif text-[21px] font-normal text-star mb-2 leading-tight">{children}</h3>
);

export const Key = ({ children }) => (
  <span className="inline-block min-w-[22px] px-1.5 text-center font-cond font-medium text-[13px] leading-[18px] text-star border border-star/40 border-b-2 rounded align-[1px] mx-1 [text-shadow:none]">
    {children}
  </span>
);

const BUTTON = {
  primary: 'px-4 bg-star text-space border border-star hover:bg-star/90',
  secondary: 'px-4 border border-star/35 text-star hover:border-star/70',
  quiet: 'border border-transparent text-star-2 hover:text-star px-0',
};

export const Button = ({ variant = 'secondary', className = '', children, ...props }) => (
  <button
    type="button"
    className={`inline-flex items-center justify-center gap-2 font-cond font-medium text-[16px] py-2 rounded transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${BUTTON[variant] || BUTTON.secondary} ${className}`}
    {...props}
  >
    {children}
  </button>
);

const iconProps = { viewBox: '0 0 16 16', className: 'w-[13px] h-[13px] stroke-star-2 fill-none shrink-0', strokeWidth: 1.3 };

export const icons = {
  structures: (
    <svg {...iconProps}>
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  ),
  vitals: (
    <svg {...iconProps}>
      <path d="M8 2v3M8 11v3M2 8h3M11 8h3" />
      <circle cx="8" cy="8" r="3" />
    </svg>
  ),
  life: (
    <svg {...iconProps}>
      <path d="M8 2c-3 3-3 9 0 12 3-3 3-9 0-12z" />
    </svg>
  ),
  mission: (
    <svg {...iconProps}>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 5v3l2 2" />
    </svg>
  ),
  map: (
    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 stroke-current fill-none" strokeWidth="1.3">
      <path d="M2 4l4-1.5 4 1.5 4-1.5v9.5l-4 1.5-4-1.5-4 1.5V4z" />
      <path d="M6 2.5v9.5M10 4v9.5" />
    </svg>
  ),
};
