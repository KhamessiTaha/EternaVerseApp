import { useEffect, useState } from 'react';
import { formatNumber, civDesignation } from '../utils';
import { getStabilityColorKey, getCosmicPhaseLabel, formatTrend } from './statusHelpers';
import { StatLine, Meter, StatusPill, SectionTitle, Key, icons } from './primitives';
import { getSettings, onSettingsChange } from '../settings';
import { visibleControls } from '../firstSession';
import { useGenesis } from './useGenesis';
import { stepCaption, yearsPerStep } from '../world/travelConfig';

const STATUS_COLOR = { running: 'good', paused: 'warn', ended: 'critical' };

// Chosen-species tracker: short Kardashev label + tech progress toward the next
// tier (thresholds mirror physicsEngine's type-transition gates: 20/50/80).
const TYPE_SHORT = { Type0: 'Type 0 · Planetary', Type1: 'Type I · Stellar', Type2: 'Type II · Stellar', Type3: 'Type III · Galactic' };
const TIER_BAND = { Type0: [0, 20], Type1: [20, 50], Type2: [50, 80] };
const ascensionProgress = (civ) => {
  if (civ.type === 'Type3') return 100;
  const [lo, hi] = TIER_BAND[civ.type] ?? [0, 100];
  return Math.max(0, Math.min(100, (((civ.technology || 0) - lo) / (hi - lo)) * 100));
};

// The ambient half of the unified anomaly model: as the universe's stability
// falls, the fabric frays and more field anomalies spawn around the player
// (ChunkSystem turbulence). This turns the raw stability number into the same
// language as the "Critical" (authored) anomalies - one threat, two tiers.
const fabricState = (stabilityIndex) => {
  const s = stabilityIndex ?? 1;
  if (s >= 0.7) return { label: 'Calm', cls: 'text-good' };
  if (s >= 0.45) return { label: 'Rippling', cls: 'text-good text-[10px]' };
  if (s >= 0.25) return { label: 'Fraying', cls: 'text-warn' };
  return { label: 'Tearing', cls: 'text-critical' };
};

// Travel is the clock: progress toward the universe's next step, in the HUD's
// segment style. Information, not a warning - so no warning colours.
const CLOCK_SEGMENTS = 10;
const TravelClock = ({ travel, difficulty }) => {
  const filled = Math.floor(Math.min(1, Math.max(0, travel.fraction ?? 0)) * CLOCK_SEGMENTS);
  return (
    <div className="mt-2" data-testid="travel-clock">
      <div className="flex gap-[2px]">
        {Array.from({ length: CLOCK_SEGMENTS }).map((_, i) => (
          <div key={i} className={`w-1.5 h-2.5 ${i < filled ? 'bg-accent' : 'bg-line'}`} />
        ))}
      </div>
      <div className="text-[9px] tracking-wider text-ink-faint mt-1">
        {travel.moving ? `next step · ${stepCaption(yearsPerStep(difficulty))}` : 'time holds while you hold still'}
      </div>
    </div>
  );
};

export const PrimaryInstrument = ({ universe, travel }) => {
  const cs = universe?.currentState;
  if (!cs) return null;

  const status = universe?.status || 'running';
  const ageGyr = ((cs.age || 0) / 1e9).toFixed(3);
  const stability = (cs.stabilityIndex ?? 1) * 100;
  const cosmicHealth = (universe?.metrics?.cosmicHealth ?? 0) * 100;

  return (
    <div className="w-64 font-mono pointer-events-auto">
      <div className="flex items-center gap-2 mb-0.5">
        <span className="font-sans text-[13px] font-medium text-ink tracking-wide truncate">
          {universe?.name || 'UNKNOWN'}
        </span>
        <StatusPill label={status} color={STATUS_COLOR[status] || 'good'} />
      </div>
      <div className="text-[10px] text-ink-faint uppercase tracking-wider mb-3.5">
        {getCosmicPhaseLabel(cs.cosmicPhase)} · {universe?.difficulty || ''}
      </div>

      <div className="mb-3">
        <div className="text-[34px] font-medium leading-none tabular-nums text-ink">
          {ageGyr}
          <span className="text-[15px] text-ink-faint ml-1.5">Gyr</span>
        </div>
        <div className="text-[9px] tracking-wider uppercase text-ink-faint mt-1.5">Universe Age</div>
        {travel && status !== 'ended' && <TravelClock travel={travel} difficulty={universe?.difficulty} />}
      </div>

      <div className="relative">
        <Meter label="Stability" value={stability} color={getStabilityColorKey(universe)} />
        {typeof cs.stabilityCeiling === 'number' && cs.stabilityCeiling < 0.995 && (
          <div
            className="absolute bottom-0 w-px h-2 bg-ink-faint/70"
            style={{ left: `${Math.min(100, cs.stabilityCeiling * 100)}%` }}
            title={`Ceiling ${Math.round(cs.stabilityCeiling * 100)}% — cosmic health caps recovery`}
          />
        )}
      </div>
      <Meter label="Cosmic Hlth" value={cosmicHealth} color="good" />
    </div>
  );
};

