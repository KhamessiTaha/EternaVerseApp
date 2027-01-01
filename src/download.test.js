// src/download.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { installerFromRelease, installerNote, DESKTOP_RELEASES_PAGE } from "./download.js";

const RELEASE = {
  tag_name: "v0.8.0",
  html_url: "https://github.com/KhamessiTaha/EternaVerseDesktop/releases/tag/v0.8.0",
  assets: [
    { name: "EternaVerse-Setup-0.8.0.exe.blockmap", size: 120000, browser_download_url: "https://example.test/blockmap" },
    { name: "latest.yml", size: 400, browser_download_url: "https://example.test/latest.yml" },
    { name: "EternaVerse-Setup-0.8.0.exe", size: 118589805, browser_download_url: "https://example.test/EternaVerse-Setup-0.8.0.exe" },
  ],
};

test("the installer is the release's .exe, not its blockmap", () => {
  assert.deepEqual(installerFromRelease(RELEASE), {
    version: "0.8.0",
    url: "https://example.test/EternaVerse-Setup-0.8.0.exe",
    sizeMb: 113,
  });
});

test("a release without an .exe falls back to its own page", () => {
  const rel = { ...RELEASE, assets: [RELEASE.assets[1]] };
  assert.deepEqual(installerFromRelease(rel), { version: "0.8.0", url: RELEASE.html_url, sizeMb: null });
});

test("nothing usable falls back to the latest-release page", () => {
  for (const rel of [null, undefined, {}, { message: "API rate limit exceeded" }, "oops"]) {
    assert.deepEqual(installerFromRelease(rel), { version: null, url: DESKTOP_RELEASES_PAGE, sizeMb: null });
  }
});

test("the note under the button says what you get", () => {
  assert.equal(installerNote({ version: "0.8.0", sizeMb: 113 }), "Windows installer, v0.8.0, 113 MB");
  assert.equal(installerNote({ version: "0.8.0", sizeMb: null }), "Windows installer, v0.8.0");
  assert.equal(installerNote({ version: null, sizeMb: null }), "Windows installer");
});
