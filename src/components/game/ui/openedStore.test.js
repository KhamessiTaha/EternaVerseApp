import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markOpened, hasOpened, resetOpened } from './openedStore.js';
import { setCurrentUniverse } from '../universeScope.js';

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
};

test('a panel marked opened reads as opened, an untouched one does not', () => {
  const s = fakeStorage();
  markOpened('materials', s);
  assert.equal(hasOpened('materials', s), true);
  assert.equal(hasOpened('codex', s), false);
});

test('marking twice stores the id once', () => {
  const s = fakeStorage();
  markOpened('materials', s);
  markOpened('materials', s);
  assert.deepEqual(JSON.parse(s.data['ev:opened']), ['materials']);
});

test('corrupt JSON reads as nothing opened, and marking repairs it', () => {
  const s = fakeStorage({ 'ev:opened': '{not json' });
  assert.equal(hasOpened('materials', s), false);
  markOpened('materials', s);
  assert.deepEqual(JSON.parse(s.data['ev:opened']), ['materials']);
  assert.equal(hasOpened('materials', s), true);
});

test('a storage that throws never throws back', () => {
  const s = {
    getItem: () => { throw new Error('denied'); },
    setItem: () => { throw new Error('denied'); },
    removeItem: () => { throw new Error('denied'); },
  };
  assert.equal(hasOpened('materials', s), false);
  assert.doesNotThrow(() => markOpened('materials', s));
  assert.doesNotThrow(() => resetOpened(s));
});

test('no storage at all reads as nothing opened, with no throw', () => {
  assert.equal(hasOpened('materials', undefined), false);
  assert.doesNotThrow(() => markOpened('materials', undefined));
  assert.doesNotThrow(() => resetOpened(undefined));
});

test('resetOpened forgets every panel', () => {
  const s = fakeStorage();
  markOpened('materials', s);
  resetOpened(s);
  assert.equal(hasOpened('materials', s), false);
});

test('opened panels are per universe', () => {
  const s = fakeStorage();
  setCurrentUniverse('A');
  markOpened('materials', s);
  assert.equal(s.data['ev:opened:A'], '["materials"]');
  setCurrentUniverse('B');
  assert.equal(hasOpened('materials', s), false);
  setCurrentUniverse(null);
});