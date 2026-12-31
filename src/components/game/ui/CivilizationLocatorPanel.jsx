// src/components/game/ui/CivilizationLocatorPanel.jsx
//
// The Locator ([B]): the answer to "I can't find any civilizations." Contact
// is a core mechanic, but a civ lives at the cosmic scale its Kardashev type
// dictates - a Type 0 is two descents down inside one specific star system, and
// effectively unfindable by wandering. This lists every living civ and, on
// "Guide me", plants a cross-scale waypoint (WaypointSystem) that arrows the
// player straight to it, one descent at a time.
import { useMemo, useState } from 'react';
import { civDesignation, civAttitude } from '../utils';
import { civScale, civInDistress } from '../world/civPlacement.js';
import { civUnderSiege } from '../combat/fleetModel.js';
import { Sheet } from './Sheet';
import { Button, Key } from './primitives';

// Filters mirror the buckets a player thinks in. "Under siege" comes first
// because it is the only one with a clock on it - those worlds can die while
// you read the list.
const FILTERS = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'siege', label: 'Under siege', match: (c, ctx) => !!ctx.siegeOf(c) },
  { id: 'distress', label: 'In distress', match: (c) => civInDistress(c) },
  { id: 'friendly', label: 'Friendly', match: (c) => ['worship', 'friendly'].includes(civAttitude(c)) },
  { id: 'neutral', label: 'Neutral', match: (c) => civAttitude(c) === 'neutral' },
  { id: 'wary', label: 'Wary', match: (c) => civAttitude(c) === 'wary' },
  { id: 'hostile', label: 'Hostile', match: (c) => civAttitude(c) === 'hostile' },
];

const SCALE_LABEL = {
  Type0: 'Type 0, planetary',
  Type1: 'Type I, stellar',
  Type2: 'Type II, stellar',
  Type3: 'Type III, galactic',
};

const ATTITUDE_STYLE = {
  worship: { label: 'Worships you', cls: 'text-curator' },
  friendly: { label: 'Friendly', cls: 'text-oiii' },
  neutral: { label: 'Neutral', cls: 'text-star-2' },
  wary: { label: 'Wary', cls: 'text-sodium' },
  hostile: { label: 'Hostile', cls: 'text-halpha' },
};

const depthOf = (type) => ({ galactic: 0, stellar: 1, planetary: 2 }[civScale(type)] ?? 0);

export const CivilizationLocatorPanel = ({ isOpen, onClose, universe, activeCivId, onGuide, onStop }) => {
  const [filter, setFilter] = useState('all');

  // One lookup of who is besieging whom, shared by the sort, the filters and
  // the badges - civUnderSiege is O(civs) on its own.
  const ctx = useMemo(() => {
    const civs = universe?.civilizations || [];
    const wars = universe?.activeWars || [];
    const map = new Map();
    for (const c of civs) {
      const attacker = civUnderSiege(c, wars, civs);
      if (attacker) map.set(c.id, attacker);
    }
    return { siegeOf: (c) => map.get(c.id) || null };
  }, [universe?.civilizations, universe?.activeWars]);

  const allCivs = useMemo(() => {
    const list = (universe?.civilizations || []).filter((c) => !c.extinct && c.location);
    // Under siege first (they have a clock), then merely distressed, then by
    // scale depth.
    const rank = (c) => (ctx.siegeOf(c) ? 2 : civInDistress(c) ? 1 : 0);
    return list.sort((a, b) => (rank(b) - rank(a)) || (depthOf(a.type) - depthOf(b.type)));
  }, [universe?.civilizations, ctx]);

  const matcher = FILTERS.find((f) => f.id === filter)?.match ?? (() => true);
  const civs = allCivs.filter((c) => matcher(c, ctx));

  if (!isOpen) return null;

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="Peoples"
      closeKey="B"
      lede={
        allCivs.length === 0
          ? 'No living civilizations yet.'
          : `${allCivs.length} living ${allCivs.length === 1 ? 'civilization' : 'civilizations'}. Pick one and an arrow will lead you to it.`
      }
      footer={
        <p className="text-[14px] text-star-3 leading-relaxed">
          The arrow leads one descent at a time. <Key>Enter</Key> descends into a marked structure,{' '}
          <Key>Backspace</Key> backs out.
        </p>
      }
    >
      {/* Filters: plain text, the count beside each, the chosen one underlined */}
      <div className="flex flex-wrap gap-x-5 gap-y-2 mb-4">
        {FILTERS.map((f) => {
          const n = allCivs.filter((c) => f.match(c, ctx)).length;
          const on = filter === f.id;
          const danger = f.id === 'siege' && n > 0;
          return (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`font-cond text-[15px] pb-0.5 border-b-2 transition-colors ${
                on ? 'border-star text-star' : danger ? 'border-transparent text-halpha' : 'border-transparent text-star-3 hover:text-star-2'
              }`}
            >
              {f.label}
              {n > 0 && <span className="ml-1.5 tabular-nums text-star-3">{n}</span>}
            </button>
          );
        })}
      </div>

      {civs.length === 0 && (
        <p className="font-serif text-[16px] text-star-2 leading-relaxed">
          {allCivs.length === 0
            ? 'Life takes billions of years to arise. Let the universe age, or throw a life comet at a planet to start one sooner.'
            : 'None match this filter.'}
        </p>
      )}

      {civs.map((civ) => {
        const active = civ.id === activeCivId;
        const att = ATTITUDE_STYLE[civAttitude(civ)] ?? ATTITUDE_STYLE.neutral;
        const attackerId = ctx.siegeOf(civ);
        const distress = civInDistress(civ);
        return (
          <div
            key={civ.id}
            className={`flex items-center gap-4 py-3 border-t border-star/[0.07] first-of-type:border-t-0 ${
              attackerId ? 'border-l-2 border-l-halpha pl-3' : active ? 'border-l-2 border-l-hbeta pl-3' : ''
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="font-serif text-[19px] text-star">{civDesignation(civ.id)}</span>
                <span className={`text-[14px] ${att.cls}`}>{att.label}</span>
              </div>
              <div className="text-[14px] text-star-3 mt-0.5">
                {SCALE_LABEL[civ.type] ?? civ.type}
                {attackerId && <span className="text-halpha">, under siege by {civDesignation(attackerId)}</span>}
                {!attackerId && distress && <span className="text-sodium">, in distress</span>}
              </div>
            </div>
            {active ? (
              <div className="shrink-0 flex items-baseline gap-3">
                <span className="text-[14px] text-hbeta">Guiding</span>
                <Button variant="quiet" onClick={onStop}>Stop</Button>
              </div>
            ) : (
              <Button variant={attackerId ? 'primary' : 'secondary'} onClick={() => onGuide(civ.id)} className="shrink-0">
                {attackerId ? 'Intervene' : 'Guide me'}
              </Button>
            )}
          </div>
        );
      })}
    </Sheet>
  );
};
