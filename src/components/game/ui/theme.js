// src/components/game/ui/theme.js
//
// The Spectral lines palette, fonts and the spectrum meter's maths, shared by
// React (through Tailwind tokens of the same names) and by Phaser text, which
// can't read CSS. Spec: docs/superpowers/specs/2026-12-30-spectral-lines-ui-design.md
//
// Every colour is an emission line and means one thing: hbeta steady and
// information, halpha danger, oiii life, sodium research and warnings, curator
// the Curator's own light. Everything else is starlight.

export const PALETTE = Object.freeze({
  star: '#EEE8DA',
  star2: '#ABA597',
  star3: '#736E64',
  hbeta: '#8AAEFF',
  halpha: '#F2645E',
  oiii: '#72DBBB',
  sodium: '#F5BA4E',
  curator: '#C9B7FF',
});

export const HEX = Object.freeze(
  Object.fromEntries(Object.entries(PALETTE).map(([k, v]) => [k, parseInt(v.slice(1), 16)])),
);

export const FONTS = Object.freeze({
  serif: '"Spectral", Georgia, serif',
  cond: '"Barlow Semi Condensed", "Segoe UI", sans-serif',
});

// Blue (steady) to red (torn). A value v sits at 1 - v along the bar.
export const CONTINUUM = Object.freeze([
  [0, '#5d7bff'],
  [0.22, '#8fd0ff'],
  [0.48, '#eef2b0'],
  [0.72, '#ffb45a'],
  [1, '#ff4545'],
]);

const clamp01 = (x) => Math.min(1, Math.max(0, x));

export function spectrumPosition(v) {
  if (!Number.isFinite(v)) return 0;
  return 1 - clamp01(v);
}

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (n) => n.toString(16).padStart(2, '0');

export function spectrumColor(pos) {
  const p = Number.isFinite(pos) ? clamp01(pos) : 0;
  for (let i = 1; i < CONTINUUM.length; i++) {
    const [p1, c1] = CONTINUUM[i];
    if (p <= p1) {
      const [p0, c0] = CONTINUUM[i - 1];
      const t = p1 === p0 ? 0 : (p - p0) / (p1 - p0);
      const a = channels(c0);
      const b = channels(c1);
      return `#${a.map((x, k) => toHex(Math.round(x + (b[k] - x) * t))).join('')}`;
    }
  }
  return CONTINUUM[CONTINUUM.length - 1][1];
}

// Same bands as the old "Fabric" reading, so the word and the field agree.
export function stabilityWord(s) {
  const v = Number.isFinite(s) ? s : 1;
  if (v >= 0.7) return 'holding';
  if (v >= 0.45) return 'rippling';
  if (v >= 0.25) return 'fraying';
  return 'tearing';
}

const FACES = [
  '300 16px "Spectral"',
  'italic 300 16px "Spectral"',
  '400 16px "Barlow Semi Condensed"',
  '500 16px "Barlow Semi Condensed"',
];

// Phaser bakes text into canvases, so text drawn before the fonts arrive keeps
// the fallback face for good. The game waits on this - but never forever.
export function fontsReady({ doc, timeoutMs = 3000 } = {}) {
  if (!doc?.fonts?.load) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    Promise.all(FACES.map((f) => doc.fonts.load(f))).then(
      () => { clearTimeout(timer); resolve(true); },
      () => { clearTimeout(timer); resolve(false); },
    );
  });
}
