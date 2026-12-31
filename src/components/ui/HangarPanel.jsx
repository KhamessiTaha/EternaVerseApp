// src/components/ui/HangarPanel.jsx
//
// Account-wide ship loadout: pick a hull (unlocked via achievements) and an
// accent color. Reusable from the main menu and in-game (PhaserGame, key
// H) - in-game, selecting a hull swaps the live sprite texture immediately
// via onApply so the change is visible without leaving the universe.
import { useEffect, useState } from 'react';
import { getLoadout, updateLoadout } from '../../api/userApi';
import { HULL_CATALOG, HULL_SHAPES, HULL_STATS, COLOR_PALETTE, TIER_STYLE } from '../game/content/hullCatalog.js';
import { ABILITIES } from '../game/content/abilities.js';
import { ACHIEVEMENT_MAP } from '../game/content/achievements.js';
import { setLoadoutLocal } from '../game/loadoutStore.js';
import { playSfx } from '../game/audio.js';
import { Sheet, SheetSection } from '../game/ui/Sheet';
import { Button, Key } from '../game/ui/primitives';
import { PALETTE } from '../game/ui/theme';

const shapeToPath = (points) =>
  points.map(([fx, fy], i) => `${i === 0 ? 'M' : 'L'}${(fx * 100).toFixed(1)},${(fy * 100).toFixed(1)}`).join(' ') + ' Z';

const HullIcon = ({ hullId, color, size = 56 }) => {
  const shape = HULL_SHAPES[hullId] || HULL_SHAPES.interceptor;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <path d={shapeToPath(shape.points)} fill={color} stroke="rgba(20,22,38,0.6)" strokeWidth="2.5" />
      <ellipse
        cx={shape.cockpit[0] * 100} cy={shape.cockpit[1] * 100}
        rx={shape.cockpit[2] * 100 * 0.55} ry={shape.cockpit[2] * 100}
        fill="rgba(20,22,38,0.55)"
      />
    </svg>
  );
};

// Hull multipliers as words a player reads, not SPD/THR abbreviations.
const STAT_WORDS = [
  ['maxSpeed', 'top speed', false],
  ['thrust', 'thrust', false],
  ['turn', 'turning', false],
  ['damageTaken', 'damage taken', true],
];

const StatReadout = ({ hullId }) => {
  const s = HULL_STATS[hullId] || {};
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-2 text-[14px] tabular-nums">
      {STAT_WORDS.map(([key, word, invert]) => {
        const v = s[key] ?? 1;
        const good = invert ? v < 1 : v > 1;
        const cls = v === 1 ? 'text-star-3' : good ? 'text-oiii' : 'text-halpha';
        return <span key={key} className={cls}>{word} ×{v.toFixed(2)}</span>;
      })}
    </div>
  );
};

