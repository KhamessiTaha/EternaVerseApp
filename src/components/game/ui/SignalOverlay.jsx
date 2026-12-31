// src/components/game/ui/SignalOverlay.jsx
//
// The Hunt's readout (systems/SignalSystem.js). Three states, smallest first:
//   - nothing in range: a dim "Deep sweep [E]" so the verb is discoverable;
//   - signal detected: something is out there - sweep to find out where;
//   - a reading: distance band, warmer/colder, rough compass and the cone's
//     spread, plus the target's signature (a hint at WHAT it is, never where).
// Sits directly above the telemetry, in normal flow with it, so it can never
// overlap the streak, the surge alarm or the situation banner up top.
import { PALETTE } from './theme';
import { Key } from './primitives';

const TREND = {
  warmer: { color: PALETTE.sodium, text: 'warmer' },
  colder: { color: PALETTE.hbeta, text: 'colder' },
  steady: { color: PALETTE.star2, text: 'holding' },
  new: { color: PALETTE.hbeta, text: 'new signal' },
};

const BAND_FILL = { faint: 1, clear: 2, strong: 3, locked: 4 };

const CooldownBar = ({ cooldown, color }) => (
  <div className="h-[2px] w-full bg-star/15 overflow-hidden mt-1.5">
    <div
      className="h-full transition-[width] duration-100 ease-linear"
      style={{ width: `${(1 - cooldown) * 100}%`, backgroundColor: color }}
    />
  </div>
);

const Line = ({ children }) => (
  <div className="pointer-events-none font-cond text-[15px] tabular-nums text-center">{children}</div>
);

// The nearest rumour (systems/RumourSystem.js): a bearing to its CIRCLE, not
// to the Wonder - inside it, the sweep takes over.
const LeadLine = ({ lead }) => (
  <Line>
    <span className="text-sodium font-medium">Lead{lead.count > 1 ? `, 1 of ${lead.count}` : ''}</span>
    {lead.inside
      ? <span className="text-star">, you&apos;re in the area. Sweep<Key>E</Key></span>
      : <span className="text-star-2">, {lead.compass}, {lead.sectors} sectors</span>}
  </Line>
);

// The nearest legacy echo (systems/EchoSystem.js) - something from one of your
// own past universes. Same idea as a lead, in the echo's own colour.
const EchoLine = ({ echo }) => (
  <Line>
    <span className="font-medium" style={{ color: echo.color }}>Echo{echo.count > 1 ? `, 1 of ${echo.count}` : ''}</span>
    {echo.inside
      ? <span className="text-star">, it&apos;s close. Sweep<Key>E</Key></span>
      : <span className="text-star-2">, {echo.compass}, {echo.sectors} sectors</span>}
  </Line>
);

export const SignalOverlay = ({ signal, lead, echo }) => {
  const body = <SignalBody signal={signal} />;
  if (!signal || (!lead && !echo)) return body;
  return (
    <>
      {echo && <EchoLine echo={echo} />}
      {lead && <LeadLine lead={lead} />}
      {body}
    </>
  );
};

const SignalBody = ({ signal }) => {
  if (!signal) return null;
  const { detected, cooldown, quiet, reading } = signal;

  if (reading) {
    const t = TREND[reading.trend] ?? TREND.new;
    const locked = reading.band === 'locked';
    const color = reading.color ?? (locked ? PALETTE.sodium : PALETTE.hbeta);
    const bars = BAND_FILL[reading.band] ?? 1;
    return (
      <div
        className="pointer-events-none font-cond min-w-[300px] max-w-[440px]"
        style={{ animation: 'toast-in 0.2s ease-out' }}
      >
        <div className="flex items-center justify-between gap-4 text-[15px]">
          <span className="font-medium" style={{ color }}>
            {locked ? 'Signal locked' : 'Deep sweep'}{reading.echo ? ', an echo' : ''}
          </span>
          <span className="flex items-end gap-[3px]" aria-label={`signal strength ${bars} of 4`}>
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={`w-[3px] ${i <= bars ? '' : 'bg-star/15'}`}
                style={{ height: 4 + i * 3, backgroundColor: i <= bars ? color : undefined }}
              />
            ))}
          </span>
        </div>
        <div className="mt-0.5 flex items-baseline gap-3 text-[16px] tabular-nums">
          <span className="text-star">{reading.bandLabel}</span>
          {!locked && (
            <span className="text-star-2">
              {reading.compass} <span className="text-star-3">±{reading.coneDeg}°</span>
            </span>
          )}
          <span className="ml-auto text-[15px]" style={{ color: t.color }}>{t.text}</span>
        </div>
        {reading.signature && (
          <div className="mt-1 font-serif italic text-[15px] text-star-2 leading-snug">{reading.signature}</div>
        )}
        {cooldown > 0 && <CooldownBar cooldown={cooldown} color={color} />}
      </div>
    );
  }

  if (quiet) {
    return (
      <div className="pointer-events-none font-cond text-[14px] text-star-3 text-center min-w-[200px]">
        No signal in range
        {cooldown > 0 && <CooldownBar cooldown={cooldown} color={PALETTE.star3} />}
      </div>
    );
  }

  if (detected) {
    return (
      <div
        className="pointer-events-none font-cond text-[15px] text-center min-w-[220px]"
        style={{ animation: 'signal-breathe 1.8s ease-in-out infinite' }}
      >
        <style>{`@keyframes signal-breathe { 0%,100% { opacity: .6 } 50% { opacity: 1 } }`}</style>
        <span className="text-hbeta font-medium">Signal detected</span>
        <span className="text-star">, sweep<Key>E</Key></span>
        {cooldown > 0 && <CooldownBar cooldown={cooldown} color={PALETTE.hbeta} />}
      </div>
    );
  }

  return (
    <div className="pointer-events-none font-cond text-[14px] text-star-3 text-center">
      Deep sweep<Key>E</Key>
    </div>
  );
};