const ConsoleSection = ({ icon, title, children }) => (
  <div className="border-b border-line last:border-b-0 px-3.5 py-3">
    <SectionTitle icon={icon}>{title}</SectionTitle>
    <div>{children}</div>
  </div>
);

export const Console = ({ universe, stats }) => {
  const cs = universe?.currentState;
  if (!cs) return null;

  const civs = universe?.civilizations || [];
  const activeCivs = civs.filter((c) => !c.extinct).length;
  const advancedCivs = civs.filter((c) => !c.extinct && c.type !== 'Type0').length;
  const civsCreated = cs.civilizationsCreated || 0;
  const civsExtinct = cs.civilizationsExtinct || 0;
  const activeBackendAnomalies = universe?.anomalies?.filter((a) => !a.resolved).length || 0;

  const chosen = civs.find((c) => c.id === universe?.chosenCivId && !c.extinct);

  return (
    <div className="w-60 bg-void-raised/70 backdrop-blur-sm border border-line pointer-events-auto">
      {chosen && (
        <ConsoleSection icon={icons.life} title="Chosen Species">
          <StatLine label={civDesignation(chosen.id)} value={TYPE_SHORT[chosen.type] ?? chosen.type} valueClass="text-accent" />
          <div className="mt-1.5">
            <div className="flex justify-between font-mono text-[9px] text-ink-faint uppercase tracking-wider mb-1">
              <span>{chosen.type === 'Type3' ? 'Transcended' : 'Ascension'}</span>
              <span>{Math.round(ascensionProgress(chosen))}%</span>
            </div>
            <div className="h-[3px] bg-line">
              <div className="h-full bg-accent" style={{ width: `${ascensionProgress(chosen)}%` }} />
            </div>
          </div>
        </ConsoleSection>
      )}
      <ConsoleSection icon={icons.structures} title="Structures">
        <StatLine label="Galaxies" value={formatNumber(cs.galaxyCount)} />
        <StatLine label="Stars" value={formatNumber(cs.starCount)} />
        <StatLine label="Black Holes" value={formatNumber(cs.blackHoleCount)} />
        <StatLine label="Metallicity" value={`${((cs.metallicity ?? 0) * 100).toFixed(1)}%`} />
        <div className="mt-1.5 text-[9px] text-ink-faint leading-snug">
          ≈ estimated across the cosmos · you explore one representative region
        </div>
      </ConsoleSection>

      <ConsoleSection icon={icons.vitals} title="Cosmic Vitals">
        <StatLine label="Expansion" value={`${(cs.expansionRate ?? 0).toFixed(2)} km/s/Mpc`} />
        <StatLine label="Entropy" value={formatNumber(cs.entropy)} />
        <StatLine label="Energy" value={`${((cs.energyBudget ?? 1) * 100).toFixed(1)}%`} />
        <StatLine
          label="Trend"
          value={formatTrend(universe?.metrics?.stabilityTrend)}
          valueClass="text-ink-dim text-[10px]"
        />
      </ConsoleSection>

      {(cs.lifeBearingPlanetsCount > 0 || activeCivs > 0 || civsCreated > 0) && (
        <ConsoleSection icon={icons.life} title="Life & Civilization">
          <StatLine label="Habitable" value={formatNumber(cs.habitableSystemsCount)} />
          <StatLine label="Life-Bearing" value={formatNumber(cs.lifeBearingPlanetsCount)} />
          {activeCivs > 0 && (
            <StatLine
              label="Civilizations"
              value={advancedCivs > 0 ? `${activeCivs} active · ${advancedCivs} adv.` : `${activeCivs} active`}
            />
          )}
          {civsCreated > 0 && (
            <StatLine
              label="Lifetime"
              value={`${civsCreated} risen · ${civsExtinct} extinct`}
              valueClass="text-ink-dim text-[10px]"
            />
          )}
        </ConsoleSection>
      )}

      {/* Research lives in the headline ResearchCounter (top-left) now - the
          currency gets one authoritative readout, not two. */}
      {stats && (stats.discovered > 0 || activeBackendAnomalies > 0) && (
        <ConsoleSection icon={icons.mission} title="Mission">
          <StatLine label="Discovered" value={stats.discovered} />
          <StatLine label="Resolved" value={stats.resolved} />
          <StatLine label="Critical Active" value={activeBackendAnomalies} valueClass="text-warn" />
          <StatLine label="Fabric" value={fabricState(cs.stabilityIndex).label} valueClass={fabricState(cs.stabilityIndex).cls} />
        </ConsoleSection>
      )}
    </div>
  );
};

