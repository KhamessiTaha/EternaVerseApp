// src/components/game/ui/MaterialsPanel.jsx
//
// What this universe has forged, and what it hasn't yet.
//
// The locked half is the important half. A stockpile list is inventory; a list
// that shows you the gap - gold "not yet", among the neutron-star mergers - is
// a reason to keep playing and a piece of astrophysics at the same time.
// Locked entries are shown deliberately, never hidden. Elements are grouped by
// where they come from in cosmic history (ui/matterCopy.js), and each build
// says exactly what's missing instead of greying out.
import { useState } from 'react';
import { MATERIAL_IDS, MATERIALS, isAvailable } from '../world/materials';
import { ARTIFACT_IDS, ARTIFACTS, canBuild } from '../content/artifacts';
import { Sheet, SheetRow } from './Sheet';
import { Button } from './primitives';
import { PALETTE } from './theme';
import { groupByOrigin, costLine } from './matterCopy';

// Each origin's light: primordial blue-white, stellar cream, collapse orange,
// the mergers' sodium gold, and the exotic edge in steady blue.
const TIER_COLOR = {
  0: '#cfe0ff',
  1: '#f3ecd8',
  2: '#ffb46a',
  3: PALETTE.sodium,
  4: PALETTE.sodium,
  5: PALETTE.hbeta,
};

const sentence = (label) => label.charAt(0) + label.slice(1).toLowerCase();

const Element = ({ id, held, unlocked }) => {
  const m = MATERIALS[id];
  return (
    <div
      className={`min-w-[104px] h-[46px] rounded px-2.5 py-1 grid grid-cols-[1fr_auto] content-between gap-x-3 border ${
        unlocked ? 'border-star/15' : 'border-dashed border-star/15'
      }`}
      title={`${m.label}: ${m.forgedBy}.${unlocked ? '' : ' This universe has not made any.'}`}
    >
      <span className="font-serif text-[20px] leading-none" style={{ color: unlocked ? TIER_COLOR[m.tier] : PALETTE.star3 }}>
        {m.symbol}
      </span>
      {unlocked
        ? <span className="text-[15px] font-medium tabular-nums text-star self-center">{held.toLocaleString('en-US')}</span>
        : <span className="text-[14px] text-star-3 self-center">not yet</span>}
      <span className="col-span-2 text-[13px] text-star-2 whitespace-nowrap">{sentence(m.label)}</span>
    </div>
  );
};

export const MaterialsPanel = ({ isOpen, onClose, universe, onBuild }) => {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const cs = universe?.currentState;
  const held = universe?.materials || {};
  const availableIds = MATERIAL_IDS.filter((id) => isAvailable(id, cs));
  const builtCount = (universe?.artifacts || []).length;

  const build = async (id) => {
    setBusy(id);
    setError(null);
    const res = await onBuild?.(id);
    if (res && !res.ok) setError(res.error);
    setBusy(null);
  };

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="Matter"
      closeKey="I"
      lede={`This universe has forged ${availableIds.length} of its ${MATERIAL_IDS.length} elements. The heavier ones need stars to die first, so they come later and rarer.`}
      footer={
        <p className="font-serif italic text-[14px] leading-relaxed text-star-3">
          Matter is forged by this cosmos and dies with it. What you build from it does not: a work is named in
          every universe you keep afterwards.
        </p>
      }
    >
      <div className="grid grid-cols-[150px_1fr] gap-x-5 gap-y-2 items-center mt-1">
        {groupByOrigin(MATERIAL_IDS, MATERIALS).map((g) => (
          <div key={g.label} className="contents">
            <div className="font-serif italic text-[15px] leading-tight text-star-2">{g.label}</div>
            <div className="flex flex-wrap gap-2.5">
              {g.ids.map((id) => (
                <Element key={id} id={id} held={held[id] || 0} unlocked={availableIds.includes(id)} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Build. Matter dies with its universe; what you MAKE from it does not -
          so this is the only place in the game that leaves something behind on
          purpose. */}
      <div className="h-px bg-star/10 mt-5 mb-3" />
      <h3 className="font-serif text-[24px] leading-tight text-star">
        Build here
        <span className="ml-3 font-serif text-[15px] text-star-2">
          where your ship is now; it stays when you leave.{' '}
          {builtCount === 0
            ? 'Nothing of yours stands in this universe yet.'
            : `${builtCount} of your works ${builtCount === 1 ? 'stands' : 'stand'} in this universe.`}
        </span>
      </h3>

      <div className="mt-2">
        {ARTIFACT_IDS.map((id) => {
          const a = ARTIFACTS[id];
          const afford = canBuild(held, id);
          const line = costLine(a.cost, held, availableIds);
          const label = sentence(a.label);
          return (
            <SheetRow key={id} className="grid grid-cols-[1fr_auto] gap-x-5 gap-y-1 items-center">
              <div className="text-[19px] font-medium text-star">{label}</div>
              <Button
                variant={afford.ok ? 'primary' : 'secondary'}
                disabled={!afford.ok || busy === id}
                onClick={() => build(id)}
                className="row-span-3"
              >
                {busy === id ? 'Building' : `Build ${label.toLowerCase()}`}
              </Button>
              <div className="font-serif italic text-[15px] leading-snug text-star-2">{a.blurb}</div>
              <div className="text-[14px] text-star-2">
                {line.segments.map((s, i) => (
                  <span key={i} className={s.tone === 'ok' ? 'text-star' : s.tone === 'no' ? 'text-halpha' : ''}>{s.text}</span>
                ))}
              </div>
            </SheetRow>
          );
        })}
      </div>

      {error && <p className="mt-3 text-[15px] text-halpha">{error}</p>}
    </Sheet>
  );
};

export default MaterialsPanel;
