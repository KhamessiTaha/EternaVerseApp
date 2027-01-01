// src/components/game/ui/DevPanel.jsx
//
// Admin-only dev/test tools ([K], rendered only when the logged-in user has
// isAdmin). This gate is cosmetic - the server re-checks the admin flag
// against the database on every request, so nothing here is trusted.
import { useState } from 'react';
import { Sheet, SheetSection } from './Sheet';
import { missingVoiceChunks } from '../curator/voice.js';

// Server actions, grouped by what they test.
const SERVER_GROUPS = [
  {
    title: 'Time and research',
    actions: [
      // Small increments: a stability crisis resolves in ~15-30 steps, so 50/200
      // jumps blow past the whole drain->critical->collapse arc in one shot. These
      // let you walk it and resolve anomalies between jumps.
      { label: 'Fast-forward 3 steps', action: 'fast-forward', payload: { steps: 3 } },
      { label: 'Fast-forward 10 steps', action: 'fast-forward', payload: { steps: 10 } },
      { label: 'Fast-forward 30 steps', action: 'fast-forward', payload: { steps: 30 } },
      { label: 'Grant 500 research', action: 'grant-research', payload: { points: 500 } },
      { label: 'Grant 5000 research', action: 'grant-research', payload: { points: 5000 } },
      { label: 'Spawn 3 anomalies nearby', action: 'spawn-anomalies', payload: { count: 3 } },
    ],
  },
  {
    title: 'Peoples and war',
    actions: [
      { label: 'Spawn 2 civilizations nearby', action: 'spawn-civilizations', payload: { count: 2 } },
      // Tier gates where a people is MET and what it can field, so each tier needs
      // its own spawn: Type 0 has no ships, Type I keeps light craft on a planet,
      // Type II holds a star (Dyson swarm + cruisers), Type III spans a galaxy.
      { label: 'Spawn a Type I civ (planet-bound, light craft)', action: 'spawn-civilizations', payload: { count: 1, civType: 'Type1' } },
      { label: 'Spawn a Type II civ (Dyson swarm, cruisers)', action: 'spawn-civilizations', payload: { count: 1, civType: 'Type2' } },
      { label: 'Spawn a Type III civ (galactic, dreadnoughts)', action: 'spawn-civilizations', payload: { count: 1, civType: 'Type3' } },
      { label: 'Spawn a hostile Type II (its fleet attacks on sight)', action: 'spawn-civilizations', payload: { count: 1, civType: 'Type2', disposition: 'hostile' } },
      { label: 'Spawn a worshipping civ (tribute, halo)', action: 'spawn-civilizations', payload: { count: 1, disposition: 'worship' } },
      { label: 'Spawn a hostile civ (fires missiles)', action: 'spawn-civilizations', payload: { count: 1, disposition: 'hostile' } },
      { label: 'Start a war between the 2 newest civs', action: 'start-war', payload: {} },
      // One click for the whole fleet-combat loop: two Type II powers next door,
      // already at war. Raid waves, escorts, bombardment and extinction all follow
      // from this without any further setup.
      { label: 'Stage a siege (2 Type II civs at war, nearby)', action: 'stage-siege', payload: {} },
      // The SCRIPTED opening siege fires on its own: meet any civ, then wait for a
      // travelled step. This re-arms it (drops the scripted war + its two civs) so
      // the real new-player trigger can be tested more than once.
      { label: 'Re-arm the scripted first siege (then meet a civ and fly 3 sectors)', action: 'reset-opening-siege', payload: {} },
    ],
  },
  {
    title: 'Matter and eras',
    actions: [
      // Material era gates climb over hundreds of steps, so a fresh universe can
      // NEVER show you gold, uranium or a kilonova. These make that reachable.
      { label: 'Era: young (only hydrogen and helium)', action: 'set-era', payload: { metallicity: 0, stellarGenerations: 0, blackHoleCount: 0 } },
      { label: 'Era: enriched (unlocks carbon, oxygen, iron)', action: 'set-era', payload: { metallicity: 0.2, stellarGenerations: 2, blackHoleCount: 0 } },
      // blackHoleCount is what gates the two tier-5 materials now (stellarGenerations
      // saturates by step 25 and could never gate anything). A real run reaches
      // ~1e17 black holes, so these numbers are the eras they name, not round ones.
      { label: 'Era: r-process (unlocks gold, platinum, uranium)', action: 'set-era', payload: { metallicity: 0.5, stellarGenerations: 3, blackHoleCount: 1e15 } },
      { label: 'Era: mature (unlocks everything, degenerate and Hawking too)', action: 'set-era', payload: { metallicity: 0.8, stellarGenerations: 6, blackHoleCount: 1e17 } },
      { label: 'Grant 20 of every material (test Mk 2 and Mk 3 crafting)', action: 'grant-materials', payload: { amount: 20 } },
    ],
  },
];

