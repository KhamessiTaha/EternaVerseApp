// src/components/game/ui/FirstContactPanel.jsx
//
// First Contact ([G] near a civilization beacon). Shows the civ's full
// simulated profile - the point is that the stats are VISIBLE and
// consequential: the aggression meter is exactly the uplift backfire risk.
// The civ is looked up fresh from the universe prop by id, so server
// responses (stat changes, spent research) reflect immediately.
import { useState } from 'react';
import { civDesignation, civAttitude } from '../utils';
import { civInDistress } from '../world/civPlacement.js';
import { playSfx } from '../audio.js';
import { Sheet } from './Sheet';
import { yearsPhrase } from './hudCopy';

const ATTITUDE_INFO = {
  worship: { label: 'worships you', cls: 'text-sodium',
    line: 'They have built a religion around your ship. Tribute flows to your research.' },
  friendly: { label: 'friendly', cls: 'text-oiii',
    line: 'Your interventions are remembered kindly.' },
  neutral: { label: 'neutral', cls: 'text-star-2',
    line: 'They are aware of you, and undecided.' },
  wary: { label: 'wary', cls: 'text-sodium',
    line: 'They track your vessel with every instrument they have.' },
  hostile: { label: 'hostile', cls: 'text-halpha',
    line: 'They fire on your vessel on sight. Approach at your own risk.' },
};

// Disposition assigned server-side (utils/petitionSystem.js); flavors the
// petitions this civ raises. Shown so the personality is visible even before
// they call out to you.
const PERSONALITY_INFO = {
  militant: { label: 'militant', cls: 'text-halpha' },
  devout: { label: 'devout', cls: 'text-sodium' },
  scholarly: { label: 'scholarly', cls: 'text-hbeta' },
  mercantile: { label: 'mercantile', cls: 'text-oiii' },
  insular: { label: 'insular', cls: 'text-star-2' },
};

const TYPE_INFO = {
  Type0: 'Type 0, pre-planetary',
  Type1: 'Type I, planetary',
  Type2: 'Type II, stellar',
  Type3: 'Type III, galactic',
};

const OBSERVE_REWARDS = { Type0: 25, Type1: 50, Type2: 100, Type3: 200 };
const UPLIFT_BASE_COST = 60;
const PACIFY_BASE_COST = 50;
const ARM_COST = 80;
const BROKER_COST = 120;
const MAX_USES = 3;

const formatPopulation = (n) => {
  if (!n) return 'unknown';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  return n.toLocaleString('en-US');
};

const StatMeter = ({ label, value, color = 'bg-hbeta', note }) => (
  <div className="mb-3.5">
    <div className="flex justify-between text-[14px] mb-1">
      <span className="text-star-2">{label}</span>
      <span className="text-star tabular-nums">{Math.round(value * 100)}%{note ? <span className="text-star-2">, {note}</span> : null}</span>
    </div>
    <div className="h-[2px] bg-star/15">
      <div className={`h-full ${color}`} style={{ width: `${Math.min(100, value * 100)}%` }} />
    </div>
  </div>
);

const OUTCOME_STYLE = {
  observed: 'text-oiii',
  uplifted: 'text-oiii',
  pacified: 'text-oiii',
  armed: 'text-sodium',
  brokered: 'text-oiii',
  backfire: 'text-sodium',
  error: 'text-halpha',
};

// One action: its name and price on a line, what it does underneath. The same
// row the pause menu uses; disabled ones stay readable so the price is seen.
const Action = ({ title, price, note, enabled, onClick, tone = 'text-star' }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={!enabled}
    className="group block w-full text-left -ml-3 pl-2.5 pr-1 py-2.5 border-l-2 border-transparent enabled:hover:border-star enabled:hover:bg-star/[0.05] disabled:cursor-not-allowed transition-colors"
  >
    <span className="flex items-baseline justify-between gap-3">
      <span className={`text-[16px] font-medium ${enabled ? tone : 'text-star-3'}`}>{title}</span>
      {price && <span className={`text-[14px] tabular-nums ${enabled ? 'text-sodium' : 'text-star-3'}`}>{price}</span>}
    </span>
    <span className={`block font-serif text-[14px] leading-snug mt-0.5 ${enabled ? 'text-star-2' : 'text-star-3'}`}>{note}</span>
  </button>
);

