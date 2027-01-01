// src/pages/gameplay/useUniverseAnnouncements.js
//
// GameplayPage, split by concern: Things the universe document says that the player should hear about the
// moment they appear: civ drama, finished objectives, sieges, and the
// cross-run hails from the pantheon and works.
import { useEffect, useRef } from "react";
import { getPantheon, getWorks } from "../../api/userApi";
import { playSfx } from "../../components/game/audio";
import { narrate, narrateOnce, pick, CURATOR } from "../../components/game/narrator";
import { progressOf } from "../../components/game/ui/MissionsPanel";
import { besiegedWorlds } from "../../components/game/combat/fleetModel";
import { civDesignation } from "../../components/game/utils";

export function useUniverseAnnouncements({ universe, id, toast }) {
  // Live-notify the drama: new significantEvents arriving with any universe
  // refresh (simulate ticks, contact responses...) become toasts, and the
  // Curator comments on the ones worth commenting on.
  const lastEventStampRef = useRef(null);
  useEffect(() => {
    const events = universe?.significantEvents;
    if (!events?.length) return;
    const newestStamp = events[events.length - 1]?.timestamp;

    if (lastEventStampRef.current === null) {
      // First load: don't replay history
      lastEventStampRef.current = newestStamp;
      return;
    }
    if (newestStamp === lastEventStampRef.current) return;

    const lastIdx = events.findIndex((e) => e.timestamp === lastEventStampRef.current);
    const fresh = lastIdx >= 0 ? events.slice(lastIdx + 1) : events.slice(-3);
    lastEventStampRef.current = newestStamp;

    // Civ drama + milestones make good notifications; cap per tick so a big
    // catch-up sim doesn't flood the corner of the screen
    fresh
      .filter((e) => e.type === 'civilization' || e.type === 'milestone' || e.type === 'war' || e.type === 'chosen')
      .slice(0, 3)
      .forEach((e) => {
        // Chosen-species milestones are the arc's big beats - always a loud
        // toast + a Curator line (red if your people fell, gold if they rose).
        if (e.type === 'chosen') {
          const fell = /are gone|ends here|lost to/i.test(e.description || '');
          toast(e.description, fell ? 'critical' : 'success', 11000);
          narrate(e.description);
          return;
        }
        toast(e.description, e.type === 'milestone' ? 'success' : 'info', 7000);
        if (e.type === 'war' || /holy war|worship|monument|tribute|denounc/i.test(e.description || '')) {
          narrate(e.description);
        }
        // First war the player ever witnesses: teach the intervention options
        if (e.type === 'war' && /erupts/i.test(e.description || '')) {
          narrateOnce('war-explainer', CURATOR.war.explainer);
        }
      });
  }, [universe?.significantEvents]);

  // Objective-complete nudge: fires the moment an active mission's progress
  // reaches its target, once per mission
  const notifiedMissionsRef = useRef(new Set());
  useEffect(() => {
    if (!universe) return;
    (universe.missions || [])
      .filter((m) => m.status === 'active' && !notifiedMissionsRef.current.has(m.id))
      .forEach((m) => {
        const { done, needed } = progressOf(universe, m);
        if (done >= needed) {
          notifiedMissionsRef.current.add(m.id);
          toast(`Objective complete: ${m.title} - press O to claim +${m.reward} RP`, 'success', 8000);
          narrateOnce('first-mission-complete', pick(CURATOR.missionComplete));
          playSfx('scanComplete');
        }
      });
  }, [universe]);

  // Distress calls. A siege is the most dramatic thing that happens in this
  // universe and the player would otherwise have to fly into one by accident,
  // so every new one is announced the moment it appears on the document. The
  // Locator ([B]) is where it becomes actionable - hence the nudge.
  const hailedSiegesRef = useRef(new Set());

  useEffect(() => {
    if (!universe) return;
    const civs = universe.civilizations || [];
    const sieges = besiegedWorlds(civs, universe.activeWars || []);
    const live = new Set(sieges.map((s) => `${s.attackerId}>${s.civ.id}`));

    for (const { civ, attackerId, war } of sieges) {
      const key = `${attackerId}>${civ.id}`;
      if (hailedSiegesRef.current.has(key)) continue;
      hailedSiegesRef.current.add(key);
      playSfx('alert');
      toast(`⚠ ${civDesignation(civ.id)} is under attack — Locator [B]`, 'critical', 12000);
      // The scripted opening siege (backend utils/openingSiege.js) teaches the
      // mechanic; every natural one after it gets the short version.
      if (war?.scripted) {
        narrateOnce('first-siege', pick(CURATOR.fleet.firstSiege), 'warning');
      } else {
        // Only while the siege still stands (resolved ones leave the set below).
        narrate(pick(CURATOR.fleet.distress), 'warning', { stillTrue: () => hailedSiegesRef.current.has(key) });
      }
    }

    // Forget resolved sieges so the same two peoples can raise a fresh call if
    // they go at it again later.
    for (const key of hailedSiegesRef.current) {
      if (!live.has(key)) hailedSiegesRef.current.delete(key);
    }
  }, [universe, toast]);

  // The echo. Arriving in a universe that isn't the one where they rose, the
  // Curator names the species you've already carried to the stars - the only
  // thing in the game that reaches across runs. Entries from THIS universe are
  // filtered out: those aren't an echo, they're the news.
  const pantheonHailedRef = useRef(false);
  useEffect(() => {
    if (!universe || pantheonHailedRef.current) return;
    pantheonHailedRef.current = true;

    // A universe with echoes still to find has turned these memories into
    // places - EchoSystem says so in-world, and saying both would be noise.
    if ((universe.echoes || []).some((e) => e && !e.foundAt)) return;

    getPantheon().then((pantheon) => {
      const elsewhere = (pantheon || []).filter((p) => p.universeId !== id);
      if (elsewhere.length > 0) narrate(CURATOR.pantheonEcho(elsewhere), 'awe');
    });

    // The same echo for what you BUILT rather than who you raised. Works from
    // THIS universe are excluded - those aren't a memory, they're just around.
    getWorks().then((works) => {
      const elsewhere = (works || []).filter((w) => w.universeId !== id);
      if (elsewhere.length > 0) narrate(CURATOR.worksEcho(elsewhere), 'warm');
    });
  }, [universe, id]);
}
