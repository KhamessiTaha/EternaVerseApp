// src/components/game/ui/CuratorLogPanel.jsx
//
// Transmissions ([T]): the full backlog of everything the Curator has said this
// session. The lines are some of the best writing in the game and used to
// vanish after a few seconds - this makes them re-readable, and lets a player
// who flew past a line catch up. In the Curator's own voice (Spectral italic),
// each with a small mark in its mood's colour, newest first.
import { useEffect, useState } from 'react';
import { onCuratorHistory } from '../narrator.js';
import { emotionOf } from '../curator/moods.js';
import { Sheet } from './Sheet';

const ago = (t) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return s <= 1 ? 'just now' : `${s} seconds ago`;
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? 'a minute ago' : `${m} minutes ago`;
  const h = Math.round(m / 60);
  return h === 1 ? 'an hour ago' : `${h} hours ago`;
};

export const CuratorLogPanel = ({ isOpen, onClose }) => {
  const [history, setHistory] = useState([]);
  useEffect(() => onCuratorHistory((h) => setHistory([...h])), []);

  if (!isOpen) return null;
  const lines = [...history].reverse();

  return (
    <Sheet isOpen onClose={onClose} title="Transmissions" closeKey="T" lede="Everything the Curator has said to you this session.">
      {lines.length === 0 && (
        <p className="font-serif italic text-[17px] text-star-2">
          The Curator has said nothing yet. Give it a moment; it always fills a silence.
        </p>
      )}
      {lines.map((l) => {
        const e = emotionOf(l.mood);
        return (
          <div key={l.id} className="flex items-start gap-3.5 py-3.5 border-t border-star/[0.07] first:border-t-0">
            <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
            <div className="min-w-0 flex-1">
              <p className="font-serif italic font-light text-[18px] leading-relaxed text-star">{l.text}</p>
              {l.more && <p className="text-[15px] text-star-2 font-serif italic mt-1.5 leading-relaxed">{l.more}</p>}
              <div className="text-[13px] text-star-3 mt-1">{ago(l.at)}</div>
            </div>
          </div>
        );
      })}
    </Sheet>
  );
};
