// src/components/ui/AchievementsPanel.jsx
//
// Account-wide trophy case, opened from the main menu and from the game. Shows
// the full catalog with unlocked entries lit up and dated, locked ones dimmed
// with their description hidden (title still shown, so it reads as a goal).
import { useEffect, useState } from 'react';
import { getAchievements } from '../../api/userApi';
import { ACHIEVEMENT_CATALOG, TIER_STYLE } from '../game/content/achievements.js';
import { Sheet } from '../game/ui/Sheet';

export const AchievementsPanel = ({ isOpen, onClose }) => {
  const [unlocked, setUnlocked] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    getAchievements()
      .then((list) => { if (!cancelled) setUnlocked(list); })
      .catch(() => { if (!cancelled) setUnlocked([]); });
    return () => { cancelled = true; };
  }, [isOpen]);

  if (!isOpen) return null;

  const unlockedMap = new Map((unlocked || []).map((a) => [a.id, a.unlockedAt]));

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="Achievements"
      closeKey="P"
      lede={unlocked
        ? `${unlocked.length} of ${ACHIEVEMENT_CATALOG.length} unlocked, across every universe you've kept.`
        : 'Fetching your achievements…'}
    >
      {ACHIEVEMENT_CATALOG.map((a) => {
        const isUnlocked = unlockedMap.has(a.id);
        const style = TIER_STYLE[a.tier] || TIER_STYLE.bronze;
        return (
          <div
            key={a.id}
            className={`flex items-baseline justify-between gap-4 py-3 border-t border-star/[0.07] first:border-t-0 ${isUnlocked ? '' : 'opacity-45'}`}
          >
            <div className="min-w-0">
              <div className="flex items-baseline gap-2.5">
                <span className={`text-[16px] font-medium ${isUnlocked ? 'text-star' : 'text-star-2'}`}>{a.title}</span>
                <span className={`text-[14px] ${style.text}`}>{a.tier}</span>
              </div>
              {isUnlocked && <div className="font-serif text-[15px] text-star-2 mt-0.5">{a.description}</div>}
            </div>
            {isUnlocked && (
              <span className="text-[14px] text-star-3 shrink-0 tabular-nums">
                {new Date(unlockedMap.get(a.id)).toLocaleDateString()}
              </span>
            )}
          </div>
        );
      })}
    </Sheet>
  );
};
