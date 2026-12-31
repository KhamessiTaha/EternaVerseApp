// src/components/game/ui/MissionsPanel.jsx
//
// Objectives ([O]): the Long Directive that runs across every universe, then
// this universe's three active missions with live progress, claim buttons, and
// the claimed count. Progress is computed client-side from the same universe
// state the server validates against (metric readers mirror
// utils/missionSystem.js) - the server remains the authority on the claim.
import { useState } from 'react';
import { playSfx } from '../audio.js';
import { DIRECTIVES, currentDirective, directiveProgress } from '../content/directives.js';
import { getDirectivesDone } from '../wardenProgress.js';
import { Sheet, SheetSection } from './Sheet';
import { Button } from './primitives';

// Mirror of the backend's METRICS in utils/missionSystem.js - display only
const METRICS = {
  anomaliesResolved: (u) => u.metrics?.anomaliesResolved || 0,
  discoveries: (u) => u.research?.discoveryCount || 0,
  classesDiscovered: (u) => (u.research?.classesDiscovered || []).length,
  civsObserved: (u) => (u.civilizations || []).filter((c) => c.observed).length,
  uplifts: (u) => (u.civilizations || []).reduce((s, c) => s + (c.uplifts || 0), 0),
  pacifies: (u) => (u.civilizations || []).reduce((s, c) => s + (c.pacifies || 0), 0),
  researchEarned: (u) => Math.floor(u.research?.totalEarned || 0),
  rareFinds: (u) => (u.discoveries || []).filter((d) => d.rarity === "rare" || d.rarity === "exceptional").length,
  worshippers: (u) => (u.civilizations || []).filter(
    (c) => !c.extinct && (c.type === "Type0" || c.type === "Type1") && (c.relationship || 0) >= 0.45
  ).length,
  ageMyr: (u) => Math.floor((u.currentState?.age || 0) / 1e6),
  warsBrokered: (u) => u.metrics?.warsBrokered || 0,
};

export const progressOf = (universe, mission) => {
  const value = METRICS[mission.metric] ? METRICS[mission.metric](universe) : 0;
  const needed = mission.target - mission.baseline;
  return { done: Math.max(0, Math.min(needed, value - mission.baseline)), needed };
};

export const MissionsPanel = ({ isOpen, onClose, universe, onClaim }) => {
  // The cross-universe arc. Read on open rather than subscribed: it advances on
  // universe sync, and this panel is only ever looked at, not lived in.
  const arcDone = new Set(getDirectivesDone());
  const arcProgress = directiveProgress(arcDone);
  const currentArc = currentDirective(arcDone);

  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const missions = universe?.missions || [];
  const activeMissions = missions.filter((m) => m.status === 'active');
  const claimedCount = missions.filter((m) => m.status === 'claimed').length;

  const claim = async (missionId) => {
    if (busyId) return;
    setBusyId(missionId);
    setError(null);
    try {
      const data = await onClaim(missionId);
      if (data?.ok) {
        playSfx('minigameWin');
      } else {
        setError(data?.error || 'The claim failed. Try again in a moment.');
        playSfx('uiDenied');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="Objectives"
      closeKey="O"
      lede={`What the Curator is asking of you now. ${claimedCount} ${claimedCount === 1 ? 'objective' : 'objectives'} completed in this universe.`}
      footer={
        <p className="font-serif italic text-[14px] text-star-3">
          Claiming an objective issues a new one. Rewards flow into your research.
        </p>
      }
    >
      {error && <p className="mb-3 text-[15px] text-halpha">{error}</p>}

      {/* The Long Directive: the arc that runs across every universe you are
          ever handed. It sits ABOVE the rotating missions because those are
          this cosmos's errands, and this is the reason you're here at all.
          Only the current beat shows its instruction - eight paragraphs of
          fiction at once is a wall, not a thread. */}
      <SheetSection title="The Long Directive" note={`${arcProgress.done} of ${arcProgress.total}`}>
        {arcProgress.complete ? (
          <div>
            <div className="text-[16px] font-medium text-oiii mb-1">The whole arc, done</div>
            <p className="font-serif italic text-[16px] leading-relaxed text-star-2">
              You have done everything this universe knows how to ask of you. What you do next is your own idea,
              which was always the point.
            </p>
          </div>
        ) : (
          <div>
            {DIRECTIVES.map((d) => {
              const done = arcDone.has(d.id);
              const active = d.id === currentArc?.id;
              if (!done && !active) {
                // Unreached beats stay as titles only: a spine you can see the
                // length of, without spoiling what each one asks.
                return <div key={d.id} className="py-1 pl-[26px] text-[15px] text-star-3">{d.label}</div>;
              }
              return (
                <div key={d.id} className="py-1.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className={`w-4 shrink-0 text-[14px] ${done ? 'text-oiii' : 'text-sodium'}`}>{done ? '✓' : '•'}</span>
                    <span className={`text-[16px] ${done ? 'text-star-3 line-through' : 'text-star font-medium'}`}>{d.label}</span>
                    {active && <span className="ml-auto text-[14px] text-sodium">{d.hint}</span>}
                  </div>
                  {active && (
                    <p className="mt-1 pl-[26px] font-serif text-[15px] leading-relaxed text-star-2">{d.instruction}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SheetSection>

      <SheetSection title="This universe">
        {activeMissions.length === 0 && (
          <p className="font-serif text-[16px] text-star-2">
            No objectives yet. They are issued as the universe evolves.
          </p>
        )}
        {activeMissions.map((mission) => {
          const { done, needed } = progressOf(universe, mission);
          const complete = done >= needed;
          const busy = busyId === mission.id;

          return (
            <div key={mission.id} className="py-3.5 border-t border-star/[0.07] first:border-t-0">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-[17px] font-medium text-star">{mission.title}</span>
                <span className="text-[14px] text-sodium tabular-nums shrink-0">{mission.reward} research</span>
              </div>
              <div className="font-serif text-[15px] text-star-2 mt-0.5 mb-2.5">{mission.description}</div>

              <div className="flex items-center gap-4">
                <div className="flex-1 h-[2px] bg-star/15">
                  <div className={`h-full ${complete ? 'bg-oiii' : 'bg-sodium'}`} style={{ width: `${(done / needed) * 100}%` }} />
                </div>
                <span className="text-[14px] text-star-2 tabular-nums w-16 text-right">{done} of {needed}</span>
                <Button variant={complete ? 'primary' : 'secondary'} disabled={!complete || busy} onClick={() => claim(mission.id)}>
                  {busy ? 'Claiming' : 'Claim'}
                </Button>
              </div>
            </div>
          );
        })}
      </SheetSection>
    </Sheet>
  );
};
