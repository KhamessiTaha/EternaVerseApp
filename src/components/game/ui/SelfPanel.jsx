// src/components/game/ui/SelfPanel.jsx
//
// The Self: who the presence in the vessel is becoming. Shows Recollection, the
// Memories recovered so far (readable), a NUMBERLESS sense of the two pulls
// (understanding vs mastery), and the selves realized so far - the collection.
// Semi-visible: no explicit "trending toward X" until a self is actually realized.
import { useEffect, useState } from 'react';
import { getSelf, onSelfProgress } from '../wardenProgress';
import { memoryById } from '../content/memories';
import { REVELATIONS, AUTHORED_SELVES } from '../content/revelations';
import { insightById } from '../content/insights';
import { RECOLLECTION_BANDS, SUMMIT } from '../self/selfModel';
import { getPantheon } from '../../../api/userApi';
import { Sheet, SheetSection } from './Sheet';

export const SelfPanel = ({ isOpen, onClose }) => {
  const [self, setSelf] = useState(getSelf());
  useEffect(() => onSelfProgress(setSelf), []);

  // The pantheon lives on the account, not in this universe, so it's fetched
  // rather than read from local state. Refreshed on each open - a species may
  // have ascended since the last time the player looked.
  const [pantheon, setPantheon] = useState([]);
  useEffect(() => {
    if (!isOpen) return;
    let live = true;
    getPantheon().then((p) => { if (live) setPantheon(p || []); });
    return () => { live = false; };
  }, [isOpen]);

  if (!isOpen) return null;

  const nextBand = RECOLLECTION_BANDS.find((b) => b > self.recollection) || SUMMIT;
  const prevBand = [...RECOLLECTION_BANDS].reverse().find((b) => b <= self.recollection) || 0;
  const bandPct = Math.min(100, ((self.recollection - prevBand) / Math.max(1, nextBand - prevBand)) * 100);

  // Numberless "two pulls": a marker leaning between understanding and mastery.
  const und = self.affinity.observer + self.affinity.wanderer;
  const mas = self.affinity.gardener;
  const leanPct = und + mas === 0 ? 50 : (und / (und + mas)) * 100;

  const recovered = self.memoriesRecovered.map(memoryById).filter(Boolean);
  const insights = (self.insights || []).map(insightById).filter(Boolean);

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="The Self"
      closeKey="J"
      lede="Who wears the vessel, and who your choices are turning you into."
      footer={
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="font-serif text-[18px] text-star">
              Selves realized<span className="ml-2 text-[15px] text-star-2 tabular-nums">{self.realized.length} of {AUTHORED_SELVES.length}</span>
            </span>
            {self.complete && <span className="text-[15px] text-oiii">Anamnesis complete</span>}
          </div>
          <div className="flex gap-x-5 gap-y-1 flex-wrap">
            {AUTHORED_SELVES.map((id) => {
              const done = self.realized.includes(id);
              return (
                <span key={id} className={`text-[15px] ${done ? 'text-sodium' : 'text-star-3'}`}>
                  {done ? REVELATIONS[id].title : 'not yet realized'}
                </span>
              );
            })}
          </div>
        </div>
      }
    >
      <div className="mt-1">
        <div className="flex justify-between text-[14px] mb-1">
          <span className="text-star-2">Recollection</span>
          <span className="text-star tabular-nums">{self.recollection >= SUMMIT ? 'The summit' : `${Math.round(bandPct)}% to the next memory`}</span>
        </div>
        <div className="h-[2px] bg-star/15 overflow-hidden">
          <div className="h-full bg-sodium transition-all duration-500" style={{ width: `${bandPct}%` }} />
        </div>

        <div className="flex justify-between text-[14px] text-star-2 mt-5 mb-1.5">
          <span>Understanding</span><span>Mastery</span>
        </div>
        <div className="relative h-[2px] bg-star/15">
          <div
            className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-star -ml-[5px] transition-all duration-500"
            style={{ left: `${leanPct}%` }}
          />
        </div>
      </div>

      {insights.length > 0 && (
        <SheetSection title="Insights" note={`${insights.length} of 5`}>
          {insights.map((ins) => (
            <div key={ins.id} className="py-2.5 border-l-2 border-oiii/60 pl-3.5 mb-2">
              <div className="text-[16px] font-medium text-oiii">{ins.title}</div>
              <p className="font-serif text-[15px] leading-relaxed text-star-2 mt-0.5">{ins.text}</p>
            </div>
          ))}
        </SheetSection>
      )}

      <SheetSection title="Recovered memories" note={String(recovered.length)}>
        {recovered.length === 0 && (
          <p className="font-serif text-[16px] text-star-2">
            You remember nothing yet. Understand the cosmos, or shape it, and pieces of yourself return.
          </p>
        )}
        {recovered.map((m) => (
          <div key={m.id} className="py-3 border-t border-star/[0.07] first:border-t-0">
            <p className="font-serif text-[17px] leading-relaxed text-star">{m.text}</p>
            <p className="font-serif italic text-[15px] text-star-2 mt-1">{m.science}</p>
          </div>
        ))}
      </SheetSection>

      {/* What you have MADE, as opposed to what you are - and the only thing
          here that belongs to somebody else. Every species that reached the
          stars under you, in every universe you have kept, including the ones
          that no longer exist. */}
      {pantheon.length > 0 && (
        <SheetSection title="The Pantheon" note={String(pantheon.length)}>
          <p className="font-serif italic text-[15px] leading-relaxed text-star-2 mb-2">
            They reached the stars while you were keeping the place they grew up in. Some of those places are gone.
            They are not.
          </p>
          {pantheon.map((p) => {
            const deeds = [
              p.uplifts > 0 ? `${p.uplifts} uplift${p.uplifts === 1 ? '' : 's'}` : null,
              p.rescues > 0 ? `${p.rescues} rescue${p.rescues === 1 ? '' : 's'}` : null,
            ].filter(Boolean);
            return (
              <div key={`${p.universeId}:${p.civId}`} className="py-2.5 border-t border-star/[0.07] first:border-t-0">
                <div className="font-serif text-[18px] text-oiii">{p.designation || p.civId}</div>
                <div className="text-[14px] text-star-2 mt-0.5">
                  {p.universeName || 'a universe you no longer keep'}
                  {p.ageGyr ? `, ascended at ${p.ageGyr} billion years` : ''}
                  {deeds.length ? `. ${deeds.join(', ')}` : ''}
                </div>
              </div>
            );
          })}
        </SheetSection>
      )}
    </Sheet>
  );
};