// Movement keys mirror InputSystem's KEY_LAYOUTS (azerty/qwerty) - kept as a
// local copy since InputSystem doesn't export the presets, and this is the
// only other place that needs to render them.
const MOVE_LAYOUTS = {
  azerty: "ZQSD",
  qwerty: "WASD",
};

// Only the WORLD interaction keys live here - every panel hotkey is taught
// by the ESC menu (each entry shows its key), so duplicating them in the
// corner was clutter.
export const ControlsHint = () => {
  const [input, setInput] = useState(() => {
    const s = getSettings();
    return { layout: s.keyboardLayout, flightModel: s.flightModel };
  });
  useEffect(() => onSettingsChange((s) => setInput({ layout: s.keyboardLayout, flightModel: s.flightModel })), []);

  // Direct (arcade) flight is driven by arrow keys; the sim models use the
  // rotate-then-thrust cluster from the keyboard layout.
  const moveKeys = input.flightModel === 'direct'
    ? 'ARROWS'
    : (MOVE_LAYOUTS[input.layout] || MOVE_LAYOUTS.azerty);

  // During the Genesis Directive only the keys taught so far are listed
  // (firstSession.visibleControls); the rest are one click away.
  const genesis = useGenesis();
  const [showAll, setShowAll] = useState(false);
  const learned = visibleControls(genesis);
  const rows = [
    ['move', moveKeys, 'move'],
    ['resolve', 'F', 'resolve anomaly'],
    ['fire', 'X', 'fire'],
    ['mode', 'R', 'lance / pulse'],
    ['scan', 'V', 'scan object'],
    ['sweep', 'E', 'deep sweep'],
    ['contact', 'G', 'first contact'],
    ['materials', 'I', 'materials'],
    ['crafting', 'U', 'crafting'],
    ['ability', 'SPACE', 'ability'],
    ['boost', 'SHIFT', 'boost'],
    ['menu', 'ESC', 'menu'],
  ];
  const shown = learned && !showAll ? rows.filter(([id]) => learned.has(id)) : rows;
  const hidden = rows.length - shown.length;

  return (
    <div className="text-[10px] text-ink-faint text-right leading-loose font-mono pointer-events-auto select-none">
      {shown.map(([id, key, label]) => (
        <div key={id}><Key>{key}</Key>{label}</div>
      ))}
      {learned && (hidden > 0 || showAll) && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="text-ink-faint/70 hover:text-ink-dim transition-colors"
        >
          {showAll ? 'fewer controls' : `+${hidden} more controls`}
        </button>
      )}
    </div>
  );
};
