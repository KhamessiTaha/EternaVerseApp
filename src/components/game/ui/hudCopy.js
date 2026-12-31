// src/components/game/ui/hudCopy.js
//
// The HUD's words, kept pure so they can be tested: plain sentence case, no
// units a newcomer has to decode ("billion years", not "Gyr").
import { SECTORS_PER_STEP, yearsPerStep } from '../world/travelConfig.js';

const PHASE_SENTENCE = {
  dark_ages: 'The dark ages',
  reionization: 'Reionization',
  galaxy_formation: 'Galaxies are forming',
  stellar_peak: 'The stellar peak',
  gradual_decline: 'The long decline',
  twilight_era: 'The twilight era',
  degenerate_era: 'The degenerate era',
};

export function eraLine(phase, difficulty) {
  const era = PHASE_SENTENCE[phase];
  if (!era) return 'An unknown era';
  return difficulty ? `${era}, on ${String(difficulty).toLowerCase()}` : era;
}

export function ageParts(ageYears) {
  const age = Number.isFinite(ageYears) ? Math.max(0, ageYears) : 0;
  if (age >= 1e9) return { value: (age / 1e9).toFixed(3), unit: 'billion years' };
  return { value: String(Math.round(age / 1e6)), unit: 'million years' };
}

// A count the player reads as words, to three figures: "480 quintillion", not
// "480000000.00 trillion". Star counts pass 1e20 well before a universe ends.
const COUNT_TIERS = [
  [1e24, 'septillion'], [1e21, 'sextillion'], [1e18, 'quintillion'], [1e15, 'quadrillion'],
  [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'],
];
export function countWords(n) {
  if (!Number.isFinite(n) || n <= 0) return '0';
  const tier = COUNT_TIERS.find(([size]) => n >= size);
  if (!tier) return Math.round(n).toLocaleString('en-US');
  return `${parseFloat((n / tier[0]).toPrecision(3)).toLocaleString('en-US')} ${tier[1]}`;
}

export function yearsPhrase(years) {
  if (years >= 1e9) return `${parseFloat((years / 1e9).toFixed(1))} billion years`;
  return `${Math.round(years / 1e6)} million years`;
}

export function travelLine(travel, difficulty) {
  if (!travel?.moving) return 'Time holds while you hold still';
  const fraction = Math.min(1, Math.max(0, travel.fraction ?? 0));
  const left = ((1 - fraction) * SECTORS_PER_STEP).toFixed(1);
  return `Next step in ${left} sectors, worth ${yearsPhrase(yearsPerStep(difficulty))}`;
}

// world/lifeComet.js cometReadout() speaks in the old HUD's capitals and middle
// dots, and its tests pin that text. This re-voices it for the new HUD: a
// sentence-case head, the key to press if there is one, and the detail as one
// plain clause list.
export function cometCopy(readout) {
  if (!readout) return null;
  const [first, ...rest] = readout.replace(/^◇\s*/, '').split(' · ');
  const keyed = first.match(/^\[(\w+)\]\s*(.*)$/);
  const head = keyed ? keyed[2] : first.charAt(0) + first.slice(1).toLowerCase();
  return { head, key: keyed ? keyed[1] : null, detail: rest.join(', ') };
}
