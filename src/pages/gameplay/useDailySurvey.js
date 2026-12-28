// src/pages/gameplay/useDailySurvey.js
//
// GameplayPage, split by concern: The Daily Survey (backend utils/dailySurvey.js): today's contract, the
// day rollover, the once-a-day greeting, and adopting `daily` from any
// response that counted toward it.
import { useEffect, useState } from "react";
import { getDaily } from "../../api/userApi";
import { playSfx } from "../../components/game/audio";
import { narrate, pick, CURATOR } from "../../components/game/narrator";
import { useGenesis } from "../../components/game/ui/useGenesis";
import { isGenesisActive } from "../../components/game/firstSession";

export function useDailySurvey({ universe, toast }) {
  const genesisActive = useGenesis().active;

  // The Daily Survey (backend utils/dailySurvey.js): today's contract, and
  // the completion beat when all three tasks land.
  const [daily, setDaily] = useState(null);
  const [dailyCelebration, setDailyCelebration] = useState(null);

  // Any server response that counted toward the survey carries `daily`.
  // Adopt it, and celebrate whatever it says just finished.
  const applyDaily = (d) => {
    if (!d?.tasks) return;
    setDaily(d);
    for (const i of d.newlyDone || []) {
      const t = d.tasks[i];
      if (!t) continue;
      playSfx('surveyMilestone');
      toast(`Daily Survey ✓ ${t.title} (+${t.reward} RP)`, 'success', 5000);
    }
    if (d.completedNow) {
      playSfx('minigameWin');
      setDailyCelebration({ streak: d.streak, bestStreak: d.bestStreak, bonus: d.bonusPaid, key: Date.now() });
      narrate(CURATOR.daily.complete(d.streak), 'proud');
    } else if (d.newlyDone?.length) {
      narrate(pick(CURATOR.daily.task), 'amused');
    }
  };

  // The Daily Survey: load today's contract, and fetch the next one the moment
  // the UTC day turns over (a player mid-session at midnight gets the new
  // contract without reloading).
  useEffect(() => {
    let cancelled = false;
    let timer = null;
    const load = () => getDaily().then((d) => {
      if (cancelled || !d) return;
      setDaily(d);
      const wait = new Date(d.resetsAt).getTime() - Date.now() + 2000;
      if (wait > 0 && wait < 2 * 86400000) timer = setTimeout(load, wait);
    });
    load();
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);

  // Greet each new day's survey once (per device), after the universe is up.
  useEffect(() => {
    if (!universe || !daily || daily.completed) return;
    // A new warden's induction comes first; the survey card is hidden until it
    // ends, so the greeting waits too (and runs when genesisActive flips).
    // Read the module state, not just the hook: the arc starts in a child's
    // effect during this same commit.
    if (isGenesisActive()) return;
    const KEY = 'ev:daily-greeted';
    try {
      if (localStorage.getItem(KEY) === daily.day) return;
      localStorage.setItem(KEY, daily.day);
    } catch { return; }
    const t = setTimeout(() => narrate(
      daily.streak > 0 ? CURATOR.daily.introStreak(daily.streak) : pick(CURATOR.daily.intro),
      'warm',
    ), 4000);
    return () => clearTimeout(t);
  }, [universe, daily, genesisActive]);

  return { daily, dailyCelebration, applyDaily };
}
