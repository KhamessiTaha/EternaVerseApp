// src/intro/skipGuard.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSkipGuard } from "./skipGuard.js";

const ev = (type, extra = {}) => ({
  type, ...extra, stopped: 0, prevented: 0,
  stopPropagation() { this.stopped++; },
  stopImmediatePropagation() { this.stopped++; },
  preventDefault() { this.prevented++; },
});

test("the first key or button skips once; every input is swallowed", () => {
  let skips = 0;
  const g = createSkipGuard(() => skips++);
  const events = [
    ev("keydown", { key: "Enter" }), ev("keydown", { key: "Enter", repeat: true }), ev("keyup", { key: "Enter" }),
    ev("pointerdown"), ev("mousedown"), ev("click"), ev("pointerup"),
  ];
  events.forEach((e) => g.handle(e));
  assert.equal(skips, 1);
  assert.equal(g.skipped, true);
  for (const e of events) assert.ok(e.stopped > 0 && e.prevented > 0, `${e.type} leaked`);
});

test("keyup, click and pointerup alone do not skip", () => {
  let skips = 0;
  const g = createSkipGuard(() => skips++);
  ["keyup", "click", "pointerup", "mouseup"].forEach((t) => g.handle(ev(t)));
  assert.equal(skips, 0);
});
