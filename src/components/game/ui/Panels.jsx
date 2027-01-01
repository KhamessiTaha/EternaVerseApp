import { useEffect, useState } from 'react';
import { formatNumber, civDesignation } from '../utils';
import { formatTrend } from './statusHelpers';
import { StatLine, StatusPill, SectionTitle, Key, SpectrumMeter, Segments } from './primitives';
import { getSettings, onSettingsChange } from '../settings';
import { visibleControls } from '../firstSession';
import { hintRows } from '../teach/hintRows.js';
import { useGenesis } from './useGenesis';
import { stabilityWord } from './theme';
import { eraLine, ageParts, travelLine, countWords } from './hudCopy';
import { visibleStored } from '../world/surgeModel.js';

const STATUS_COLOR = { running: 'oiii', paused: 'sodium', ended: 'halpha' };

// Chosen-species tracker: short Kardashev label + tech progress toward the next
// tier (thresholds mirror physicsEngine's type-transition gates: 20/50/80).
const TYPE_SHORT = { Type0: 'Type 0, planetary', Type1: 'Type I, stellar', Type2: 'Type II, stellar', Type3: 'Type III, galactic' };
const TIER_BAND = { Type0: [0, 20], Type1: [20, 50], Type2: [50, 80] };
const ascensionProgress = (civ) => {
  if (civ.type === 'Type3') return 100;
  const [lo, hi] = TIER_BAND[civ.type] ?? [0, 100];
  return Math.max(0, Math.min(100, (((civ.technology || 0) - lo) / (hi - lo)) * 100));
};

// The ambient half of the unified anomaly model: as the universe's stability
// falls, the fabric frays and more field anomalies spawn around the player
// (ChunkSystem turbulence). This turns the raw stability number into the same
// language as the awake anomalies that drain it - one threat, two states.
// The word is the stability meter's own; its colour is what it means.
const FABRIC_COLOR = { holding: 'text-hbeta', rippling: 'text-star', fraying: 'text-sodium', tearing: 'text-halpha' };
const fabricState = (stabilityIndex) => {
  const word = stabilityWord(stabilityIndex ?? 1);
  return { label: word.charAt(0).toUpperCase() + word.slice(1), cls: FABRIC_COLOR[word] ?? 'text-star' };
};

// Travel is the clock: progress toward the universe's next step, as ten short
// ticks. Information, not a warning - so no warning colours.
const CLOCK_SEGMENTS = 10;
const TravelClock = ({ travel, difficulty }) => {
  const filled = Math.floor(Math.min(1, Math.max(0, travel.fraction ?? 0)) * CLOCK_SEGMENTS);
  return (
    <div className="mt-4" data-testid="travel-clock">
      <Segments count={CLOCK_SEGMENTS} filled={filled} width={18} height={3} />
      <div className="text-[14px] text-star-2 mt-1.5">{travelLine(travel, difficulty)}</div>
    </div>
  );
};

export const PrimaryInstrument = ({ universe, travel }) => {
  const cs = universe?.currentState;
  if (!cs) return null;

  const status = universe?.status || 'running';
  const age = ageParts(cs.age);
  const stability = cs.stabilityIndex ?? 1;
  const cosmicHealth = universe?.metrics?.cosmicHealth ?? 0;

  return (
    <div className="w-[300px] pointer-events-auto">
      <div className="flex items-baseline gap-3">
        <span className="font-serif text-[30px] leading-none text-star truncate">{universe?.name || 'Unknown'}</span>
        {status !== 'running' && <StatusPill label={status} color={STATUS_COLOR[status] || 'oiii'} />}
      </div>
      <div className="font-serif italic font-light text-[16px] text-star-2 mt-1.5">
        {eraLine(cs.cosmicPhase, universe?.difficulty)}
      </div>

      <div className="mt-5 font-serif font-light text-[58px] leading-[0.9] tabular-nums text-star" title="The age of this universe">
        {age.value}
        <span className="text-[19px] text-star-2 ml-2">{age.unit}</span>
      </div>
      {travel && status !== 'ended' && <TravelClock travel={travel} difficulty={universe?.difficulty} />}

      <div className="mt-6">
        <SpectrumMeter
          label="Stability"
          value={stability}
          readout={`${Math.round(stability * 100)}%, ${stabilityWord(stability)}`}
          ends={['steady', 'torn']}
          ceiling={cs.stabilityCeiling}
        />
      </div>
      <div className="mt-4">
        <SpectrumMeter label="Cosmic health" value={cosmicHealth} readout={`${Math.round(cosmicHealth * 100)}%`} />
      </div>
    </div>
  );
};

