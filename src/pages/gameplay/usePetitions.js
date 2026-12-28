// src/pages/gameplay/usePetitions.js
//
// GameplayPage, split by concern: Civilizations petitioning the player: announce each once and keep the
// oldest unanswered one open.
import { useEffect, useState, useRef } from "react";
import { narrate, pick, CURATOR } from "../../components/game/narrator";

export function usePetitions({ universe, toast }) {
  // Civilizations petition the player (utils/petitionSystem.js). New petitions
  // arrive on the universe object after a sim tick / on load; announce each
  // once and surface the oldest unanswered one in a dialog.
  const seenPetitionsRef = useRef(new Set());
  const dismissedPetitionsRef = useRef(new Set());
  const [petition, setPetition] = useState(null);

  useEffect(() => {
    if (!universe) return;
    const list = (universe.civilizations || [])
      .filter((c) => c.petition && !c.extinct)
      .map((c) => ({ civId: c.id, personality: c.personality, ...c.petition }));

    for (const p of list) {
      if (!seenPetitionsRef.current.has(p.id)) {
        seenPetitionsRef.current.add(p.id);
        toast(`${p.civName} calls out to you`, 'info', 8000);
        narrate(pick(CURATOR.petition));
      }
    }

    setPetition((prev) => {
      if (prev && list.some((p) => p.id === prev.id)) {
        return list.find((p) => p.id === prev.id); // keep open, refreshed
      }
      // otherwise open the oldest active petition the player hasn't deferred
      return list.find((p) => !dismissedPetitionsRef.current.has(p.id)) || null;
    });
  }, [universe, toast]);

  return { petition, setPetition, dismissedPetitionsRef };
}
