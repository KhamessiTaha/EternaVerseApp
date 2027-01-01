// src/components/game/scenes/simScenes.test.js
//
// Every scene the catalog routes an anomaly to has a game behind it. Imports
// the game list and the catalog only, never Phaser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GAME_LIST } from "../minigames/games/index.js";
import { GAME_SCENES } from "../content/anomalyCatalog.js";

test("every catalog scene has a game", () => {
  const games = new Set(GAME_LIST.map((g) => g.sceneKey));
  assert.deepEqual([...games].sort(), [...new Set(GAME_SCENES)].sort());
  assert.equal(games.size, GAME_LIST.length, "two games share a scene key");
});