const ConsoleSection = ({ title, children }) => (
  <section className="mt-5 first:mt-0">
    <SectionTitle>{title}</SectionTitle>
    <div>{children}</div>
  </section>
);

export const Console = ({ universe, stats }) => {
  const cs = universe?.currentState;
  if (!cs) return null;

  const civs = universe?.civilizations || [];
  const activeCivs = civs.filter((c) => !c.extinct).length;
  const advancedCivs = civs.filter((c) => !c.extinct && c.type !== 'Type0').length;
  const civsCreated = cs.civilizationsCreated || 0;
  const civsExtinct = cs.civilizationsExtinct || 0;
  // Awake tears: the stored ones the scene shows (reserve tears only once due).
  const awakeTears = visibleStored(universe?.anomalies, Date.now()).length;

  const chosen = civs.find((c) => c.id === universe?.chosenCivId && !c.extinct);
  const fabric = fabricState(cs.stabilityIndex);

  return (
    <div className="w-64 pointer-events-auto">
      {chosen && (
        <ConsoleSection title="Your chosen people">
          <StatLine label={civDesignation(chosen.id)} value={TYPE_SHORT[chosen.type] ?? chosen.type} valueClass="text-oiii" />
          <div className="mt-1.5">
            <div className="flex justify-between text-[14px] text-star-2 mb-1">
              <span>{chosen.type === 'Type3' ? 'Transcended' : 'Toward the next type'}</span>
              <span className="tabular-nums">{Math.round(ascensionProgress(chosen))}%</span>
            </div>
            <div className="h-[2px] bg-star/15">
              <div className="h-full bg-oiii" style={{ width: `${ascensionProgress(chosen)}%` }} />
            </div>
          </div>
        </ConsoleSection>
      )}
      <ConsoleSection title="Structures">
        <StatLine label="Galaxies" value={countWords(cs.galaxyCount)} />
        <StatLine label="Stars" value={countWords(cs.starCount)} />
        <StatLine label="Black holes" value={countWords(cs.blackHoleCount)} />
        <StatLine label="Metallicity" value={`${((cs.metallicity ?? 0) * 100).toFixed(1)}%`} />
        <p className="mt-1.5 font-serif italic text-[14px] text-star-3 leading-snug">
          Estimated across the cosmos. You explore one representative region.
        </p>
      </ConsoleSection>

      <ConsoleSection title="Cosmic vitals">
        <StatLine label="Expansion" value={`${(cs.expansionRate ?? 0).toFixed(2)} km/s/Mpc`} />
        <StatLine label="Entropy" value={formatNumber(cs.entropy)} />
        <StatLine label="Energy" value={`${((cs.energyBudget ?? 1) * 100).toFixed(1)}%`} />
        <StatLine label="Trend" value={formatTrend(universe?.metrics?.stabilityTrend)} valueClass="text-star-2" />
      </ConsoleSection>

      {(cs.lifeBearingPlanetsCount > 0 || activeCivs > 0 || civsCreated > 0) && (
        <ConsoleSection title="Life and civilization">
          <StatLine label="Habitable" value={countWords(cs.habitableSystemsCount)} />
          <StatLine label="Life-bearing" value={countWords(cs.lifeBearingPlanetsCount)} valueClass="text-oiii" />
          {activeCivs > 0 && (
            <StatLine
              label="Civilizations"
              value={advancedCivs > 0 ? `${activeCivs} active, ${advancedCivs} advanced` : `${activeCivs} active`}
            />
          )}
          {civsCreated > 0 && (
            <StatLine label="Lifetime" value={`${civsCreated} risen, ${civsExtinct} extinct`} valueClass="text-star-2" />
          )}
        </ConsoleSection>
      )}

      {/* Research lives in the headline ResearchCounter (top-left) - the
          currency gets one authoritative readout, not two. */}
      {stats && (stats.discovered > 0 || awakeTears > 0) && (
        <ConsoleSection title="Mission">
          <StatLine label="Discovered" value={stats.discovered} />
          <StatLine label="Resolved" value={stats.resolved} />
          <StatLine
            label="Awake tears"
            value={awakeTears}
            valueClass={awakeTears > 0 ? 'text-halpha' : 'text-star-2'}
          />
          <StatLine label="Fabric" value={fabric.label} valueClass={fabric.cls} />
        </ConsoleSection>
      )}
    </div>
  );
};

