import test from "node:test";
import assert from "node:assert/strict";
import { pushToast, MAX_VISIBLE } from "./toastQueue.js";

const t = (id, message, variant = "info") => ({ id, message, variant });

test("at most three toasts are on screen; the oldest make room", () => {
  assert.equal(MAX_VISIBLE, 3);
  let list = [];
  for (let i = 1; i <= 5; i++) list = pushToast(list, t(i, `m${i}`));
  assert.deepEqual(list.map((x) => x.id), [3, 4, 5]);
});

test("the same message again refreshes its toast instead of stacking a copy", () => {
  let list = [t(1, "Daily Survey: Catalogue 2 nebulae (+20 RP)", "success"), t(2, "other")];
  list = pushToast(list, t(3, "Daily Survey: Catalogue 2 nebulae (+20 RP)", "success"));
  assert.deepEqual(list.map((x) => x.id), [2, 3], "one copy, moved to newest");
});

test("same words in a different tone are a different toast", () => {
  const list = pushToast([t(1, "Saved", "success")], t(2, "Saved", "error"));
  assert.equal(list.length, 2);
});