export const FirstContactPanel = ({ civId, onClose, universe, onAction }) => {
  const [busy, setBusy] = useState(false);
  const [lastOutcome, setLastOutcome] = useState(null);

  if (!civId) return null;

  const civ = (universe?.civilizations || []).find((c) => c.id === civId);
  if (!civ || civ.extinct) {
    // Went extinct while the panel was open - the universe is like that
    return (
      <Sheet isOpen onClose={onClose} title="Signal lost" closeKey="Esc">
        <p className="font-serif text-[18px] text-halpha">The civilization is gone.</p>
      </Sheet>
    );
  }

  const points = universe?.research?.points ?? 0;
  const name = civDesignation(civ.id);
  const attitude = ATTITUDE_INFO[civAttitude(civ)] ?? ATTITUDE_INFO.neutral;
  const personality = civ.personality && PERSONALITY_INFO[civ.personality];

  const upliftCost = UPLIFT_BASE_COST * ((civ.uplifts || 0) + 1);
  const pacifyCost = PACIFY_BASE_COST * ((civ.pacifies || 0) + 1);
  const backfirePct = Math.round((civ.warlikeness ?? 0) * 35);

  // War status: is this civ currently fighting someone?
  const war = (universe?.activeWars || []).find((w) => w.a === civ.id || w.b === civ.id);
  const enemyId = war ? (war.a === civ.id ? war.b : war.a) : null;
  const enemyName = enemyId ? civDesignation(enemyId) : null;

  const act = async (action) => {
    if (busy) return;
    setBusy(true);
    setLastOutcome(null);
    try {
      const data = await onAction(civ.id, action);
      if (data?.ok) {
        setLastOutcome({ outcome: data.outcome, message: data.message });
        playSfx(
          data.outcome === 'backfire' || data.outcome === 'armed' ? 'alert'
          : data.outcome === 'brokered' ? 'minigameWin'
          : action === 'observe' ? 'discovery' : 'install',
          action === 'observe' ? (civ.type === 'Type3' ? 'exceptional' : 'uncommon') : undefined);
      } else {
        setLastOutcome({ outcome: 'error', message: data?.error || 'Contact failed' });
        playSfx('uiDenied');
      }
    } finally {
      setBusy(false);
    }
  };

  const upliftMaxed = (civ.uplifts || 0) >= MAX_USES;
  const pacifyMaxed = (civ.pacifies || 0) >= MAX_USES;

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title={name}
      closeKey="Esc"
      footer={<p className="font-serif italic text-[15px] text-star-2">{attitude.line}</p>}
    >
      <div className="-mt-1 text-[16px] text-star-2">
        {TYPE_INFO[civ.type] ?? TYPE_INFO.Type0}, <span className={attitude.cls}>{attitude.label}</span>
        {personality && <>, <span className={personality.cls}>{personality.label}</span></>}
      </div>
      {civ.seeded && (
        <div className="text-[16px] text-oiii mt-0.5">Seeded by you, a {civ.seeded.people} people</div>
      )}
      <div className="text-[15px] text-star-2 mt-0.5">
        You hold <span className="text-sodium tabular-nums">{points.toLocaleString('en-US')}</span> research.
      </div>

      <div className="grid grid-cols-[1fr_minmax(240px,280px)] gap-8 mt-5">
        {/* Profile */}
        <div>
          <div className="flex gap-8 mb-5">
            <div>
              <div className="text-[14px] text-star-2">Age</div>
              <div className="text-[16px] font-medium text-star tabular-nums">{yearsPhrase(Math.max(1e6, civ.age || 0))}</div>
            </div>
            <div>
              <div className="text-[14px] text-star-2">Population</div>
              <div className="text-[16px] font-medium text-star tabular-nums">{formatPopulation(civ.population)}</div>
            </div>
          </div>

          <StatMeter label="Technology" value={(civ.technology || 0) / 100} color="bg-oiii" />
          <StatMeter label="Stability" value={civ.stability ?? 0.5} color="bg-hbeta" />
          <StatMeter label="Aggression" value={civ.warlikeness ?? 0} color="bg-halpha" note={`${backfirePct}% uplift backfire risk`} />
          <StatMeter label="Resource depletion" value={civ.resourceDepletion ?? 0} color="bg-sodium" />
        </div>

        {/* Actions */}
        <div>
          {civInDistress(civ) && (
            <div className="animate-pulse">
              <Action
                title="Rescue their world"
                price="free"
                note="You came down in person. Stay the collapse and earn their devotion."
                enabled={!busy}
                tone="text-halpha"
                onClick={() => act('rescue')}
              />
            </div>
          )}

          {war && (
            <div className="py-2 mb-1 border-l-2 border-halpha -ml-3 pl-2.5">
              <div className="text-[16px] text-halpha font-medium">At war with {enemyName}</div>
              <div className="font-serif text-[14px] text-star-2">Arm them, end it, or let it burn.</div>
            </div>
          )}

          {war && (
            <Action
              title="Arm"
              price={`${ARM_COST} research`}
              note={`Tip the war their way. ${enemyName} will remember.`}
              enabled={!busy && points >= ARM_COST}
              onClick={() => act('arm')}
            />
          )}

          {war && (
            <Action
              title="Broker peace"
              price={`${BROKER_COST} research`}
              note="End the war now. Both sides stand down, and both remember you."
              enabled={!busy && points >= BROKER_COST}
              onClick={() => act('broker')}
            />
          )}

          <Action
            title="Observe"
            price={civ.observed ? 'done' : `earns ${OBSERVE_REWARDS[civ.type] ?? 25}`}
            note="A passive ethnographic survey."
            enabled={!busy && !civ.observed}
            onClick={() => act('observe')}
          />

          {universe.chosenCivId === civ.id ? (
            <div className="py-2.5 border-l-2 border-oiii -ml-3 pl-2.5">
              <div className="text-[16px] text-oiii font-medium">Your chosen people</div>
              <div className="font-serif text-[14px] text-star-2">Their rise up the ladder is your story to shape.</div>
            </div>
          ) : (
            <Action
              title="Champion this people"
              note="Commit to their story, from first fire to the stars."
              enabled={!busy}
              tone="text-oiii"
              onClick={() => act('champion')}
            />
          )}

          <Action
            title="Uplift"
            price={upliftMaxed ? 'done three times' : `${upliftCost} research`}
            note={`Transfer technology. ${backfirePct}% risk they weaponize it.`}
            enabled={!busy && !upliftMaxed && points >= upliftCost}
            onClick={() => act('uplift')}
          />

          <Action
            title="Pacify"
            price={pacifyMaxed ? 'done three times' : `${pacifyCost} research`}
            note="A cultural exchange that reduces aggression."
            enabled={!busy && !pacifyMaxed && points >= pacifyCost}
            onClick={() => act('pacify')}
          />

          {lastOutcome && (
            <p className={`mt-3 text-[15px] leading-relaxed ${OUTCOME_STYLE[lastOutcome.outcome] ?? 'text-star-2'}`}>
              {lastOutcome.message}
            </p>
          )}
        </div>
      </div>
    </Sheet>
  );
};
