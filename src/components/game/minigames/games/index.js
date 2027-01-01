// src/components/game/minigames/games/index.js
//
// Every anomaly minigame. Each is a pure module (see ../kit.js and
// scenes/SimMiniGameScene.js for the contract); scenes/simScenes.js turns each
// into a Phaser scene under its sceneKey, and content/anomalyCatalog.js routes
// anomaly types to those keys.
import gravity from './gravityWell.js';
import pulsar from './pulsarGlitch.js';
import lens from './einsteinRing.js';
import strange from './strangeMatter.js';
import frb from './fastRadioBurst.js';
import cascade from './cascadeReaction.js';
import structural from './structuralRealignment.js';
import waveform from './waveformCollapse.js';
import expansion from './expansionContainment.js';
import polarity from './polarityBalance.js';

export const GAME_LIST = [gravity, lens, cascade, structural, waveform, expansion, frb, polarity, pulsar, strange];

export const GAMES = Object.fromEntries(GAME_LIST.map((g) => [g.id, g]));
