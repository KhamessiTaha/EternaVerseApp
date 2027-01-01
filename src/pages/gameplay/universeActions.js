// src/pages/gameplay/universeActions.js
//
// GameplayPage, split by concern: Player actions that are one server call and a reaction: upgrades,
// contact, petitions, missions, event rewards, doctrine, vessel loss,
// harvesting, building and dev actions. Plain functions, not a hook - built
// fresh each render like the handlers they were.
import { dlog } from "../../devLog";
import { purchaseUpgrade, contactCivilization, respondPetition, devAction, claimMission, claimEventReward, seedLife, registerVesselLost, setDoctrine, reportHarvest, placeArtifact, requestSurge } from "../../api/universeApi";
import { materialById } from "../../components/game/world/materials";
import { artifactById } from "../../components/game/content/artifacts";
import { playSfx } from "../../components/game/audio";
import { narrate, narrateOnce, pick, CURATOR } from "../../components/game/narrator";
import { emitTeach } from "../../components/game/teach/teachEvents";

export function universeActions({ id, setUniverse, toast, announceAchievements }) {
  // Purchase a ship upgrade. No optimistic update: the server owns cost and
  // validation, and the response carries the new upgrades + research balance.
  // Returns the response so OutfittingPanel can surface a failure reason.
  const handlePurchaseUpgrade = async (track) => {
    try {
      const data = await purchaseUpgrade(id, track);
      if (data.ok) {
        setUniverse((prev) => (prev ? { ...prev, upgrades: data.upgrades, research: data.research } : prev));
        dlog(`🔧 Upgrade installed: ${track}`, data.upgrades);
        announceAchievements(data.newAchievements);
        narrateOnce('first-upgrade', pick(CURATOR.firstUpgrade));
      }
      return data;
    } catch (err) {
      return { ok: false, error: err.response?.data?.error || "Purchase failed - try again" };
    }
  };

  // First Contact action - server owns all effects/costs/rolls; the response
  // carries the updated universe. Returns the payload so the panel can show
  // the outcome message.
  const handleContactAction = async (civId, action) => {
    try {
      const data = await contactCivilization(id, civId, action);
      if (data.ok && data.universe) {
        setUniverse(data.universe);
        announceAchievements(data.newAchievements);
        if (data.outcome === 'backfire') narrate(pick(CURATOR.backfire));
        if (data.outcome === 'armed') narrate(pick(CURATOR.war.armed));
        if (data.outcome === 'brokered') narrate(pick(CURATOR.war.brokered));
        if (data.outcome === 'rescued') narrate(pick(CURATOR.rescue));
      }
      return data;
    } catch (err) {
      return { ok: false, error: err.response?.data?.error || "Contact failed - try again" };
    }
  };

  const handlePetitionResponse = async (civId, petitionId, optionId) => {
    try {
      const data = await respondPetition(id, civId, petitionId, optionId);
      if (data.ok && data.universe) {
        setUniverse(data.universe);
        announceAchievements(data.newAchievements);
        if (data.message) toast(data.message, 'info', 7000);
      }
      return data;
    } catch (err) {
      return { ok: false, error: err.response?.data?.error || "Response failed - try again" };
    }
  };

  // Claim a completed mission - server validates completion and issues a
  // replacement; the response carries the updated universe.
  const handleClaimMission = async (missionId) => {
    try {
      const data = await claimMission(id, missionId);
      if (data.ok && data.universe) {
        setUniverse(data.universe);
        announceAchievements(data.newAchievements);
        if (Math.random() < 0.5) narrate(pick(CURATOR.claims));
      }
      return data;
    } catch (err) {
      return { ok: false, error: err.response?.data?.error || "Claim failed - try again" };
    }
  };

  // Live cosmic event rewards - server rate-limits per event kind, so a
  // cooldown rejection is normal (event fired again too soon) and silent
  const handleEventReward = async (kind) => {
    try {
      const data = await claimEventReward(id, kind);
      if (data.ok && data.universe) {
        setUniverse(data.universe);
        toast(`+${data.reward} RP - ${data.title}`, 'success', 6000);
      }
    } catch (err) {
      if (!err.response?.data?.cooldown) {
        console.error("Event reward failed:", err.response?.data || err.message);
      }
    }
  };

  // The Life Comet struck a world (LifeCometSystem). Never throws: the scene
  // plays the time-lapse on whatever comes back - success, a refusal reason
  // to show, or a bare { ok: false } for a network failure.
  const handleSeedLife = async (payload) => {
    try {
      const data = await seedLife(id, payload);
      if (data.ok && data.universe) {
        setUniverse(data.universe);
        toast(`Life takes hold on ${payload.planetName}.`, 'success', 7000);
        return {
          ok: true,
          people: data.people,
          civId: data.civId,
          worldsSeeded: data.universe.metrics?.worldsSeeded,
        };
      }
      return { ok: false, reason: data.error };
    } catch (err) {
      if (err.response?.status === 400) return { ok: false, reason: err.response.data?.error };
      console.error("Seed life failed:", err.response?.data || err.message);
      return { ok: false };
    }
  };

  // Commit to a build-identity doctrine. Server owns the reward-affecting part;
  // the movement/scan effects apply live because the scene reads universe.doctrine.
  const handleSetDoctrine = async (doctrine) => {
    try {
      const data = await setDoctrine(id, doctrine);
      if (data.ok) {
        setUniverse((prev) => (prev ? { ...prev, doctrine: data.doctrine } : prev));
      }
      return data;
    } catch (err) {
      return { ok: false, error: err.response?.data?.error || "Failed to set doctrine" };
    }
  };

  // The death penalty (fail state): the vessel is lost, so the universe drifts
  // while you recover - a stability hit + forced time-skip, server-authoritative.
  // The scene has already played the destruction; here we book the consequence
  // and surface it, so death finally means losing ground.
  const handleVesselLost = async () => {
    try {
      const data = await registerVesselLost(id);
      if (data.ok && data.universe) {
        setUniverse(data.universe);
        const p = data.penalty || {};
        const myr = Math.round((p.yearsSkipped || 0) / 1e6);
        const stabPct = Math.abs((p.stabilityDelta || 0) * 100).toFixed(0);
        toast(`Vessel lost — ${myr} Myr drifted, stability −${stabPct}%`, 'critical', 8000);
        if (p.hasEnded) {
          narrate("Your recovery came too late. The universe you were keeping is gone.");
        } else if ((p.stabilityDelta || 0) <= -0.08) {
          narrate("You are back — but the cosmos frayed while you were away. Deaths are not free out here.");
        }
      }
    } catch {
      // Non-fatal: the destruction/respawn already happened client-side.
    }
  };

  // Matter harvested from a cosmic source. The server owns the era gate, so an
  // empty result is a normal outcome the player should be TAUGHT rather than
  // an error - "this universe has not forged gold yet" is the whole mechanic.
  const handleHarvest = async (source, grade = 1) => {
    const data = await reportHarvest(id, source, grade);
    if (data.ok) {
      const mat = materialById(data.id);
      setUniverse((prev) => (prev ? { ...prev, materials: data.materials } : prev));
      toast(`+${data.amount} ${mat?.label || data.id}`, 'success', 5000);
      narrateOnce(`material-first:${data.id}`, `${mat?.tell || ''}`, 'awe');
      emitTeach('harvest', { source });
    } else if (data.empty) {
      toast(data.reason, 'info', 7000);
    }
  };

  // Raise an artifact where the player is standing. The scene supplies the
  // position AND the cosmic scale/path, because a beacon planted inside a star
  // system must not render out at the galactic scale pointing at nothing.
  // `place` comes from the scene (PhaserGame owns the scene ref): position
  // plus the cosmic scale and descent path it was planted at.
  const handleBuildArtifact = async (kind, place) => {
    if (!place) return { ok: false, error: 'No stable position to build on' };

    const data = await placeArtifact(id, { kind, ...place });
    if (data.ok) {
      setUniverse((prev) => (prev ? {
        ...prev, materials: data.materials, artifacts: data.artifacts,
      } : prev));
      playSfx('install');
      const def = artifactById(kind);
      toast(`${def?.label || kind} raised`, 'success', 6000);
      if (def?.line) narrate(def.line, 'warm');
    }
    return data;
  };

  // SurgeSystem asks the server to open a surge around the ship. Never throws:
  // a refusal (one is already open, or the last was under a minute ago) comes
  // back as { ok: false } and the scene retries later.
  const handleRequestSurge = async (payload) => {
    try {
      const data = await requestSurge(id, payload);
      if (data.ok && data.universe) setUniverse(data.universe);
      return data;
    } catch (err) {
      return { ok: false, status: err.response?.status, error: err.response?.data?.error };
    }
  };

  // Admin dev/test actions - server re-validates the admin flag per request
  const handleDevAction = async (action, payload) => {
    try {
      const data = await devAction(id, action, payload);
      if (data.ok && data.universe) {
        setUniverse(data.universe);
      }
      return data;
    } catch (err) {
      return { ok: false, error: err.response?.data?.error || "Dev action failed" };
    }
  };

  return {
    handlePurchaseUpgrade,
    handleContactAction,
    handlePetitionResponse,
    handleClaimMission,
    handleEventReward,
    handleSeedLife,
    handleSetDoctrine,
    handleVesselLost,
    handleHarvest,
    handleBuildArtifact,
    handleDevAction,
    handleRequestSurge,
  };
}