// Session-local effects that never touch the server (hull is client state)
const CLIENT_GROUPS = [
  {
    title: 'Your ship',
    actions: [
      { label: 'Damage hull by 50 (test the HUD and armour)', action: 'damage-hull' },
      { label: 'Destroy the ship (test the death cinematic)', action: 'destroy-ship' },
      { label: 'Repair hull to full', action: 'repair-hull' },
      { label: 'Next ship hull (this session only, ignores unlocks)', action: 'cycle-hull' },
    ],
  },
  {
    title: 'Events and situations',
    actions: [
      // Cosmic events roll every 70-130s and the kilonova needs a 12% win on top
      // of an era gate - not a testing loop.
      { label: 'Force a kilonova (gold, platinum, uranium; needs the r-process era)', action: 'force-event:merger' },
      { label: 'Force a supernova (iron)', action: 'force-event:supernova' },
      { label: 'Force a derelict', action: 'force-event:derelict' },
      { label: 'Board a derelict now (the interior)', action: 'board-derelict' },
      { label: 'Force a comet (sample its ices)', action: 'force-event:comet' },
      // Situations are 7 minutes to the first, then 15-20 apart.
      { label: 'Force situation: cascade failure', action: 'force-situation:cascade' },
      { label: 'Force situation: distress call (needs a live siege)', action: 'force-situation:distress' },
      { label: 'Force situation: anomalous signature', action: 'force-situation:windfall' },
    ],
  },
  {
    title: 'Resets',
    actions: [
      { label: 'Reset minigame personal bests (re-test the new-best moment)', action: 'reset-bests' },
      // Certification is account-wide and permanent by design, so without this the
      // only way to replay the learn -> go-quiet arc is a fresh account.
      { label: 'Reset classify certification (re-test learning, then going quiet)', action: 'reset-classify' },
      { label: 'Certify every morphology now (see the prompt go quiet)', action: 'certify-classify' },
      { label: 'Reset the Long Directive (replay the arc from the first beat)', action: 'reset-directives' },
    ],
  },
];

// Watch any death cinematic on demand. Waiting for a real collapse to tune six
// seven-second animations is not a workflow - same reasoning as the minigame
// launcher below. Purely visual: nothing is saved, the universe is untouched,
// and the "already seen" flag is not set.
const ENDINGS = [
  { label: 'Unravelled (instability collapse)', key: 'instability-collapse' },
  { label: 'Heat death', key: 'heat-death' },
  { label: 'The dark era (stellar death)', key: 'stellar-death' },
  { label: 'Torn apart (big rip)', key: 'big-rip' },
  { label: 'Collapse (big crunch)', key: 'big-crunch' },
  { label: 'Maximum entropy', key: 'maximum-entropy' },
];

// Launch any anomaly minigame directly at a chosen severity - feel/difficulty
// testing without hunting a matching anomaly. No server resolve (no reward).
const MINIGAMES = [
  { label: 'Gravity well (black hole merger)', key: 'GravityWellScene' },
  { label: 'Einstein ring (dark matter, cosmic string)', key: 'EinsteinRingScene' },
  { label: 'Cascade reaction (supernova chain)', key: 'CascadeReactionScene' },
  { label: 'Waveform collapse (quantum fluctuation, tunneling)', key: 'WaveformCollapseScene' },
  { label: 'Expansion containment (dark energy surge)', key: 'ExpansionContainmentScene' },
  { label: 'Structural realignment (galactic collision)', key: 'StructuralRealignmentScene' },
  { label: 'Polarity balance (magnetic reversal)', key: 'PolarityBalanceScene' },
  { label: 'Fast radio burst (cosmic void)', key: 'FastRadioBurstScene' },
  { label: 'Pulsar glitch', key: 'PulsarGlitchScene' },
  { label: 'Strange matter (strangelet)', key: 'StrangeMatterScene' },
];

// One action per line, plain text: this is a tool list, not a menu to admire.
const ActionRow = ({ children, onClick, disabled }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="block w-full text-left py-1.5 text-[15px] text-star-2 hover:text-star disabled:opacity-40 transition-colors"
  >
    {children}
  </button>
);

