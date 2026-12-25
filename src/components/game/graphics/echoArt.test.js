// src/components/game/graphics/echoArt.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { paintEcho, ECHO_ART_IDS } from "./echoArt.js";
import { ECHO_KIND_IDS } from "../world/echoes.js";

// Just enough of CanvasRenderingContext2D to run a painter and count strokes.
const fakeCtx = () => {
  const calls = { fill: 0, stroke: 0 };
  return {
    calls,
    createRadialGradient: () => ({ addColorStop() {} }),
    beginPath() {}, arc() {}, moveTo() {}, lineTo() {},
    fill() { calls.fill++; },
    stroke() { calls.stroke++; },
  };
};

test("every echo kind has a portrait", () => {
  assert.deepEqual([...ECHO_ART_IDS].sort(), [...ECHO_KIND_IDS].sort());
});

test("each portrait paints something and restores normal compositing", () => {
  for (const id of ECHO_ART_IDS) {
    const ctx = fakeCtx();
    assert.equal(paintEcho(ctx, 256, id), true, id);
    assert.ok(ctx.calls.fill + ctx.calls.stroke > 3, `${id} drew almost nothing`);
    assert.equal(ctx.globalCompositeOperation, "source-over");
  }
  assert.equal(paintEcho(fakeCtx(), 256, "nope"), false);
});
