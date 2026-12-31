// src/components/game/ui/LegacyPanel.jsx
//
// The culmination of the Chosen Species arc: shown once, when a people the
// player has shepherded reaches Type III and ascends. It honors the whole
// journey - first fire to a galaxy-spanning power - and, crucially, hands the
// mantle back: the ascended become a benefactor, and the player is invited to
// choose again. It is the game's emotional payoff AND its second-wind hook.
//
// A reveal, not a sheet: it takes the whole screen at the reveal layer (z-60),
// set in Spectral on space, with the journey's numbers as plain readings.
//
// Renders from an immortal `legacy` record (models/Universe.js LegacySchema),
// not a live civ - the civ may ascend, drift, even later fall, but the legacy
// is permanent.
import { Button } from './primitives';

const formatAge = (years) =>
  years >= 1e9 ? `${(years / 1e9).toFixed(1)} billion years` : `${Math.max(1, Math.round(years / 1e6))} million years`;

const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const LADDER = ['Type 0', 'Type I', 'Type II', 'Type III', 'Ascended'];

export const LegacyPanel = ({ legacy, onClose }) => {
  if (!legacy) return null;
  const name = legacy.designation || 'Your people';
  const nth = legacy.legacyNumber || 1;
  const stats = [
    ['Shepherded for', formatAge(legacy.shepherdedFor || 0)],
    ['Upliftings given', legacy.uplifts || 0],
    ['Worlds rescued', legacy.rescues || 0],
    ['Aggression tempered', legacy.pacifies || 0],
  ];

  return (
    <div className="fixed inset-0 z-[60] flex bg-[rgba(3,4,8,0.94)] overflow-y-auto">
      <div className="m-auto w-[90vw] max-w-[680px] text-center px-8 py-10">
        <div className="font-cond text-[16px] text-sodium mb-3">
          {nth > 1 ? `A ${ordinal(nth)} legacy` : 'A legacy, complete'}
        </div>
        <h1 className="font-serif font-light text-[clamp(40px,4vw,58px)] leading-[1.05] text-star mb-5">
          {name} has reached the heavens
        </h1>
        <p className="font-serif italic font-light text-[clamp(18px,1.4vw,21px)] leading-relaxed text-star-2 mb-7 max-w-[580px] mx-auto">
          The people you chose, that you met as primitives clinging to a single fragile world, now command the
          energy of an entire galaxy. You held their light open through every dark age. They ascend beyond your
          keeping now, and they do not forget who raised them.
        </p>

        <div className="flex flex-wrap justify-center gap-x-10 gap-y-3 mx-auto mb-5 text-left whitespace-nowrap">
          {stats.map(([label, value]) => (
            <div key={label}>
              <div className="font-cond text-[14px] text-star-2">{label}</div>
              <div className="font-serif font-light text-[24px] leading-tight tabular-nums text-sodium">{value}</div>
            </div>
          ))}
        </div>

        <div className="font-cond text-[15px] text-star-2 mb-8">
          {LADDER.map((step, i) => (
            <span key={step}>
              {i > 0 && <span className="text-star-3"> to </span>}
              <span className={i === LADDER.length - 1 ? 'text-sodium' : ''}>{step}</span>
            </span>
          ))}
        </div>

        {/* The main goal, achieved - and the eternal Warden rank it earns. */}
        {legacy.warden && (
          <div className="mb-6 max-w-[520px] mx-auto">
            <div className="font-serif text-[24px] text-star">
              The Ascension is complete. You are now <span className="text-sodium">{legacy.warden.title}</span>.
            </div>
            <div className="font-cond text-[15px] text-star-2 mt-1">
              {legacy.warden.ascensions} {legacy.warden.ascensions === 1 ? 'people' : 'peoples'} raised to the heavens
              {legacy.warden.next ? `, ${legacy.warden.next.at - legacy.warden.ascensions} more to ${legacy.warden.next.title}` : ''}
            </div>
          </div>
        )}

        <p className="font-serif text-[17px] leading-relaxed text-star-2 mb-6 max-w-[520px] mx-auto">
          The mantle is yours again. Somewhere below, another people are taking their first uncertain steps. You
          could choose them next.
        </p>

        <Button variant="primary" onClick={onClose}>Choose again</Button>
      </div>
    </div>
  );
};
