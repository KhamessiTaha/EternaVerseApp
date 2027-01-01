// src/version.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { versionLabel, isNewerVersion, isUpdateAvailable, updateNoticeSpot } from "./version.js";
import { cleanVersion } from "../scripts/appVersion.js";

test("labels", () => {
  assert.equal(versionLabel("0.3.0"), "v0.3.0");
  assert.equal(versionLabel("dev-abc1234"), "dev-abc1234");
  assert.equal(versionLabel(""), "dev");
  assert.equal(cleanVersion("v1.2.3"), "1.2.3");
  assert.equal(cleanVersion(" 1.2.3 "), "1.2.3");
  assert.equal(cleanVersion("main"), "main");
});

test("isNewerVersion compares numerically, not as text", () => {
  assert.equal(isNewerVersion("0.10.0", "0.9.9"), true);
  assert.equal(isNewerVersion("v1.0.0", "0.99.0"), true);
  assert.equal(isNewerVersion("0.3.0", "0.3.0"), false);
  assert.equal(isNewerVersion("0.2.9", "0.3.0"), false);
  assert.equal(isNewerVersion("dev-abc", "0.3.0"), false);
});

test("update offered for a newer deploy only", () => {
  const running = { version: "0.3.0", commit: "aaa" };
  assert.equal(isUpdateAvailable({ version: "0.4.0", commit: "bbb" }, running), true);
  assert.equal(isUpdateAvailable({ version: "0.3.0", commit: "bbb" }, running), false, "same version: a chore deploy");
  assert.equal(isUpdateAvailable({ version: "0.2.0", commit: "bbb" }, running), false, "rolled back: don't nag");
  assert.equal(isUpdateAvailable(null, running), false);
});

test("fallback builds compare by commit", () => {
  assert.equal(isUpdateAvailable({ version: "dev-bbb", commit: "bbb" }, { version: "dev-aaa", commit: "aaa" }), true);
  assert.equal(isUpdateAvailable({ version: "dev-aaa", commit: "aaa" }, { version: "dev-aaa", commit: "aaa" }), false);
});

test("the update notice sits by the menu's version line, else in the header band", () => {
  assert.equal(updateNoticeSpot("/menu"), "menu");
  assert.equal(updateNoticeSpot("/gameplay/abc"), "header");
  assert.equal(updateNoticeSpot("/"), "header");
  assert.equal(updateNoticeSpot(undefined), "header");
});
