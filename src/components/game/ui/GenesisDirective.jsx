// src/components/game/ui/GenesisDirective.jsx
//
// The visible face of the Genesis Directive (see game/firstSession.js). A slim
// checklist in the HUD's left column that guides a first-session warden through
// the core loop and then vanishes forever. Progressive disclosure: only the
// current step shows its full instruction, so it never becomes a wall of text.
//
// This component owns the arc's whole lifecycle - it evaluates the universe on
// load (considerStart), keeps the state beats in sync every refresh
// (syncUniverse), and speaks the Curator's induction/closing lines - so the
// rest of the app needs no wiring. Phaser posts the motion beats via markBeat.
//
// It sits IN FLOW in the HUD's left column, in the slot the Daily Survey card
// takes after the arc, so it can't overlap that column on short screens.
//
// `onComplete` fires once when the arc ends, finished or skipped: the hand-off
// to the hunt (PhaserGame grants the first lead).
import { useEffect, useRef } from 'react';
import {
  GENESIS_BEATS,
  considerStart,
  syncUniverse,
  dismissGenesis,
} from '../firstSession';
import { narrate, CURATOR } from '../narrator';
import { useGenesis } from './useGenesis';

export const GenesisDirective = ({ universe, onComplete }) => {
  const snap = useGenesis();
  const finishedRef = useRef(false);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  // Evaluate on universe id change. The spoken opening now belongs to the
  // scripted First Light sequence (scene-side); the checklist here stays as
  // silent visual reinforcement, so the Curator doesn't welcome you twice.
  const uid = universe?._id || universe?.id;
  useEffect(() => {
    if (universe) considerStart(universe);
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (universe) syncUniverse(universe);
  }, [universe]);

  // On completion: the Curator's closing line, a beat to savor the flourish,
  // then dismiss for good and hand off to the hunt.
  useEffect(() => {
    if (snap.finished && !finishedRef.current) {
      finishedRef.current = true;
      narrate(CURATOR.genesis.complete);
      const t = setTimeout(() => {
        dismissGenesis();
        completeRef.current?.();
      }, 5200);
      return () => clearTimeout(t);
    }
  }, [snap.finished]);

  const skip = () => {
    dismissGenesis();
    completeRef.current?.();
  };

  if (!snap.active) return null;

  const currentId = GENESIS_BEATS.find((b) => !snap.done.has(b.id))?.id ?? null;

  return (
    <div className="w-[300px] pointer-events-auto">
      <div className="flex items-baseline justify-between">
        <div className="font-serif text-[18px] text-star">Genesis directive</div>
        <div className="text-[14px] tabular-nums text-star-2">
          {snap.done.size} of {GENESIS_BEATS.length}
        </div>
      </div>

      {snap.finished ? (
        <div className="mt-2">
          <div className="text-[15px] text-oiii">The loop is yours</div>
          <p className="font-serif italic text-[15px] leading-snug text-star-2 mt-0.5">
            Now the universe is only as small as you let it be. Go deep.
          </p>
        </div>
      ) : (
        <div className="mt-1.5">
          {GENESIS_BEATS.map((b) => {
            const done = snap.done.has(b.id);
            const active = b.id === currentId;
            return (
              <div key={b.id} className="py-1">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-block h-3.5 w-3.5 shrink-0 rounded-full border ${
                      done ? 'border-oiii bg-oiii/30' : active ? 'border-sodium' : 'border-star/25'
                    }`}
                  />
                  <span className={`text-[15px] ${done ? 'text-star-3 line-through' : active ? 'text-star' : 'text-star-3'}`}>
                    {b.label}
                  </span>
                  {active && <span className="ml-auto text-[14px] text-sodium">{b.hint}</span>}
                </div>
                {active && (
                  <p className="mt-1 pl-6 font-serif text-[15px] leading-snug text-star-2">{b.instruction}</p>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={skip}
            className="mt-1.5 text-[14px] text-star-3 transition-colors hover:text-star-2"
          >
            Skip the induction
          </button>
        </div>
      )}
    </div>
  );
};
