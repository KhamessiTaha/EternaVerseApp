// src/pages/gameplay/useCombatReports.js
//
// GameplayPage, split by concern: Combat the scene reports in bursts - ships destroyed and bombardment
// runs - batched per engagement before the server hears about it.
import { useRef } from "react";
import { reportWarStrike, reportBombardment } from "../../api/universeApi";
import { playSfx } from "../../components/game/audio";
import { narrate } from "../../components/game/narrator";
import { recordAxis } from "../../components/game/wardenProgress";
import { MASTERY_SIEGE_BROKEN, NEGLECT_AGGRESSION, MAX_STRIKE_KILLS } from "../../components/game/self/selfModel";
import { emitTeach } from "../../components/game/teach/teachEvents";

export function useCombatReports({ id, setUniverse, toast, applySelfResult }) {
  // Destroyed civilization vessels. A firefight kills ships in bursts, so
  // strikes are batched per (victim, defended world) and flushed shortly after
  // the shooting stops - one request per engagement instead of one per kill.
  const strikeBufferRef = useRef(new Map());
  const strikeTimerRef = useRef(null);

  const flushWarStrikes = async () => {
    const pending = [...strikeBufferRef.current.entries()];
    strikeBufferRef.current.clear();
    strikeTimerRef.current = null;

    for (const [key, entry] of pending) {
      try {
        const data = await reportWarStrike(id, entry.civId, entry.kills, entry.defendingCivId);
        if (data.ok && data.universe) {
          setUniverse(data.universe);
          // The Self hears about this. Breaking a siege is the most direct act
          // of care available - you had to be there, in person, with a gun.
          // Killing a people's ships for any other reason is the same act
          // pointed the other way, and it costs you the same way.
          if (data.brokeSiege) {
            // The server's message carries the RP it paid, so the reward and
            // the reason for it arrive together.
            toast(data.message, 'good', 8000);
            playSfx('minigameWin');
            applySelfResult(recordAxis('mastery', MASTERY_SIEGE_BROKEN));
            emitTeach('self', { why: 'siege' });
          } else {
            const counted = Math.min(entry.kills, MAX_STRIKE_KILLS);
            applySelfResult(recordAxis('neglect', NEGLECT_AGGRESSION * counted));
            emitTeach('self', { why: 'aggression' });
          }
        }
      } catch (err) {
        console.warn(`War strike (${key}) failed:`, err.response?.data?.error || err.message);
      }
    }
  };

  const handleWarStrike = (civId, kills, context = {}) => {
    // Only a strike against a genuine besieger can break a siege; a defender's
    // own losses are just aggression, and the server verifies both.
    const defendingCivId = context.wasRaider ? context.defendingCivId : undefined;
    const key = `${civId}:${defendingCivId ?? "-"}`;
    const buf = strikeBufferRef.current;
    const entry = buf.get(key) || { civId, defendingCivId, kills: 0 };
    entry.kills += kills;
    buf.set(key, entry);

    clearTimeout(strikeTimerRef.current);
    strikeTimerRef.current = setTimeout(flushWarStrikes, 2500);
  };

  // Bombardment runs the player did not stop. Batched the same way - a bomber
  // lands a run every few seconds, and the world only needs to hear about it
  // in chunks. The server decides what it costs, including extinction.
  const bombardBufferRef = useRef(new Map());
  const bombardTimerRef = useRef(null);

  const flushBombardments = async () => {
    const pending = [...bombardBufferRef.current.entries()];
    bombardBufferRef.current.clear();
    bombardTimerRef.current = null;

    for (const [key, entry] of pending) {
      try {
        const data = await reportBombardment(id, entry.civId, entry.runs, entry.attackerCivId);
        if (data.ok && data.universe) {
          setUniverse(data.universe);
          if (data.extinct) {
            toast(data.message, 'critical', 10000);
            narrate(
              "They are gone. Not by entropy, not by bad luck - by a decision someone " +
              "else made and you were close enough to contest. That is the weight of " +
              "being here, warden.",
              "grim"
            );
          }
        }
      } catch (err) {
        console.warn(`Bombardment (${key}) failed:`, err.response?.data?.error || err.message);
      }
    }
  };

  const handleBombardment = (civId, runs, attackerCivId) => {
    const key = `${attackerCivId}>${civId}`;
    const buf = bombardBufferRef.current;
    const entry = buf.get(key) || { civId, attackerCivId, runs: 0 };
    entry.runs += runs;
    buf.set(key, entry);

    clearTimeout(bombardTimerRef.current);
    bombardTimerRef.current = setTimeout(flushBombardments, 4000);
  };

  return { handleWarStrike, handleBombardment };
}
