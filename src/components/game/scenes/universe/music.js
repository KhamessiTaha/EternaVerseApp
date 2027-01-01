// Universe scene: feeding the adaptive soundtrack (music.js). A few times a
// second the scene reads what the player is doing - the era, how warm the
// hunt is, whether anything is shooting at them, whether space is tearing -
// and hands the score plain 0..1 levels. The score does the rest.
import { STABILITY_CRITICAL_THRESHOLD } from "../../constants";
import { setMusicState } from "../../music.js";
import { huntWarmth, dangerLevel, tearLevel } from "../../music/score.js";
import { isCuratorSpeaking } from "../../curator/voice.js";

const MUSIC_POLL_MS = 400;
const THREAT_RADIUS_RIFT = 700;   // rift-spawn this close are on you
const THREAT_RADIUS_FLEET = 1100; // fleet ships engage from further out

export const musicMethods = {
  _updateMusic(time) {
    if (time - (this._musicPolledAt ?? -Infinity) < MUSIC_POLL_MS) return;
    this._musicPolledAt = time;

    const p = this.player;
    const threats = p
      ? (this.riftSpawnSystem?.threatsNear(p.x, p.y, THREAT_RADIUS_RIFT) ?? 0)
        + (this.civFleetSystem?.threatsNear(p.x, p.y, THREAT_RADIUS_FLEET) ?? 0)
      : 0;
    const stability = this.universe?.currentState?.stabilityIndex ?? 1;

    setMusicState({
      phase: this.universe?.currentState?.cosmicPhase,
      warmth: huntWarmth(this.signalSystem?.getSignal()),
      danger: this.respawning ? 0 : dangerLevel(threats),
      tear: tearLevel({
        surge: this.surgeSystem?.getSurge(),
        situation: this.situationDirector?.getSituation(),
        crisis: this.universe?.status === "running" && stability < STABILITY_CRITICAL_THRESHOLD,
      }),
      // A minigame (or a derelict's interior) leads; the score steps back.
      minigame: !!this.inputSystem?.isMinigameActive,
      // While the Curator speaks the score steps back too.
      voice: isCuratorSpeaking(),
    });
  },
};
