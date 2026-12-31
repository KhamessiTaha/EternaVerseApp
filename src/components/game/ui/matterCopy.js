// src/components/game/ui/matterCopy.js
//
// The Matter sheet's words. Elements are sorted by where they come from in
// cosmic history, so the sheet teaches why gold is rare while it shows what
// you hold; and a build says exactly what's missing instead of greying out.

export const ORIGINS = [
  { label: 'The Big Bang', tiers: [0] },
  { label: 'Living stars', tiers: [1] },
  { label: 'Collapsing stars', tiers: [2] },
  { label: 'Neutron-star mergers', tiers: [3, 4] },
  { label: 'The edges of physics', tiers: [5] },
];

/** [{ label, ids }] in ORIGINS order, ids in the order given; empty groups dropped. */
export function groupByOrigin(ids, materials) {
  return ORIGINS
    .map((o) => ({ label: o.label, ids: ids.filter((id) => o.tiers.includes(materials[id]?.tier)) }))
    .filter((g) => g.ids.length > 0);
}

const NAMES = {
  hydrogen: 'hydrogen', helium: 'helium', carbon: 'carbon', oxygen: 'oxygen', iron: 'iron',
  gold: 'gold', platinum: 'platinum', uranium: 'uranium', degenerate: 'degenerate matter', hawking: 'Hawking quanta',
};
const nameOf = (id) => NAMES[id] ?? id;
const NUMBER_WORDS = ['', 'it', 'both', 'all three', 'all four'];

// "a", "a and b", "a, b and c" - as segments, so amounts can be coloured.
function listSegments(items) {
  const out = [];
  items.forEach((item, i) => {
    if (i > 0) out.push({ text: i === items.length - 1 ? ' and ' : ', ', tone: null });
    out.push(item);
  });
  return out;
}

/**
 * What a build costs against what you hold.
 * { ok, text, missing: [ids short], segments: [{ text, tone: 'ok' | 'no' | null }] }
 */
export function costLine(cost, held = {}, availableIds = []) {
  const entries = Object.entries(cost || {});
  const have = (id) => Number(held?.[id]) || 0;
  const missing = entries.filter(([id, need]) => have(id) < need).map(([id]) => id);

  let segments;
  if (missing.length === 0) {
    const exact = entries.every(([id, need]) => have(id) === need);
    const tail = exact ? 'exactly enough' : (NUMBER_WORDS[entries.length] ?? `all ${entries.length}`);
    segments = [
      ...listSegments(entries.map(([id, need]) => ({ text: `${need} ${nameOf(id)}`, tone: 'ok' }))),
      { text: `, you have ${tail}`, tone: null },
    ];
  } else {
    const unmade = missing.filter((id) => !availableIds.includes(id));
    const short = missing.map((id) => {
      const need = cost[id] - have(id);
      return { text: have(id) > 0 ? `${need} more ${nameOf(id)}` : `${need} ${nameOf(id)}`, tone: 'no' };
    });
    segments = [{ text: 'Needs ', tone: null }, ...listSegments(short)];
    if (unmade.length === missing.length) {
      segments.push({ text: ", which this universe hasn't made yet", tone: null });
    } else if (unmade.length > 0) {
      segments.push({ text: `. This universe hasn't made ${unmade.map(nameOf).join(' or ')} yet`, tone: null });
    }
  }

  return {
    ok: missing.length === 0,
    text: segments.map((s) => s.text).join(''),
    missing,
    segments,
  };
}
