// src/components/game/minigames/winnable.test.js
//
// The other half of rule 1: every game is winnable by a decent scripted player
// (minigames/testBots.js) - nearly always at severity 1, and at least sometimes
// at severity 5. Also checks every game finishes with sane results.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GAME_LIST } from "./games/index.js";
import { runGame, BOTS } from "./testBots.js";

const RUNS = 40;

for (const game of GAME_LIST) {
  test(`${game.id} is winnable by a scripted player`, () => {
    const bot = BOTS[game.id];
    assert.ok(bot, `no bot for ${game.id}`);
    const wins = {};
    for (const sev of [1, 5]) {
      wins[sev] = 0;
      for (let i = 0; i < RUNS; i++) {
        const r = runGame(game, sev, `win:${game.id}:${sev}:${i}`, bot, 120);
        if (r.state === "won") {
          wins[sev]++;
          const acc = r.g.accuracy();
          assert.ok(acc >= 0 && acc <= 100, `accuracy ${acc}`);
          assert.ok(Array.isArray(r.g.stats()) && r.g.stats().every(([k]) => typeof k === "string"));
        }
      }
    }
    assert.ok(wins[1] >= 36, `severity 1: ${wins[1]}/${RUNS} wins`);
    assert.ok(wins[5] >= 1, `severity 5: ${wins[5]}/${RUNS} wins`);
  });
}

test("every game carries what the host needs", () => {
  for (const game of GAME_LIST) {
    for (const k of ["id", "sceneKey", "title", "color", "goal", "controls"]) assert.ok(game[k], `${game.id}.${k}`);
    assert.match(game.color, /^#[0-9a-f]{6}$/i);
    assert.equal(typeof game.create, "function");
  }
});
