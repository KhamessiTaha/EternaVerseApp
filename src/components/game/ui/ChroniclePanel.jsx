// src/components/game/ui/ChroniclePanel.jsx
//
// The Chronicle ([L]): the universe's recorded history (significantEvents,
// which the backend has been logging all along - milestones, extinctions,
// anomaly spawns/resolutions, discoveries, upgrades), the Hall of Legacies,
// and the ML predictor's threat forecast, fetched when its tab is opened.
// Events arrive with the universe object; only the forecast needs a request.
import { useEffect, useMemo, useState } from 'react';
import { getPredictions } from '../../../api/universeApi';
import { ANOMALY_TYPE_MAP } from '../constants';
import { Sheet } from './Sheet';
import { yearsPhrase } from './hudCopy';

// Each kind of event is a word in its meaning colour, not a pill.
const TYPE_STYLE = {
  milestone: { label: 'Milestone', cls: 'text-sodium' },
  anomaly_resolved: { label: 'Resolved', cls: 'text-oiii' },
  civilization: { label: 'Civilization', cls: 'text-oiii' },
  extinction: { label: 'Extinction', cls: 'text-halpha' },
  catastrophe: { label: 'Catastrophe', cls: 'text-halpha' },
  universe_end: { label: 'Terminus', cls: 'text-halpha' },
  discovery: { label: 'Discovery', cls: 'text-star-2' },
  upgrade: { label: 'Outfitting', cls: 'text-hbeta' },
  contact: { label: 'Contact', cls: 'text-oiii' },
  mission: { label: 'Objective', cls: 'text-sodium' },
  cosmic_event: { label: 'Event', cls: 'text-hbeta' },
  war: { label: 'War', cls: 'text-halpha' },
};

// Unstyled types are raw anomaly-spawn events (their `type` is the anomaly
// class, e.g. "blackHoleMerger")
const styleFor = (type) => TYPE_STYLE[type] ?? { label: 'Anomaly', cls: 'text-sodium' };

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'milestones', label: 'Milestones' },
  { id: 'anomalies', label: 'Anomalies' },
  { id: 'civilizations', label: 'Civilizations' },
  { id: 'player', label: 'Your actions' },
];

const groupOf = (type) => {
  if (type === 'milestone' || type === 'universe_end') return 'milestones';
  if (type === 'anomaly_resolved' || type === 'upgrade' || type === 'discovery' || type === 'contact' || type === 'mission' || type === 'cosmic_event') return 'player';
  if (type === 'civilization' || type === 'extinction' || type === 'catastrophe' || type === 'war') return 'civilizations';
  return 'anomalies';
};

const MAX_SHOWN = 400;

const riskColor = (risk) =>
  risk < 0.3
    ? { text: 'text-oiii', bar: 'bg-oiii' }
    : risk < 0.6
    ? { text: 'text-sodium', bar: 'bg-sodium' }
    : { text: 'text-halpha', bar: 'bg-halpha' };

const RISK_LEVEL_COLOR = {
  low: 'text-oiii',
  medium: 'text-hbeta',
  high: 'text-sodium',
  critical: 'text-halpha',
};

const END_CONDITION_LABELS = {
  instabilityCollapse: 'Instability collapse',
  heatDeath: 'Heat death',
  bigRip: 'Big Rip',
  maximumEntropy: 'Maximum entropy',
};

const TabButton = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={`font-cond text-[16px] pb-1.5 border-b-2 transition-colors ${
      active ? 'border-star text-star' : 'border-transparent text-star-2 hover:text-star'
    }`}
  >
    {children}
  </button>
);

const Heading = ({ children }) => <h3 className="font-serif text-[21px] text-star mb-2">{children}</h3>;

const RiskBar = ({ label, risk }) => {
  const c = riskColor(risk);
  return (
    <div className="mb-3">
      <div className="flex justify-between text-[14px] mb-1">
        <span className="text-star-2">{label}</span>
        <span className={`${c.text} tabular-nums`}>{Math.round(risk * 100)}%</span>
      </div>
      <div className="h-[2px] bg-star/15">
        <div className={`h-full ${c.bar}`} style={{ width: `${Math.min(100, risk * 100)}%` }} />
      </div>
    </div>
  );
};

