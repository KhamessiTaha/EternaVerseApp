// src/components/game/ui/SignalOverlay.jsx
//
// The Hunt's readout (systems/SignalSystem.js). Three states, smallest first:
//   - nothing in range: a dim "[E] DEEP SWEEP" so the verb is discoverable;
//   - SIGNAL DETECTED: something is out there - sweep to find out where;
//   - a reading: distance band, warmer/colder, rough compass and the cone's
//     spread, plus the target's signature (a hint at WHAT it is, never where).
// Sits directly above the telemetry bar, in normal flow with it, so it can
// never overlap the streak, the surge alarm or the situation banner up top.

const TREND = {
  warmer: { color: '#f5cf7a', text: 'WARMER', glyph: '▲' },
  colder: { color: '#5b8dd9', text: 'COLDER', glyph: '▼' },
  steady: { color: '#4ec9e0', text: 'HOLDING', glyph: '●' },
  new: { color: '#4ec9e0', text: 'NEW SIGNAL', glyph: '◆' },
};

const BAND_FILL = { faint: 1, clear: 2, strong: 3, locked: 4 };

const CooldownBar = ({ cooldown, color }) => (
  <div className="h-[2px] w-full bg-line/60 overflow-hidden rounded-full mt-1.5">
    <div
      className="h-full rounded-full transition-[width] duration-100 ease-linear"
      style={{ width: `${(1 - cooldown) * 100}%`, backgroundColor: color }}
    />
  </div>
);

// The nearest rumour (systems/RumourSystem.js): a bearing to its CIRCLE, not
// to the Wonder - inside it, the sweep takes over.
const LeadLine = ({ lead }) => (
  <div className="pointer-events-none font-mono text-[10px] tracking-[0.2em] uppercase px-3 py-1 border border-accent/30 bg-void-raised/70 tabular-nums">
    <span className="text-accent">◇ Lead{lead.count > 1 ? ` 1/${lead.count}` : ''}</span>
    <span className="text-ink-faint"> · </span>
    {lead.inside
      ? <span className="text-ink">You&apos;re in the area — <span className="text-accent">[E]</span> sweep</span>
      : <span className="text-ink-dim">{lead.compass} · {lead.sectors} sectors</span>}
  </div>
);

// The nearest legacy echo (systems/EchoSystem.js) - something from one of your
// own past universes. Same idea as a lead, in the echo's own colour.
const EchoLine = ({ echo }) => (
  <div
    className="pointer-events-none font-mono text-[10px] tracking-[0.2em] uppercase px-3 py-1 border bg-void-raised/70 tabular-nums"
    style={{ borderColor: `${echo.color}55` }}
  >
    <span style={{ color: echo.color }}>✦ Echo{echo.count > 1 ? ` 1/${echo.count}` : ''}</span>
    <span className="text-ink-faint"> · </span>
    {echo.inside
      ? <span className="text-ink">It&apos;s close — <span style={{ color: echo.color }}>[E]</span> sweep</span>
      : <span className="text-ink-dim">{echo.compass} · {echo.sectors} sectors</span>}
  </div>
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
    const color = reading.color ?? (locked ? '#dfa73f' : t.color);
    const bars = BAND_FILL[reading.band] ?? 1;
    return (
      <div
        className="pointer-events-none font-mono bg-void-raised/80 backdrop-blur-sm border px-3 py-2 min-w-[260px]"
        style={{ borderColor: `${color}66`, animation: 'toast-in 0.2s ease-out' }}
      >
        <div className="flex items-center justify-between gap-4 text-[9px] tracking-[0.25em] uppercase">
          <span style={{ color }}>
            {locked ? 'Signal locked' : 'Deep sweep'}{reading.echo ? ' · echo' : ''}
          </span>
          <span className="flex items-end gap-[2px]" aria-label={`signal strength ${bars} of 4`}>
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="w-[3px] rounded-[1px]"
                style={{ height: 3 + i * 2, backgroundColor: i <= bars ? color : '#2c3560' }}
              />
            ))}
          </span>
        </div>
        <div className="mt-1 flex items-baseline gap-3 text-[12px] tabular-nums">
          <span className="text-ink">{reading.bandLabel}</span>
          {!locked && (
            <span className="text-ink-dim">
              {reading.compass} <span className="text-ink-faint">±{reading.coneDeg}°</span>
            </span>
          )}
          <span className="ml-auto text-[10px] tracking-wider" style={{ color: t.color }}>
            {t.glyph} {t.text}
          </span>
        </div>
        {reading.signature && (
          <div className="mt-1 text-[10px] text-ink-faint italic leading-snug max-w-[300px]">
            {reading.signature}
          </div>
        )}
        {cooldown > 0 && <CooldownBar cooldown={cooldown} color={color} />}
      </div>
    );
  }

  if (quiet) {
    return (
      <div className="pointer-events-none font-mono text-[10px] tracking-[0.25em] uppercase text-ink-faint px-3 py-1">
        No signal in range
        {cooldown > 0 && <CooldownBar cooldown={cooldown} color="#565a72" />}
      </div>
    );
  }

  if (detected) {
    return (
      <div
        className="pointer-events-none font-mono text-[10px] tracking-[0.25em] uppercase px-3 py-1.5 border border-[#4ec9e0]/40 bg-void-raised/70"
        style={{ color: '#4ec9e0', animation: 'signal-breathe 1.8s ease-in-out infinite' }}
      >
        <style>{`@keyframes signal-breathe { 0%,100% { opacity: .55 } 50% { opacity: 1 } }`}</style>
        ◆ Signal detected · <span className="text-ink">[E]</span> sweep
        {cooldown > 0 && <CooldownBar cooldown={cooldown} color="#4ec9e0" />}
      </div>
    );
  }

  return (
    <div className="pointer-events-none font-mono text-[9px] tracking-[0.25em] uppercase text-ink-faint/70 px-3 py-1">
      [E] Deep sweep
    </div>
  );
};
