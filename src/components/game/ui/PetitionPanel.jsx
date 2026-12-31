// src/components/game/ui/PetitionPanel.jsx
//
// A civilization's petition to the player - pushed by the backend
// (utils/petitionSystem.js) when a civ you've met needs an answer. The civ is
// the actor here; you choose, and the server applies the outcome. Options that
// cost research name the price; the server re-validates it.
import { useState } from 'react';
import { SECTORS_PER_STEP, petitionStepsLeft } from '../world/travelConfig';
import { Sheet } from './Sheet';
import { Button } from './primitives';

const PERSONALITY = {
  militant: { label: 'militant', cls: 'text-halpha' },
  devout: { label: 'devout', cls: 'text-sodium' },
  scholarly: { label: 'scholarly', cls: 'text-hbeta' },
  mercantile: { label: 'mercantile', cls: 'text-oiii' },
  insular: { label: 'insular', cls: 'text-star-2' },
};

const KIND_LABEL = {
  crisis: 'A distress call',
  aid: 'A plea for aid',
  threat: 'An ultimatum',
  tribute: 'An offering',
  knowledge: 'An exchange',
};

export const PetitionPanel = ({ petition, onRespond, onClose, simStep }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  if (!petition) return null;

  const persona = PERSONALITY[petition.personality] || PERSONALITY.insular;

  const choose = async (optionId) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    const data = await onRespond(petition.civId, petition.id, optionId);
    setBusy(false);
    if (!data?.ok) setErr(data?.error || 'The transmission failed. Choose again.');
    // On success the parent updates the universe, which clears this petition.
  };

  // Travel is the clock: the deadline is in steps, and steps are flight.
  const stepsLeft = simStep !== undefined ? petitionStepsLeft(petition, simStep) : null;

  return (
    <Sheet
      isOpen
      onClose={busy ? () => {} : onClose}
      title={petition.civName}
      footer={
        <Button variant="quiet" onClick={onClose} disabled={busy}>Decide later</Button>
      }
    >
      <div className="-mt-1 text-[16px] text-star-2">
        <span className="text-sodium">Incoming transmission.</span> {KIND_LABEL[petition.kind] || 'A petition'}, from a{' '}
        <span className={persona.cls}>{persona.label}</span> people.
      </div>

      <blockquote className="mt-5 font-serif italic font-light text-[21px] leading-relaxed text-star max-w-[560px]">
        &ldquo;{petition.text}&rdquo;
      </blockquote>
      {stepsLeft !== null && (
        <p className="mt-3 text-[15px] text-star-2">
          Answer within {stepsLeft} {stepsLeft === 1 ? 'step' : 'steps'}, about {stepsLeft * SECTORS_PER_STEP} sectors of flight.
        </p>
      )}

      <div className="mt-6">
        {(petition.options || []).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => choose(opt.id)}
            disabled={busy}
            className="block w-full text-left -ml-3 pl-2.5 py-3 border-l-2 border-transparent border-t border-t-star/[0.07] first:border-t-0 enabled:hover:border-l-star enabled:hover:bg-star/[0.05] text-[17px] font-medium text-star disabled:text-star-3 transition-colors"
          >
            {opt.label}
          </button>
        ))}
      </div>

      {err && <p className="mt-3 text-[15px] text-halpha">{err}</p>}
    </Sheet>
  );
};