const ThreatForecast = ({ universeId }) => {
  const [forecast, setForecast] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!universeId) return;
    let cancelled = false;
    setError(false);
    getPredictions(universeId)
      .then((p) => { if (!cancelled) setForecast(p); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [universeId]);

  if (error) {
    return <p className="text-[15px] text-halpha">The forecast isn&apos;t available right now. Close the Chronicle and try again later.</p>;
  }
  if (!forecast) {
    return <p className="font-serif italic text-[15px] text-star-2 animate-pulse">Computing the forecast…</p>;
  }

  const { predictions, overallRisk, actionPriority } = forecast;
  const stability = predictions?.stability;
  const anomalies = predictions?.anomalies;
  const endRisks = predictions?.endConditions?.risks || {};
  const levelCls = RISK_LEVEL_COLOR[overallRisk?.level] || RISK_LEVEL_COLOR.low;

  return (
    <div className="max-w-[560px]">
      <div className="flex items-baseline justify-between mb-5">
        <span className="font-serif text-[21px] text-star">Overall risk</span>
        <span className={`text-[16px] font-medium ${levelCls}`}>
          {overallRisk?.level ?? 'unknown'}, {Math.round((overallRisk?.score ?? 0) * 100)}%
        </span>
      </div>

      {stability && (
        <section className="mb-6">
          <Heading>Stability outlook</Heading>
          <p className="text-[15px] text-star-2 tabular-nums">
            <span className="text-star">{(stability.current * 100).toFixed(1)}%</span> now,{' '}
            <span className={stability.change < 0 ? 'text-sodium' : 'text-oiii'}>{(stability.predicted * 100).toFixed(1)}%</span> predicted
          </p>
        </section>
      )}

      {anomalies && (
        <section className="mb-6">
          <Heading>Anomaly emergence</Heading>
          <RiskBar label="Probability" risk={anomalies.probability ?? 0} />
          {(anomalies.likelyTypes || []).map((t) => (
            <div key={t.type} className="flex justify-between text-[14px] text-star-2 py-0.5">
              <span>{ANOMALY_TYPE_MAP[t.type]?.label ?? t.type}</span>
              <span className="tabular-nums">{Math.round(t.probability * 100)}%</span>
            </div>
          ))}
        </section>
      )}

      <section className="mb-6">
        <Heading>End conditions</Heading>
        {Object.entries(endRisks).map(([key, data]) => (
          <RiskBar key={key} label={END_CONDITION_LABELS[key] ?? key} risk={data.risk ?? 0} />
        ))}
      </section>

      {(actionPriority || []).length > 0 && (
        <section>
          <Heading>Recommended actions</Heading>
          {actionPriority.map((a, i) => (
            <div key={i} className="py-2.5 border-t border-star/[0.07] first:border-t-0">
              <div className="text-[15px] text-star">{a.reason}</div>
              {a.mitigation && <div className="font-serif text-[15px] text-star-2 mt-0.5">{a.mitigation}</div>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
};

// The Hall of Legacies: every people the player shepherded from first fire to
// Type III. It is the game's accumulating trophy case - proof that the Chosen
// Species arc is repeatable, and that a universe can hold more than one saga.
const HallOfLegacies = ({ legacies }) => (
  <div className="max-w-[560px]">
    <p className="font-serif text-[16px] text-star-2 mb-3">
      {legacies.length} {legacies.length === 1 ? 'people' : 'peoples'} shepherded from first fire to Type III.
    </p>
    {[...legacies].reverse().map((l) => {
      const deeds = [
        l.uplifts ? `${l.uplifts} uplift${l.uplifts > 1 ? 's' : ''}` : null,
        l.rescues ? `${l.rescues} rescue${l.rescues > 1 ? 's' : ''}` : null,
        l.pacifies ? `${l.pacifies} tempered` : null,
      ].filter(Boolean);
      return (
        <div key={l.civId} className="py-3 border-t border-star/[0.07] first:border-t-0">
          <div className="flex items-baseline justify-between gap-4">
            <span className="font-serif text-[18px] text-sodium">{l.designation}</span>
            <span className="text-[14px] text-star-2 tabular-nums">at {l.ageGyr} billion years</span>
          </div>
          <div className="text-[14px] text-star-2 mt-0.5">
            Shepherded for {yearsPhrase(Math.max(1e6, l.shepherdedFor || 0))}{deeds.length ? `, ${deeds.join(', ')}` : ''}
          </div>
        </div>
      );
    })}
  </div>
);

export const ChroniclePanel = ({ isOpen, onClose, universe }) => {
  const [filter, setFilter] = useState('all');
  const [tab, setTab] = useState('history');

  const events = useMemo(
    () => [...(universe?.significantEvents || [])].reverse(), // newest first
    [universe?.significantEvents]
  );

  const filtered = useMemo(
    () => (filter === 'all' ? events : events.filter((e) => groupOf(e.type) === filter)),
    [events, filter]
  );

  if (!isOpen) return null;

  const milestonesAchieved = universe?.milestones
    ? Object.values(universe.milestones).filter(Boolean).length
    : 0;
  const legacies = universe?.legacies || [];
  const shownTab = tab === 'legacies' && legacies.length === 0 ? 'history' : tab;

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="Chronicle"
      closeKey="L"
      lede={`What happened in ${universe?.name || 'this universe'}, in the order it happened. ${events.length} ${events.length === 1 ? 'event' : 'events'} recorded, ${milestonesAchieved} ${milestonesAchieved === 1 ? 'milestone' : 'milestones'} reached.`}
    >
      <div className="h-full flex flex-col">
        <div className="flex gap-6 border-b border-star/10 shrink-0">
          <TabButton active={shownTab === 'history'} onClick={() => setTab('history')}>History</TabButton>
          {legacies.length > 0 && (
            <TabButton active={shownTab === 'legacies'} onClick={() => setTab('legacies')}>Hall of Legacies</TabButton>
          )}
          <TabButton active={shownTab === 'forecast'} onClick={() => setTab('forecast')}>Threat forecast</TabButton>
        </div>

        {shownTab === 'history' && (
          <div className="flex-1 min-h-0 flex flex-col pt-3">
            <div className="flex flex-wrap gap-x-4 gap-y-1 shrink-0 pb-2">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`text-[14px] transition-colors ${filter === f.id ? 'text-star underline underline-offset-4 decoration-star/60' : 'text-star-2 hover:text-star'}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="text-[13px] text-star-3 pb-1 shrink-0 grid grid-cols-[72px_100px_1fr] gap-3">
              <span className="text-right">Billion years</span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              {filtered.length === 0 && (
                <p className="font-serif text-[15px] text-star-2 py-2">
                  Nothing recorded yet. The universe is young; give it time.
                </p>
              )}
              {filtered.slice(0, MAX_SHOWN).map((event, i) => {
                const style = styleFor(event.type);
                return (
                  <div key={i} className="grid grid-cols-[72px_100px_1fr] gap-3 items-baseline py-2 border-t border-star/[0.07] first:border-t-0">
                    <span className="text-[14px] text-star-2 tabular-nums text-right">
                      {event.ageGyr ?? ((event.age || 0) / 1e9).toFixed(3)}
                    </span>
                    <span className={`text-[14px] ${style.cls}`}>{style.label}</span>
                    <span className="text-[15px] text-star min-w-0">{event.description}</span>
                  </div>
                );
              })}
              {filtered.length > MAX_SHOWN && (
                <p className="text-[14px] text-star-3 py-3">
                  Showing the {MAX_SHOWN} most recent of {filtered.length} events.
                </p>
              )}
            </div>
          </div>
        )}

        {shownTab === 'legacies' && (
          <div className="flex-1 min-h-0 overflow-y-auto pt-4">
            <HallOfLegacies legacies={legacies} />
          </div>
        )}

        {shownTab === 'forecast' && (
          <div className="flex-1 min-h-0 overflow-y-auto pt-4">
            <p className="font-serif italic text-[15px] text-star-2 mb-4">From the predictive model, for the next stretch of this universe.</p>
            <ThreatForecast universeId={universe?._id} />
          </div>
        )}
      </div>
    </Sheet>
  );
};
