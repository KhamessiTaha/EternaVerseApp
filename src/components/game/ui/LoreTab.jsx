// src/components/game/ui/LoreTab.jsx
//
// The Codex's Lore tab: what the warden has learned from the world's objects.
// Comet ices sampled, the forge's elements, remnants flown through, and the
// ship's logs recovered from derelicts, grouped by ship. Device-wide memory
// (lore/loreStore.js): it survives the world's death.
// Spec: docs/superpowers/specs/2027-01-01-lore-and-explosions-design.md
import { useEffect, useMemo, useState } from 'react';
import { getLore, subscribeLore } from '../lore/loreStore.js';
import { MOLECULES, lifeProgress, LIFE_COMPLETE_LINE } from '../content/cometChemistry.js';
import { FORGED } from '../content/forge.js';
import { Key } from './primitives';

// Logs arrive newest first; keep each ship together, ships in the order met.
const byShip = (logs) => {
  const ships = new Map();
  for (const l of logs) {
    const name = l.ship || 'An unnamed ship';
    if (!ships.has(name)) ships.set(name, []);
    ships.get(name).push(l);
  }
  // Inside a ship, read in order: the logs first (by index), the black box last.
  return [...ships.entries()].map(([ship, list]) => ({
    ship,
    logs: [...list].sort((a, b) => (a.blackBox ? 1 : 0) - (b.blackBox ? 1 : 0) || a.id.localeCompare(b.id)),
  }));
};

const Count = ({ n, of }) => (
  <span className="ml-3 text-[15px] text-star-2 tabular-nums">{of != null ? `${n} of ${of}` : n}</span>
);

export const LoreTab = () => {
  const [lore, setLore] = useState(() => getLore());
  useEffect(() => subscribeLore(() => setLore(getLore())), []);

  const known = useMemo(() => new Set(lore.molecules), [lore.molecules]);
  const elements = useMemo(() => new Set(lore.elements), [lore.elements]);
  const life = lifeProgress(lore.molecules);
  const ships = useMemo(() => byShip(lore.logs), [lore.logs]);
  const moleculesFound = MOLECULES.filter((m) => known.has(m.id)).length;

  return (
    <div>
      <p className="font-serif text-[16px] leading-relaxed text-star-2 max-w-[520px]">
        What the objects out there have told you. Worlds end; this stays with you, from one universe to the next.
      </p>

      <div className="grid grid-cols-2 gap-x-8 mt-4">
        <section className="py-4 border-t border-star/10">
          <h4 className="font-serif text-[21px] leading-tight text-star">
            Comet ices<Count n={moleculesFound} of={MOLECULES.length} />
          </h4>
          <p className="mt-1 font-serif italic text-[15px] leading-snug text-star-2">
            {life.complete
              ? LIFE_COMPLETE_LINE
              : `${life.have} of ${life.of} ingredients of life found. Skim a comet's head to sample what it carries.`}
          </p>
          <div className="mt-3 space-y-2">
            {MOLECULES.map((m) => {
              const have = known.has(m.id);
              return (
                <div key={m.id} className="flex gap-3">
                  <span className={`w-[76px] shrink-0 text-[15px] tabular-nums ${have ? 'text-oiii' : 'text-star-3'}`}>
                    {have ? m.formula : '?'}
                  </span>
                  <div className="min-w-0">
                    <div className={`text-[15px] ${have ? 'text-star' : 'text-star-3'}`}>
                      {have ? m.name : 'Not yet sampled'}
                      {have && m.life && <span className="ml-2 text-[13px] text-sodium">life</span>}
                    </div>
                    {have && <div className="text-[14px] text-star-2 leading-snug">{m.lore}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="py-4 border-t border-star/10">
          <h4 className="font-serif text-[21px] leading-tight text-star">
            The forge<Count n={FORGED.elements.filter((e) => elements.has(e.symbol)).length} of={FORGED.elements.length} />
          </h4>
          <p className="mt-1 font-serif italic text-[15px] leading-snug text-star-2">
            {elements.size
              ? FORGED.lede
              : 'Stay close to a dying star while it lasts, and you will see what it is made of.'}
          </p>
          <div className="mt-3 space-y-2">
            {FORGED.elements.map((e) => {
              const have = elements.has(e.symbol);
              return (
                <div key={e.symbol} className="flex gap-3">
                  <span className={`w-[36px] shrink-0 font-serif text-[18px] leading-6 ${have ? 'text-sodium' : 'text-star-3'}`}>
                    {have ? e.symbol : '?'}
                  </span>
                  <div className="min-w-0">
                    <div className={`text-[15px] ${have ? 'text-star' : 'text-star-3'}`}>{have ? e.name : 'Not yet seen'}</div>
                    {have && <div className="text-[14px] text-star-2 leading-snug">{e.where}</div>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 text-[15px] text-star-2">
            Remnants flown through<span className="ml-2 tabular-nums text-star">{lore.remnants}</span>
          </div>
          {elements.size > 0 && (
            <p className="mt-2 font-serif italic text-[14px] text-star-3">{FORGED.gold}</p>
          )}
        </section>
      </div>

      <section className="mt-6">
        <h4 className="font-serif text-[24px] leading-tight text-star">
          Ship&rsquo;s logs<Count n={ships.length === 1 ? '1 ship' : `${ships.length} ships`} />
          {lore.blackBoxes > 0 && (
            <span className="ml-3 text-[15px] text-sodium tabular-nums">
              {lore.blackBoxes} black {lore.blackBoxes === 1 ? 'box' : 'boxes'}
            </span>
          )}
        </h4>
        {ships.length === 0 ? (
          <p className="mt-2 font-serif text-[15px] leading-relaxed text-star-2">
            No logs yet. Dock alongside a derelict hulk and press<Key>F</Key>to board it. Its terminals still hold
            what the crew wrote.
          </p>
        ) : (
          <div className="mt-2 space-y-5">
            {ships.map(({ ship, logs }) => (
              <div key={ship} className="border-t border-star/[0.07] pt-3">
                <div className="font-serif text-[19px] text-star">{ship}</div>
                <div className="mt-2 space-y-3 max-w-[620px]">
                  {logs.map((l) => (
                    <div key={l.id} className={l.blackBox ? 'border-l-2 border-sodium/60 pl-3' : 'pl-3.5'}>
                      <div className={`text-[14px] ${l.blackBox ? 'text-sodium' : 'text-star-2'}`}>
                        {l.title}{l.author ? `, ${l.author}` : ''}
                      </div>
                      <p className="font-serif text-[15px] leading-relaxed text-star">{l.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
