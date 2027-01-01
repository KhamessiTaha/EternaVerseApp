// src/components/game/minigames/handsOff.test.js
//
// Rule 1 of the design: no anomaly game can be won by leaving it alone. Every
// game, every severity, 40 seeded runs with no input at all must end in a loss
// within 35 seconds of game time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GAME_LIST } from "./games/index.js";
import { runGame } from "./testBots.js";

const RUNS = 40;
const LIMIT = 35;

for (const game of GAME_LIST) {
  for (let sev = 1; sev <= 5; sev++) {
    test(`${game.id} severity ${sev} cannot be won hands-off`, () => {
      for (let i = 0; i < RUNS; i++) {
        const r = runGame(game, sev, `${game.id}:${sev}:${i}`, null, LIMIT + 1);
        assert.equal(r.state, "lost", `run ${i} ended ${r.state} at ${r.t.toFixed(1)} s`);
        assert.ok(r.t <= LIMIT, `run ${i} took ${r.t.toFixed(1)} s to lose`);
        assert.ok(r.g.reason, "a loss says why");
      }
    });
  }
}
