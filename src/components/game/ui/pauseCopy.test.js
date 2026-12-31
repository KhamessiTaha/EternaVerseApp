import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MENU_GROUPS, universeSentence } from './pauseCopy.js';

test('the menu has three groups, by what each system is for', () => {
  assert.deepEqual(MENU_GROUPS.map((g) => g.title), ['The universe', 'Your vessel', 'You']);
});

test('entries keep the panel ids the opening code already uses, in order', () => {
  assert.deepEqual(
    MENU_GROUPS.map((g) => g.entries.map((e) => e.id)),
    [['map', 'codex', 'chronicle', 'locator'], ['materials', 'outfitting', 'hangar'], ['missions', 'self', 'transmissions', 'achievements']],
  );
});

test('entry labels and hotkeys', () => {
  const entries = MENU_GROUPS.flatMap((g) => g.entries);
  assert.deepEqual(entries.map((e) => e.label), [
    'Map', 'Codex', 'Chronicle', 'Peoples', 'Matter and building', 'Crafting', 'Hangar',
    'Objectives', 'The Self', 'Transmissions', 'Achievements',
  ]);
  assert.deepEqual(entries.map((e) => e.hotkey), ['M', 'C', 'L', 'B', 'I', 'U', 'H', 'O', 'J', 'T', 'P']);
});

test('every entry says what it does in one short line', () => {
  for (const e of MENU_GROUPS.flatMap((g) => g.entries)) {
    assert.ok(e.description && e.description.length > 0, `${e.id} has no description`);
    assert.ok(e.description.length <= 70, `${e.id} description is ${e.description.length} characters`);
  }
});

test('universeSentence: age in words, then who is alive', () => {
  assert.equal(
    universeSentence({ ageYears: 4.2e9, alive: 3, chosenAlive: true }),
    'Four billion years old. Three peoples are alive, and one of them is yours.',
  );
  assert.equal(universeSentence({ ageYears: 3.5e8, alive: 1, chosenAlive: false }), '350 million years old. One people is alive.');
  assert.equal(universeSentence({ ageYears: 1.2e9, alive: 0 }), 'One billion years old. No people has risen yet.');
});

test('universeSentence: digits past twenty billion and past twelve peoples', () => {
  assert.equal(universeSentence({ ageYears: 2.5e10, alive: 13 }), '25 billion years old. 13 peoples are alive.');
  assert.equal(universeSentence({ ageYears: 2e10, alive: 12 }), 'Twenty billion years old. Twelve peoples are alive.');
});
