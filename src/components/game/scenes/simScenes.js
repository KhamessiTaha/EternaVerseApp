// src/components/game/scenes/simScenes.js
//
// One Phaser scene class per anomaly minigame, keyed by the game's sceneKey
// (the keys content/anomalyCatalog.js routes anomaly types to). PhaserGame.jsx
// registers SIM_SCENES.
import { GAME_LIST } from '../minigames/games/index.js';
import { makeSimScene } from './SimMiniGameScene.js';

export const SIM_SCENES = GAME_LIST.map((game) => makeSimScene(game.sceneKey, game));

export default SIM_SCENES;
