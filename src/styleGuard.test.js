// The Spectral lines finish line (docs/superpowers/specs/2026-12-30-spectral-lines-ui-design.md).
//
// The old look was monospace, tracked caps, sub-13px text and the old Tailwind
// colour names. Files still in that style are listed in UNMIGRATED, and the
// list only shrinks: a migrated file must leave it, and a new file may never
// join it. The rework is done when the list is empty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('.', import.meta.url));

const OLD_STYLE = [
  /\bfont-mono\b/,
  /(?<![A-Za-z])uppercase\b/,
  /\btracking-(wide|wider|widest|\[)/,
  /\btext-\[(9|10|11|12)px\]/,
  /\btext-xs\b/,
  /\b(bg|text|border|from|to|via|stroke|fill|ring|divide|shadow|placeholder|outline|decoration)-(void|ink|accent|good|warn|critical|line)\b/,
  /IBM Plex/,
  /â€|â†/,
];

const UNMIGRATED = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(js|jsx)$/.test(name) && !/\.test\.js$/.test(name)) out.push(full);
  }
  return out;
}

const rel = (full) => relative(SRC, full).split(sep).join('/');

function firstOffence(text) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (OLD_STYLE.some((re) => re.test(lines[i]))) return `${i + 1}: ${lines[i].trim().slice(0, 120)}`;
  }
  return null;
}

const offenders = new Map();
for (const full of walk(SRC)) {
  const r = rel(full);
  if (r.startsWith('pages/dev/')) continue;
  const hit = firstOffence(readFileSync(full, 'utf8'));
  if (hit) offenders.set(r, hit);
}

test('every file in the old style is listed in UNMIGRATED', () => {
  const unlisted = [...offenders.keys()].filter((f) => !UNMIGRATED.includes(f)).sort();
  assert.deepEqual(
    unlisted, [],
    `Old style in files not listed as unmigrated:\n${unlisted.map((f) => `  ${f}  (${offenders.get(f)})`).join('\n')}\n${JSON.stringify(unlisted)}`,
  );
});

test('tailwind config has no legacy tokens', () => {
  const config = readFileSync(fileURLToPath(new URL('../tailwind.config.js', import.meta.url)), 'utf8');
  const legacy = [...config.matchAll(/^\s*(void|line|ink|accent|good|warn|critical|mono)\s*:/gm)].map((m) => m[1]);
  assert.deepEqual(legacy, [], `legacy tokens still in tailwind.config.js: ${legacy.join(', ')}`);
});

test('every file listed in UNMIGRATED still needs migrating', () => {
  const stale = UNMIGRATED.filter((f) => !offenders.has(f));
  assert.deepEqual(stale, [], stale.map((f) => `remove ${f} from UNMIGRATED`).join('\n'));
});