// Movement keys mirror InputSystem's KEY_LAYOUTS (azerty/qwerty) - kept as a
// local copy since InputSystem doesn't export the presets, and this is the
// only other place that needs to render them.
const MOVE_LAYOUTS = {
  azerty: 'ZQSD',
  qwerty: 'WASD',
};

// Only the WORLD interaction keys live here - every panel hotkey is taught
// by the ESC menu (each entry shows its key), so duplicating them in the
// corner was clutter.
export const ControlsHint = ({ teach } = {}) => {
  const [input, setInput] = useState(() => {
    const s = getSettings();
    return { layout: s.keyboardLayout, flightModel: s.flightModel };
  });
  useEffect(() => onSettingsChange((s) => setInput({ layout: s.keyboardLayout, flightModel: s.flightModel })), []);

  // Direct (arcade) flight is driven by arrow keys; the sim models use the
  // rotate-then-thrust cluster from the keyboard layout.
  const moveKeys = input.flightModel === 'direct'
    ? 'Arrows'
    : (MOVE_LAYOUTS[input.layout] || MOVE_LAYOUTS.azerty);

  // During the Genesis Directive only the keys taught so far are listed
  // (firstSession.visibleControls); the rest are one click away.
  const genesis = useGenesis();
  const [showAll, setShowAll] = useState(false);
  const learned = visibleControls(genesis);
  // With the spectrum (teaching the hidden systems), I, U and J join once
  // their systems are known, marked with a dot until that panel is opened.
  const taught = teach ? hintRows(teach) : null;
  const taughtRow = (id, key, fallback) => {
    if (!taught) return fallback ? [id, key, fallback, null] : null;
    const r = taught[id];
    return r ? [id, key, r.label, r.dot] : null;
  };
  const rows = [
    ['move', moveKeys, 'Move'],
    ['resolve', 'F', 'Resolve an anomaly'],
    ['fire', 'X', 'Fire'],
    ['mode', 'R', 'Lance or pulse'],
    ['scan', 'V', 'Scan an object'],
    ['sweep', 'E', 'Deep sweep'],
    ['contact', 'G', 'First contact'],
    taughtRow('materials', 'I', 'Materials'),
    taughtRow('crafting', 'U', 'Crafting'),
    taughtRow('self', 'J', null),
    ['ability', 'Space', 'Ability'],
    ['boost', 'Shift', 'Boost'],
    ['curator', 'T', 'Talk to the Curator'],
    ['curator-skip', 'N', "Finish or skip the Curator's line"],
    ['menu', 'Esc', 'Menu'],
  ].filter(Boolean);
  // A freshly taught key always shows, even mid-induction.
  const shown = learned && !showAll ? rows.filter(([id, , , dot]) => learned.has(id) || dot) : rows;
  const hidden = rows.length - shown.length;

  return (
    <div className="font-cond text-[14px] text-star-2 text-right leading-[1.9] pointer-events-auto select-none">
      {shown.map(([id, key, label, dot]) => (
        <div key={id} className={dot ? 'text-star' : undefined}>
          {dot && (
            <span
              className="inline-block w-[7px] h-[7px] rounded-full mr-2 align-[1px]"
              style={{ background: dot, boxShadow: `0 0 8px ${dot}` }}
              aria-hidden="true"
            />
          )}
          {label}<Key>{key}</Key>
        </div>
      ))}
      {learned && (hidden > 0 || showAll) && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="text-star-3 hover:text-star transition-colors"
        >
          {showAll ? 'Fewer controls' : `${hidden} more controls`}
        </button>
      )}
    </div>
  );
};