export const HangarPanel = ({ isOpen, onClose, onApply }) => {
  const [loadout, setLoadout] = useState(null); // { hull, shipColor, unlockedHulls }
  const [selected, setSelected] = useState(null); // { hull, shipColor }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setError(null);
    getLoadout()
      .then((data) => {
        if (cancelled) return;
        setLoadout(data);
        setSelected({ hull: data.hull, shipColor: data.shipColor });
      })
      .catch(() => { if (!cancelled) setError('The hangar could not be loaded. Check your connection and open it again.'); });
    return () => { cancelled = true; };
  }, [isOpen]);

  if (!isOpen) return null;

  const dirty = loadout && selected && (selected.hull !== loadout.hull || selected.shipColor !== loadout.shipColor);

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setError(null);
    try {
      const data = await updateLoadout(selected.hull, selected.shipColor);
      if (data.ok) {
        setLoadout((prev) => ({ ...prev, hull: data.hull, shipColor: data.shipColor }));
        // The module store is what the running scene polls - updating it IS
        // the live apply, no scene wiring involved
        setLoadoutLocal(data.hull, data.shipColor);
        playSfx('install');
        onApply?.(data.hull, data.shipColor);
      } else {
        setError(data.error || 'The loadout was not saved. Try again.');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'The loadout was not saved. Try again.');
    }
    setSaving(false);
  };

  const hull = selected && HULL_CATALOG.find((h) => h.id === selected.hull);
  const ability = selected && ABILITIES[selected.hull];

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="Hangar"
      closeKey="H"
      lede="Your ship, saved to your account. New hulls unlock with achievements."
      footer={
        <div className="flex items-center justify-between gap-4">
          <span className="text-[14px] text-halpha">{loadout ? error : ''}</span>
          <Button variant={dirty ? 'primary' : 'secondary'} onClick={save} disabled={!dirty || saving}>
            {saving ? 'Saving' : dirty ? 'Save loadout' : 'Saved'}
          </Button>
        </div>
      }
    >
      {!loadout ? (
        <p className={`font-serif text-[16px] ${error ? 'text-halpha' : 'text-star-2'}`}>{error || 'Opening the hangar…'}</p>
      ) : (
        <>
          <div className="flex items-center gap-6 py-2">
            <div className="w-20 h-20 flex items-center justify-center shrink-0">
              <HullIcon hullId={selected.hull} color={selected.shipColor} size={76} />
            </div>
            <div className="min-w-0">
              <div className="font-serif text-[26px] leading-tight text-star">{hull?.label}</div>
              <div className="font-serif text-[15px] text-star-2 mt-0.5">{hull?.description}</div>
              {ability && (
                <div className="text-[15px] mt-1.5">
                  <Key>Space</Key>
                  <span className="text-star">{ability.label}</span>
                  <span className="text-star-3">, {ability.description}</span>
                </div>
              )}
              <StatReadout hullId={selected.hull} />
            </div>
          </div>

          <SheetSection title="Hull">
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-x-4">
              {HULL_CATALOG.map((h) => {
                const unlocked = loadout.unlockedHulls.includes(h.id);
                const isSelected = selected.hull === h.id;
                const style = TIER_STYLE[h.tier] || TIER_STYLE.starter;
                const need = ACHIEVEMENT_MAP[h.requiresAchievement];
                return (
                  <button
                    key={h.id}
                    disabled={!unlocked}
                    onClick={() => setSelected((s) => ({ ...s, hull: h.id }))}
                    title={!unlocked && need ? `Unlock with ${need.title}: ${need.description}` : undefined}
                    className={`flex items-center gap-3 py-2.5 pl-3 border-l-2 text-left transition-colors ${
                      isSelected ? 'border-l-star' : 'border-l-transparent hover:border-l-star/30'
                    } ${unlocked ? '' : 'cursor-not-allowed'}`}
                  >
                    <HullIcon hullId={h.id} color={unlocked ? selected.shipColor : PALETTE.star3} size={34} />
                    <div className="min-w-0">
                      <div className={`text-[15px] truncate ${unlocked ? 'text-star' : 'text-star-3'}`}>{h.label}</div>
                      <div className={`text-[13px] truncate ${unlocked ? style.text : 'text-star-3'}`}>
                        {unlocked ? h.tier : `Locked, needs ${need?.title || 'an achievement'}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </SheetSection>

          <SheetSection title="Paint">
            <div className="flex gap-3 flex-wrap">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  onClick={() => setSelected((s) => ({ ...s, shipColor: c }))}
                  style={{ backgroundColor: c }}
                  className={`w-8 h-8 rounded-full ring-offset-2 ring-offset-ground transition-shadow ${
                    selected.shipColor === c ? 'ring-2 ring-star' : 'ring-1 ring-star/20'
                  }`}
                  aria-label={`Paint ${c}`}
                  aria-pressed={selected.shipColor === c}
                />
              ))}
            </div>
          </SheetSection>
        </>
      )}
    </Sheet>
  );
};
