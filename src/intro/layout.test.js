// src/intro/layout.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { titleSize, pushAt, emissionGaps, spectrumWidth, makeWarp } from "./layout.js";
import { INTRO_LENGTH, L0, L1 } from "./timeline.js";

test("title size follows the window, within 56..104 px", () => {
  assert.equal(titleSize(1600, 0), 86.4);
  assert.equal(titleSize(3000, 0), 104);
  assert.equal(titleSize(640, 0), 56);
  assert.ok(Math.abs(titleSize(1600, 0.085) - 86.4 * 1.051) < 1e-9);
});

test("the camera pushes 0.085 over the run, and not at all with reduced motion", () => {
  assert.equal(pushAt(0, false), 0);
  assert.ok(Math.abs(pushAt(INTRO_LENGTH, false) - 0.085) < 1e-9);
  assert.equal(pushAt(5, true), 0);
});

for (const [W, titleW] of [[1280, 300], [1366, 330], [1600, 466], [2560, 562], [640, 302]]) {
  test(`at ${W} px the four lines bracket the title symmetrically, in true order`, () => {
    const size = titleSize(W, 0), cx = W / 2;
    const gaps = emissionGaps(titleW, size);
    assert.ok(Math.abs(gaps.inner - (titleW / 2 + size * 0.55)) < 1e-9);
    assert.ok(Math.abs(gaps.outer - (gaps.inner + size * 0.34)) < 1e-9);
    const bw = spectrumWidth(W, 1, gaps, size);
    const bx = makeWarp({ cx, bw, ...gaps });
    assert.ok(Math.abs(bx(486.1) - (cx - gaps.outer)) < 1e-6);
    assert.ok(Math.abs(bx(500.7) - (cx - gaps.inner)) < 1e-6);
    assert.ok(Math.abs(bx(589.0) - (cx + gaps.inner)) < 1e-6);
    assert.ok(Math.abs(bx(656.3) - (cx + gaps.outer)) < 1e-6);
    assert.ok(Math.abs(bx(L0) - (cx - bw / 2)) < 1e-6 && Math.abs(bx(L1) - (cx + bw / 2)) < 1e-6);
    for (let w = L0; w < L1; w += 1) assert.ok(bx(w + 1) > bx(w), `not increasing at ${w}`);
  });
}
