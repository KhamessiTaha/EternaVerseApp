import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countWords, eraLine, ageParts, travelLine, yearsPhrase, cometCopy } from './hudCopy.js';
import { cometReadout } from '../world/lifeComet.js';
import { formatTrend } from './statusHelpers.js';

test('eraLine names the era and the difficulty in one plain sentence', () => {
  assert.equal(eraLine('stellar_peak', 'Intermediate'), 'The stellar peak, on intermediate');
  assert.equal(eraLine('galaxy_formation', 'Beginner'), 'Galaxies are forming, on beginner');
  assert.equal(eraLine('degenerate_era', 'Advanced'), 'The degenerate era, on advanced');
  assert.equal(eraLine('dark_ages'), 'The dark ages');
  assert.equal(eraLine('nonsense', undefined), 'An unknown era');
});

test('ageParts gives the big number and its unit in words', () => {
  assert.deepEqual(ageParts(4.213e9), { value: '4.213', unit: 'billion years' });
  assert.deepEqual(ageParts(3.5e8), { value: '350', unit: 'million years' });
  assert.deepEqual(ageParts(0), { value: '0', unit: 'million years' });
  assert.deepEqual(ageParts(undefined), { value: '0', unit: 'million years' });
});

test('yearsPhrase writes a step span in words', () => {
  assert.equal(yearsPhrase(4e7), '40 million years');
  assert.equal(yearsPhrase(6e7), '60 million years');
  assert.equal(yearsPhrase(1.5e9), '1.5 billion years');
});

test('travelLine says how far to the next step, or that time is holding', () => {
  assert.equal(travelLine({ moving: true, fraction: 0.7 }, 'Intermediate'), 'Next step in 0.9 sectors, worth 40 million years');
  assert.equal(travelLine({ moving: true, fraction: 0 }, 'Beginner'), 'Next step in 3.0 sectors, worth 60 million years');
  assert.equal(travelLine({ moving: false, fraction: 0.4 }, 'Intermediate'), 'Time holds while you hold still');
});

test('formatTrend reads as words, not arrows', () => {
  assert.equal(formatTrend(0), 'stable');
  assert.equal(formatTrend(0.08), 'improving fast');
  assert.equal(formatTrend(0.02), 'improving');
  assert.equal(formatTrend(-0.02), 'declining');
  assert.equal(formatTrend(-0.08), 'declining fast');
});

test('cometCopy turns the comet readout into a sentence-case head, an optional key and plain detail', () => {
  assert.deepEqual(cometCopy(cometReadout({ state: 'free', msLeft: 65000, dx: 3000, dy: 0 })).head, 'Life comet');
  const free = cometCopy(cometReadout({ state: 'free', msLeft: 65000, dx: 3000, dy: 0 }));
  assert.equal(free.key, null);
  assert.ok(!free.detail.includes(' · '));
  assert.ok(free.detail.startsWith('1:05 to catch it, '));
  const tow = cometCopy(cometReadout({ state: 'towed', msLeft: 20000, scale: 'galactic' }));
  assert.equal(tow.head, 'Life comet in tow');
  assert.equal(tow.detail, 'melting 0:20, carry it into a star system');
  const aim = cometCopy(cometReadout({ state: 'towed', msLeft: 9000, scale: 'planetary', target: { name: 'Vela b', objectClass: 'ocean world' } }));
  assert.equal(aim.key, 'F');
  assert.equal(aim.head, 'release');
  assert.equal(aim.detail, 'melting 0:09, nearest world that can bear life: Vela b (ocean world)');
  assert.equal(cometCopy(null), null);
});

test('countWords names big counts past a trillion, to three figures', () => {
  assert.equal(countWords(0), '0');
  assert.equal(countWords(950), '950');
  assert.equal(countWords(1.2e9), '1.2 billion');
  assert.equal(countWords(2.5e15), '2.5 quadrillion');
  assert.equal(countWords(4.8e20), '480 quintillion');
  assert.equal(countWords(3e23), '300 sextillion');
  assert.equal(countWords(NaN), '0');
});