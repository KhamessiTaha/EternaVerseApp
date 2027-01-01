// src/pages/gameplay/useResponseCelebrations.js
//
// GameplayPage, split by concern: What a server response can bring back to celebrate: achievements
// (any action) and completed Wonder sets (discoveries).
import { useState } from "react";
import { ACHIEVEMENT_MAP } from "../../components/game/content/achievements";
import { playSfx } from "../../components/game/audio";
import { narrate, pick, CURATOR } from "../../components/game/narrator";

export function useResponseCelebrations(toast) {
  // Wonder sets (backend utils/wonderSets.js): the discoveries response names
  // any set this batch completed, already paid. Celebrate it.
  const [setCelebration, setSetCelebration] = useState(null);
  const applyWonderSets = (sets) => {
    if (!sets?.length) return;
    playSfx('minigameWin');
    setSetCelebration({ sets, key: Date.now() });
    const grand = sets.find((s) => s.id === 'cosmicAtlas');
    // After the Wonder's own Curator line (SignalSystem speaks at 1.4s).
    setTimeout(() => narrate(grand ? CURATOR.hunt.atlasComplete : CURATOR.hunt.setComplete(sets[0].label), 'awe'), 7500);
  };

  // Any server response can carry newAchievements (see backend
  // utils/achievements.js) - surface each as a toast + jingle, in whatever
  // action happened to trigger it.
  const announceAchievements = (list) => {
    if (!list?.length) return;
    playSfx('minigameWin');
    list.forEach((a) => {
      const meta = ACHIEVEMENT_MAP[a.id];
      toast(`Achievement unlocked: ${meta?.title || a.id}`, 'success', 6000);
    });
    const first = ACHIEVEMENT_MAP[list[0].id];
    if (first) narrate(pick(CURATOR.achievement(first.title)));
  };

  return { announceAchievements, applyWonderSets, setCelebration };
}
