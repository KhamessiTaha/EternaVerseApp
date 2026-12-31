import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORIGINS, groupByOrigin, costLine } from './matterCopy.js';
import { MATERIALS, MATERIAL_IDS } from '../world/materials.js';

const ALL = [...MATERIAL_IDS];

test('elements group by where they come from in cosmic history, in order', () => {
  assert.deepEqual(ORIGINS.map((o) => o.label), [
    'The Big Bang', 'Living stars', 'Collapsing stars', 'Neutron-star mergers', 'The edges of physics',
  ]);
  assert.deepEqual(groupByOrigin(MATERIAL_IDS, MATERIALS), [
    { label: 'The Big Bang', ids: ['hydrogen', 'helium'] },
    { label: 'Living stars', ids: ['carbon', 'oxygen'] },
    { label: 'Collapsing stars', ids: ['iron'] },
    { label: 'Neutron-star mergers', ids: ['gold', 'platinum', 'uranium'] },
    { label: 'The edges of physics', ids: ['degenerate', 'hawking'] },
  ]);
});

test('empty origin groups are dropped', () => {
  assert.deepEqual(groupByOrigin(['iron', 'hydrogen'], MATERIALS), [
    { label: 'The Big Bang', ids: ['hydrogen'] },
    { label: 'Collapsing stars', ids: ['iron'] },
  ]);
});

test('costLine: affordable, with room to spare', () => {
  const c = costLine({ iron: 6, carbon: 4 }, { iron: 12, carbon: 86 }, ALL);
  assert.equal(c.ok, true);
  assert.equal(c.text, '6 iron and 4 carbon, you have both');
  assert.deepEqual(c.missing, []);
});

test('costLine: affordable to the last unit', () => {
  const c = costLine({ iron: 12, gold: 2 }, { iron: 12, gold: 2 }, ALL);
  assert.equal(c.ok, true);
  assert.equal(c.text, '12 iron and 2 gold, you have exactly enough');
});

test('costLine: an input this universe has not made yet', () => {
  const c = costLine({ carbon: 10, oxygen: 8, uranium: 1 }, { carbon: 86, oxygen: 54 }, ALL.filter((id) => id !== 'uranium'));
  assert.equal(c.ok, false);
  assert.deepEqual(c.missing, ['uranium']);
  assert.equal(c.text, "Needs 1 uranium, which this universe hasn't made yet");
});

test('costLine: an input that exists but is not held', () => {
  const c = costLine({ carbon: 10, oxygen: 8, uranium: 1 }, { carbon: 86, oxygen: 54 }, ALL);
  assert.equal(c.ok, false);
  assert.equal(c.text, 'Needs 1 uranium');
});

test('costLine: three inputs read as a list', () => {
  const c = costLine({ carbon: 10, oxygen: 8, uranium: 1 }, { carbon: 86, oxygen: 54, uranium: 3 }, ALL);
  assert.equal(c.ok, true);
  assert.equal(c.text, '10 carbon, 8 oxygen and 1 uranium, you have all three');
});

test('costLine: segments carry which amounts are short, for colour', () => {
  const c = costLine({ iron: 12, gold: 2 }, { iron: 12 }, ALL);
  assert.equal(c.ok, false);
  assert.deepEqual(c.missing, ['gold']);
  assert.deepEqual(c.segments.filter((s) => s.tone === 'no').map((s) => s.text), ['2 gold']);
});
