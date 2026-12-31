// src/components/game/ui/PurposePanel.jsx
//
// The north star, always on screen. EternaVerse's main goal is The Ascension:
// raise a chosen people to Type III before the universe dies. A new player used
// to ask "what am I working toward?"; this answers it at a glance - the goal,
// your chosen people's climb up the Kardashev ladder, the next thread of the
// Long Directive, and your cross-universe Warden rank.
import { civDesignation } from '../utils';
import { Key } from './primitives';
import { getWarden, getDirectivesDone } from '../wardenProgress';
import { currentDirective, directiveProgress } from '../content/directives';

const TIERS = ['Type0', 'Type1', 'Type2', 'Type3'];
const TIER_LABEL = { Type0: '0', Type1: 'I', Type2: 'II', Type3: 'III' };
const BANDS = { Type0: [0, 20], Type1: [20, 50], Type2: [50, 80] };

// Overall climb 0..1 across the whole ladder (each tier is a third of the bar).
const overallProgress = (civ) => {
  const idx = TIERS.indexOf(civ.type);
  if (idx < 0) return 0;
  if (civ.type === 'Type3') return 1;
  const [lo, hi] = BANDS[civ.type] || [0, 100];
  const within = Math.max(0, Math.min(1, ((civ.technology || 0) - lo) / (hi - lo)));
  return Math.min(1, (idx + within) / 3);
};

export const PurposePanel = ({ universe, inducting = false }) => {
  const cs = universe?.currentState;
  if (!cs) return null;

  // Read per render: it advances on universe sync (PhaserGame), which is also
  // what re-renders this panel. Cheap - one small localStorage parse.
  const arcDone = getDirectivesDone();
  const next = currentDirective(arcDone);
  const arc = directiveProgress(arcDone);

  const chosen = (universe.civilizations || []).find((c) => c.id === universe.chosenCivId && !c.extinct);
  const warden = getWarden();
  const ascended = (universe.legacies || []).length;

  // Unboxed, like the rest of the HUD column: the era and age it used to repeat
  // sit just above it in PrimaryInstrument.
  return (
    <div className="w-[300px] pointer-events-auto">
      <div className="font-serif text-[18px] text-star leading-tight">The Ascension</div>
      {chosen ? (
        <div className="mt-1.5">
          <div className="flex items-baseline justify-between text-[15px]">
            <span className="text-star">{civDesignation(chosen.id)}</span>
            <span className="text-sodium">Type {TIER_LABEL[chosen.type]}</span>
          </div>
          {/* Kardashev ladder 0 -> III */}
          <div className="flex items-center gap-1.5 mt-1.5">
            {TIERS.map((t, i) => {
              const reached = TIERS.indexOf(chosen.type) >= i;
              return (
                <div key={t} className="flex items-center gap-1 flex-1">
                  <div className={`h-[3px] flex-1 rounded-[1px] ${reached ? 'bg-sodium' : 'bg-star/15'}`} />
                  <span className={`text-[13px] ${reached ? 'text-sodium' : 'text-star-3'}`}>{TIER_LABEL[t]}</span>
                </div>
              );
            })}
          </div>
          <div className="h-[2px] bg-star/15 rounded-[1px] overflow-hidden mt-1.5">
            <div className="h-full bg-sodium" style={{ width: `${overallProgress(chosen) * 100}%` }} />
          </div>
          <p className="font-serif text-[15px] text-star-2 mt-1.5 leading-snug">
            {chosen.type === 'Type3'
              ? 'Transcendent. Their legacy is written.'
              : 'Shepherd them to Type III before this universe ends.'}
          </p>
        </div>
      ) : (
        <div className="mt-1">
          <p className="font-serif text-[15px] text-star-2 leading-snug">
            Raise a people from first fire to the stars, before the universe dies.
          </p>
          {/* During the induction the Genesis Directive carries this step in
              order; a second instruction would compete with it. */}
          {!inducting && (
            <p className="text-[15px] text-sodium mt-1 leading-snug">
              Champion a civilization to begin. Locate one <Key>B</Key> and hail it <Key>G</Key>
            </p>
          )}
        </div>
      )}

      {/* The Long Directive (content/directives.js): after the induction, the
          game's next thread, always one line away. */}
      {!inducting && next && (
        <div className="mt-3">
          <div className="flex items-baseline justify-between text-[14px] text-star-2">
            <span>Next</span>
            <span className="tabular-nums">{arc.done} of {arc.total}<Key>O</Key></span>
          </div>
          <div className="font-serif text-[16px] text-star leading-snug mt-0.5">
            {next.label} <span className="text-star-2">{next.hint}</span>
          </div>
        </div>
      )}

      <div className="mt-3 flex items-baseline justify-between text-[14px]">
        <span className="text-star-2">{warden.title}</span>
        <span className="text-star-3 tabular-nums">
          {ascended > 0 ? `${ascended} ascended here, ` : ''}{warden.ascensions} lifetime
        </span>
      </div>
    </div>
  );
};
