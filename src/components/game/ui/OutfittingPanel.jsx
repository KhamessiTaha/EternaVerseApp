// src/components/game/ui/OutfittingPanel.jsx
//
// Ship outfitting overlay ([U]): spend research points on upgrade tracks.
// The server owns cost/validation; this panel disables what it already
// knows can't be bought, and surfaces the server's reason if a purchase
// still fails (e.g. raced against another tab).
import { useState } from 'react';
import { UPGRADE_TRACKS } from '../content/upgradeCatalog.js';
import { DOCTRINE_CHOICES } from '../content/doctrineCatalog.js';
import { requirementFor, canAfford } from '../content/recipes.js';
import { MATERIALS } from '../world/materials.js';
import { playSfx } from '../audio.js';
import { Sheet, SheetSection } from './Sheet';
import { Button, Key, Segments } from './primitives';

// Catalogue lines arrive with or without their sign ("+50% range", "−30% scan
// time", "10% top speed"); keep the one they carry, add one only when missing.
const signed = (text, sign) => (/^[+−-]/.test(text.trim()) ? text.trim() : `${sign}${text.trim()}`);

export const OutfittingPanel = ({ isOpen, onClose, universe, onPurchase, onSetDoctrine }) => {
  const [busyTrack, setBusyTrack] = useState(null);
  const [error, setError] = useState(null);
  const [busyDoctrine, setBusyDoctrine] = useState(false);

  if (!isOpen) return null;

  const points = universe?.research?.points ?? 0;
  const upgrades = universe?.upgrades || {};
  const materials = universe?.materials || {};
  const currentDoctrine = universe?.doctrine || 'none';
  // Total matter on hand, for the header. A bare count answers the question a
  // player actually has here - "do I have anything to build with?" - without
  // making them close this and open the Materials panel to find out.
  const heldUnits = Object.values(materials).reduce(
    (sum, n) => sum + (Number.isFinite(Number(n)) ? Number(n) : 0), 0
  );

  const handleDoctrine = async (id) => {
    if (busyDoctrine || id === currentDoctrine || !onSetDoctrine) return;
    setBusyDoctrine(true);
    setError(null);
    try {
      const data = await onSetDoctrine(id);
      if (data && !data.ok) {
        playSfx('uiDenied');
        setError(data.error || 'The doctrine could not be changed. Try again in a moment.');
      } else {
        playSfx('install');
      }
    } finally {
      setBusyDoctrine(false);
    }
  };

  const handleBuy = async (track) => {
    if (busyTrack) return;
    setBusyTrack(track);
    setError(null);
    try {
      const data = await onPurchase(track);
      if (data && !data.ok) {
        playSfx('uiDenied');
        setError(data.error || 'The upgrade was not installed. Try again in a moment.');
      } else {
        playSfx('install');
      }
    } finally {
      setBusyTrack(null);
    }
  };

  return (
    // Named for what it does. This IS the crafting bench - Mk2 and Mk3 are
    // built from harvested matter - but it was called "Outfitting / Ship
    // Systems" and showed only RP, so players with a full hold never opened it
    // looking for crafting. Both currencies sit in the lede, because both are
    // spent here: research designs the part, matter builds it.
    <Sheet
      isOpen
      onClose={onClose}
      title="Crafting and outfitting"
      closeKey="U"
      lede={
        <>
          You hold <span className="text-sodium tabular-nums">{points} research</span> and{' '}
          <span className="text-oiii tabular-nums">{heldUnits} units of matter</span>. Research designs a part; matter builds it.
        </>
      }
      footer={
        <p className="text-[14px] text-star-3 leading-relaxed">
          Earn research by scanning galaxies, nebulae and anomalies <Key>V</Key>. Upgrades last for this universe; a doctrine can be changed any time.
        </p>
      }
    >
      {error && <p className="mb-3 text-[15px] text-halpha">{error}</p>}

      <SheetSection title="Ship systems">
        {Object.entries(UPGRADE_TRACKS).map(([track, info]) => {
          const level = upgrades[track] || 0;
          const maxLevel = info.costs.length;
          const maxed = level >= maxLevel;
          const cost = maxed ? null : info.costs[level];
          // RP researches the design; matter builds the thing. Mk 1 needs
          // none, so early game reads exactly as it did.
          const requirement = maxed ? null : requirementFor(track, level);
          const matter = canAfford(materials, requirement);
          const affordable = !maxed && points >= cost && matter.ok;
          const busy = busyTrack === track;

          return (
            <div key={track} className="flex items-center gap-5 py-3.5 border-t border-star/[0.07] first:border-t-0">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-0.5">
                  <span className="text-[17px] font-medium text-star">{info.label}</span>
                  <Segments count={maxLevel} filled={level} color="sodium" width={16} height={4} />
                </div>
                <div className="text-[15px] text-oiii">{info.effect}</div>
                <div className="font-serif italic text-[14px] text-star-3 mt-0.5">{info.flavor}</div>

                {/* The matter bill, itemised. Shortfalls are shown in red
                    with what you hold, so a gate reads as "go and get two
                    more gold" rather than a dead button. */}
                {requirement && (
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[14px] tabular-nums">
                    {Object.entries(requirement).map(([id, need]) => {
                      const held = materials[id] || 0;
                      const short = held < need;
                      return (
                        <span key={id} className={short ? 'text-halpha' : 'text-star-2'}>
                          {MATERIALS[id]?.label || id} {held} of {need}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {maxed ? (
                <span className="shrink-0 text-[15px] text-star-3">Fully built</span>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => handleBuy(track)}
                  disabled={!affordable || busy}
                  className="shrink-0 tabular-nums"
                >
                  {busy ? 'Installing' : `Build Mk ${level + 1}, ${cost} research`}
                </Button>
              )}
            </div>
          );
        })}
      </SheetSection>

      {/* Doctrine: the build-identity layer. Mutually exclusive, real
          tradeoffs - pick who you ARE, not just bigger numbers. */}
      <SheetSection title="Doctrine" note="One at a time, free to switch">
        {DOCTRINE_CHOICES.map((doc) => {
          const active = doc.id === currentDoctrine;
          return (
            <button
              key={doc.id}
              onClick={() => handleDoctrine(doc.id)}
              disabled={busyDoctrine}
              className={`w-full text-left flex items-start gap-3.5 py-3 border-t border-star/[0.07] first:border-t-0 transition-colors disabled:opacity-70 ${
                active ? '' : 'hover:bg-star/[0.03]'
              }`}
            >
              <span
                className={`mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full border ${
                  active ? 'border-sodium bg-sodium' : 'border-star/40'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-3">
                  <span className={`text-[17px] ${active ? 'text-star font-medium' : 'text-star-2'}`}>{doc.label}</span>
                  {active && <span className="text-[14px] text-sodium">Active</span>}
                </div>
                <div className="font-serif italic text-[15px] text-star-3 mt-0.5">{doc.tagline}</div>
                {(doc.boons?.length || doc.banes?.length) ? (
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[14px]">
                    {doc.boons.map((b) => (
                      <span key={b} className="text-oiii">{signed(b, '+')}</span>
                    ))}
                    {doc.banes.map((b) => (
                      <span key={b} className="text-halpha">{signed(b, '−')}</span>
                    ))}
                  </div>
                ) : (
                  <div className="mt-1.5 text-[14px] text-star-3">No bonuses, no penalties.</div>
                )}
              </div>
            </button>
          );
        })}
      </SheetSection>
    </Sheet>
  );
};