export const DevPanel = ({ isOpen, onClose, onDevAction, onClientAction }) => {
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState(null); // { ok, text }
  const [severity, setSeverity] = useState(3);

  if (!isOpen) return null;

  const launchMinigame = (key) => {
    const ok = onClientAction?.(`launch-minigame:${key}:${severity}`);
    // Close the panel so the full-screen minigame is actually visible.
    if (ok) onClose?.();
    else setLastResult({ ok: false, text: `${key} did not launch: the scene is not ready. Hard-refresh the tab.` });
  };

  // Fast-forward returns the stability trajectory so a jump's effect on the
  // reservoir is visible without opening the meter - "0.850 -> 0.494 (-0.356)".
  const formatFastForward = (data) => {
    const s = data.stability;
    const delta = s.after - s.before;
    const sign = delta >= 0 ? '+' : '';
    const trajectory = `${s.before.toFixed(3)} → ${s.after.toFixed(3)} (${sign}${delta.toFixed(3)})`;
    const end = data.ended ? `; the universe ended (${data.endCondition})` : '';
    return `Moved ${data.steps} steps. Stability ${trajectory}, ceiling ${s.ceiling.toFixed(2)}, ${s.activeAnomalies} anomalies, critical ${s.criticalSteps} of ${s.crisisWindow}${end}.`;
  };

  const run = async (action, payload) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await onDevAction(action, payload);
      if (data?.ok && data.stability) {
        setLastResult({ ok: true, text: formatFastForward(data) });
      } else {
        setLastResult(
          data?.ok
            ? { ok: true, text: `Done: ${action} ${JSON.stringify(payload)}` }
            : { ok: false, text: `Failed: ${data?.error || 'unknown error'}` }
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const runClient = (action) => {
    const ok = onClientAction?.(action);
    setLastResult(ok
      ? { ok: true, text: `Done: ${action} (this session)` }
      : { ok: false, text: `${action} failed: the scene is not ready or the code is stale. Reload the tab.` });
  };

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="Dev console"
      closeKey="K"
      lede="Admin only. The server checks your admin flag on every action."
      footer={
        <p className={`text-[14px] break-all ${lastResult ? (lastResult.ok ? 'text-oiii' : 'text-halpha') : 'text-star-3'}`}>
          {lastResult ? lastResult.text : 'Results show here.'}
        </p>
      }
    >
      {SERVER_GROUPS.map((g) => (
        <SheetSection key={g.title} title={g.title}>
          {g.actions.map((a) => (
            <ActionRow key={a.label} onClick={() => run(a.action, a.payload)} disabled={busy}>{a.label}</ActionRow>
          ))}
        </SheetSection>
      ))}

      {CLIENT_GROUPS.map((g) => (
        <SheetSection key={g.title} title={g.title} note="This session only">
          {g.actions.map((a) => (
            <ActionRow key={a.label} onClick={() => runClient(a.action)}>{a.label}</ActionRow>
          ))}
        </SheetSection>
      ))}

      <SheetSection title="Death cinematics" note="Visual only, nothing saved">
        {ENDINGS.map((e) => (
          <ActionRow
            key={e.key}
            onClick={() => {
              onClientAction?.(`preview-ending:${e.key}`);
              onClose?.();
            }}
          >
            {e.label}
          </ActionRow>
        ))}
      </SheetSection>

      <SheetSection title="Minigames" note="Feel and difficulty, no reward">
        <div className="flex items-baseline gap-4 mb-1">
          <span className="text-[14px] text-star-3">Severity</span>
          {[1, 2, 3, 4, 5].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSeverity(s)}
              className={`font-cond text-[15px] tabular-nums pb-0.5 border-b-2 transition-colors ${
                severity === s ? 'border-star text-star' : 'border-transparent text-star-3 hover:text-star-2'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        {MINIGAMES.map((mg) => (
          <ActionRow key={mg.key} onClick={() => launchMinigame(mg.key)}>
            {mg.label}, severity {severity}
          </ActionRow>
        ))}
      </SheetSection>

      {/* Lines shown with no baked voice file: generated names, or lines
          added since the last npm run bake:voice. */}
      <SheetSection title="Curator voice" note="This session only">
        <ActionRow
          onClick={() => {
            const list = missingVoiceChunks();
            navigator.clipboard?.writeText(list.join('\n')).catch(() => {});
            setLastResult({ ok: true, text: list.length ? `Copied ${list.length} unvoiced chunks. Bake with npm run bake:voice.` : 'Every line so far had its voice file.' });
          }}
        >
          Copy the unvoiced lines ({missingVoiceChunks().length})
        </ActionRow>
      </SheetSection>
    </Sheet>
  );
};
