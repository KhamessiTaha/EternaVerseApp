// src/pages/gameplay/useSelf.js
//
// GameplayPage, split by concern: The Self (game/self/): surfacing what an axis event recovered, the
// Legacy screen when a chosen people ascends, and scoring Neglect from each
// universe transition.
import { useEffect, useState, useRef } from "react";
import { narrate, narrateOnce } from "../../components/game/narrator";
import { recordAscension, recordAxis } from "../../components/game/wardenProgress";
import { MASTERY_ASCENSION, neglectDelta } from "../../components/game/self/selfModel";
import { ANAMNESIS_LINE } from "../../components/game/content/revelations";
import { emitTeach } from "../../components/game/teach/teachEvents";

export function useSelf({ universe }) {
  // The Chosen Species climax: when the people you shepherded reach Type III,
  // the backend records an immortal legacy (and frees chosenCivId so you may
  // champion anew). Show the Legacy screen once per new legacy record. Seeding
  // the "seen" set on first load prevents replaying past ascensions as popups.
  const legacyCelebratedRef = useRef(null);
  const [legacy, setLegacy] = useState(null);
  // The Self: an ascension is the headline act of Mastery.
  const [pendingRevelation, setPendingRevelation] = useState(null);
  // Previous universe snapshot for scoring Neglect (the pull toward The Unmaker).
  const prevUniverseForNeglectRef = useRef(null);

  // Surface the fallout of an axis event: the Curator voices each recovered
  // Memory, and a realized Self triggers the Revelation sequence.
  const applySelfResult = (res) => {
    if (!res) return;
    for (const m of res.recoveredMemories || []) {
      narrate(m.text, 'curious');
    }
    if ((res.recoveredMemories || []).length > 0) {
      // Teach the panel the first time a memory ever surfaces (session-once;
      // effectively account-once since veterans will have heard it already).
      narrateOnce('self-panel-hint',
        "That was a memory, warden - a piece of what you are, come back. I keep what you recover where you can read it. Press [J] when you want to look at yourself.");
    }
    for (const ins of res.newInsights || []) {
      narrate(ins.text, 'proud');
    }
    if (res.revelation) setPendingRevelation(res.revelation);
    if (res.anamnesisComplete) narrate(ANAMNESIS_LINE, 'awe');
  };

  useEffect(() => {
    if (!universe) return;
    const records = universe.legacies || [];
    if (legacyCelebratedRef.current === null) {
      // First load: remember everything already achieved, celebrate nothing.
      legacyCelebratedRef.current = new Set(records.map((l) => l.civId));
      return;
    }
    const fresh = records.find((l) => !legacyCelebratedRef.current.has(l.civId));
    if (fresh) {
      legacyCelebratedRef.current.add(fresh.civId);
      // The Ascension is the main goal - completing one advances the eternal
      // Warden rank across all universes.
      const warden = recordAscension();
      applySelfResult(recordAxis('mastery', MASTERY_ASCENSION));
      setLegacy({ ...fresh, legacyNumber: records.length, warden });
      emitTeach('self', { why: 'ascension' });
    }
  }, [universe]);

  // The Self: score Neglect from each universe transition - the fabric tearing
  // into crisis, or a people you had met left to go extinct. Feeds The Unmaker.
  useEffect(() => {
    if (!universe) return;
    const prev = prevUniverseForNeglectRef.current;
    prevUniverseForNeglectRef.current = universe;
    if (!prev) return; // first snapshot: nothing to compare against
    const weight = neglectDelta(prev, universe);
    if (weight > 0) applySelfResult(recordAxis('neglect', weight));
  }, [universe]);

  return { applySelfResult, pendingRevelation, setPendingRevelation, legacy, setLegacy };
}
