import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PALETTE, HEX, FONTS, CONTINUUM,
  spectrumPosition, spectrumColor, stabilityWord, fontsReady,
} from './theme.js';

test('palette matches the spec', () => {
  assert.deepEqual(PALETTE, {
    star: '#EEE8DA', star2: '#ABA597', star3: '#736E64',
    hbeta: '#8AAEFF', halpha: '#F2645E', oiii: '#72DBBB', sodium: '#F5BA4E', curator: '#C9B7FF',
  });
  assert.equal(HEX.star, 0xEEE8DA);
  assert.equal(HEX.halpha, 0xF2645E);
  assert.match(FONTS.serif, /^"Spectral"/);
  assert.match(FONTS.cond, /^"Barlow Semi Condensed"/);
  assert.equal(CONTINUUM.length, 5);
});

test('spectrumPosition puts steady on the left, torn on the right', () => {
  assert.equal(spectrumPosition(1), 0);
  assert.equal(spectrumPosition(0), 1);
  assert.ok(Math.abs(spectrumPosition(0.82) - 0.18) < 1e-9);
  assert.equal(spectrumPosition(1.4), 0);
  assert.equal(spectrumPosition(-1), 1);
  assert.equal(spectrumPosition(undefined), 0);
  assert.equal(spectrumPosition(NaN), 0);
});

test('spectrumColor samples the continuum', () => {
  assert.equal(spectrumColor(0), '#5d7bff');
  assert.equal(spectrumColor(1), '#ff4545');
  assert.equal(spectrumColor(0.48), '#eef2b0');
  assert.equal(spectrumColor(0.11), '#76a6ff');
});

test('stabilityWord follows the fabric bands', () => {
  assert.equal(stabilityWord(0.7), 'holding');
  assert.equal(stabilityWord(0.69), 'rippling');
  assert.equal(stabilityWord(0.45), 'rippling');
  assert.equal(stabilityWord(0.44), 'fraying');
  assert.equal(stabilityWord(0.25), 'fraying');
  assert.equal(stabilityWord(0.24), 'tearing');
  assert.equal(stabilityWord(undefined), 'holding');
});

test('fontsReady resolves true once every face loads', async () => {
  const asked = [];
  const doc = { fonts: { load: (f) => { asked.push(f); return Promise.resolve([]); } } };
  assert.equal(await fontsReady({ doc }), true);
  assert.deepEqual(asked.sort(), [
    '300 16px "Spectral"',
    '400 16px "Barlow Semi Condensed"',
    '500 16px "Barlow Semi Condensed"',
    'italic 300 16px "Spectral"',
  ].sort());
});

test('fontsReady gives up after the timeout', async () => {
  const doc = { fonts: { load: () => new Promise(() => {}) } };
  assert.equal(await fontsReady({ doc, timeoutMs: 20 }), false);
});

test('fontsReady is false without a font API or when a load fails', async () => {
  assert.equal(await fontsReady({ doc: {} }), false);
  assert.equal(await fontsReady({ doc: undefined }), false);
  const doc = { fonts: { load: () => Promise.reject(new Error('nope')) } };
  assert.equal(await fontsReady({ doc }), false);
});
