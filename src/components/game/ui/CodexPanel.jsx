// src/components/game/ui/CodexPanel.jsx
//
// Everything you've identified, the twelve Wonders and the principles behind
// the game's physics. A sheet with four text tabs; the catalogue and the
// principles are a list beside a reading, each scrolling on its own. Lore
// (LoreTab) is what comets, dying stars and derelicts have told you.
import { useMemo, useState } from 'react';
import { KNOWN_CLASS_COUNT, getClassInfo } from '../world/researchValues.js';
import { getScaleClassInfo } from '../world/worldScales.js';
import { ANOMALY_TYPE_MAP } from '../constants';
import { getCodexEntry, getCodexContainment } from '../content/codexEntries.js';
import { CODEX_PRINCIPLES, getPrinciple } from '../content/codexPrinciples.js';
import { WONDER_COUNT, isWonderClass, wonderKind } from '../world/wonders.js';
import { setProgress, GRAND_SET } from '../world/wonderSets.js';
import { RUMOUR_MAX } from '../world/rumours.js';
import { echoKind, echoLore } from '../world/echoes.js';
import { Sheet } from './Sheet';
import { LoreTab } from './LoreTab';
import { Key } from './primitives';

// Rarity is a word in its colour, not a pill.
const RARITY_COLOR = {
  common: 'text-star-2',
  uncommon: 'text-oiii',
  rare: 'text-hbeta',
  exceptional: 'text-sodium',
  legendary: 'text-sodium font-medium',
};

const isWonder = (d) => d.category === 'wonder' || isWonderClass(d.objectClass);
// Legacy echoes (world/echoes.js): from the player's own past, not a class.
const isEcho = (d) => d.category === 'echo';

const GROUPS = [
  // Wonders first: they're the trophies, and the ones you hunted for.
  { id: 'wonder', label: 'Wonders', match: isWonder },
  { id: 'echo', label: 'Echoes', match: isEcho },
  { id: 'galaxy', label: 'Galaxies', match: (d) => d.category === 'galaxy' },
  { id: 'phenomenon', label: 'Phenomena', match: (d) => d.category === 'phenomenon' || d.category === 'nebula' },
  { id: 'star', label: 'Stars', match: (d) => d.category === 'star' },
  { id: 'planet', label: 'Planets', match: (d) => d.category === 'planet' },
  { id: 'anomaly', label: 'Anomalies', match: (d) => d.category === 'anomaly' },
];

// Module-level so it isn't redefined every render (which remounts the tab bar).
const TabButton = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={`font-cond text-[16px] pb-1.5 border-b-2 transition-colors ${
      active ? 'border-star text-star' : 'border-transparent text-star-2 hover:text-star'
    }`}
  >
    {children}
  </button>
);

// A list entry: the selected one carries a starlight edge, nothing else does.
const ListButton = ({ active, onClick, title, sub }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full text-left pl-3 pr-2 py-2 border-l-2 transition-colors ${
      active ? 'border-star bg-star/[0.05]' : 'border-transparent hover:bg-star/[0.03]'
    }`}
  >
    <div className={`text-[15px] ${active ? 'text-star' : 'text-star-2'}`}>{title}</div>
    {sub && <div className="text-[13px] text-star-3">{sub}</div>}
  </button>
);

const Reading = ({ label, value }) => (
  <div>
    <div className="text-[14px] text-star-2">{label}</div>
    <div className="text-[16px] font-medium tabular-nums text-star">{value}</div>
  </div>
);

const HABITAT_HINT = { cluster: 'Lives in clusters', filament: 'Lives along filaments', void: 'Lives in voids' };
const habitatOf = (kind) => {
  const h = wonderKind(kind)?.habitat || {};
  return Object.entries(h).sort((a, b) => b[1] - a[1])[0]?.[0];
};

// The collection screen: four sets of three, the grand total, and the leads
// the Curator has passed on. Unfound Wonders show only their SIGNATURE - what
// a sweep would hear - and where they tend to live, so the Codex teaches you
// how to hunt for them without telling you what they are.
const WondersTab = ({ found, leads }) => {
  const progress = setProgress(found);
  const total = progress.reduce((s, p) => s + p.got.length, 0);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-6">
        <p className="font-serif text-[16px] leading-relaxed text-star-2 max-w-[440px]">
          Twelve kinds of Wonder, in four sets. Each set lives mostly in one part of the cosmic web; finish one
          and the server pays a bonus. Find all twelve for <span className="text-sodium">{GRAND_SET.label}</span>.
        </p>
        <div className="text-right shrink-0">
          <div className="font-serif font-light text-[30px] leading-none tabular-nums text-sodium">
            {total}<span className="text-[18px] text-star-2"> of {WONDER_COUNT}</span>
          </div>
          <div className="text-[14px] text-star-2 mt-1">{GRAND_SET.bonus} research when complete</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-8 mt-4">
        {progress.map((s) => (
          <section key={s.id} className="py-4 border-t border-star/10">
            <div className="flex items-baseline justify-between gap-3">
              <h4 className={`font-serif text-[21px] leading-tight ${s.complete ? 'text-sodium' : 'text-star'}`}>{s.label}</h4>
              <span className={`text-[14px] tabular-nums shrink-0 ${s.complete ? 'text-sodium' : 'text-star-2'}`}>
                {s.complete ? `complete, ${s.bonus} paid` : `${s.got.length} of 3, ${s.bonus} research`}
              </span>
            </div>
            <p className="mt-1 font-serif italic text-[15px] leading-snug text-star-2">{s.blurb}</p>
            <div className="mt-3 space-y-2.5">
              {s.members.map((m) => {
                const k = wonderKind(m);
                const have = s.got.includes(m);
                return (
                  <div key={m} className="flex gap-2.5">
                    <span className={`text-[14px] leading-6 ${have ? 'text-sodium' : 'text-star-3'}`}>{have ? '★' : '☆'}</span>
                    <div className="min-w-0">
                      <div className={`text-[15px] ${have ? 'text-star' : 'text-star-2'}`}>{have ? k?.label : 'Unknown signal'}</div>
                      {!have && (
                        <div className="text-[14px] text-star-3 leading-snug">
                          <span className="font-serif italic">&ldquo;{k?.signature}&rdquo;</span>
                          {HABITAT_HINT[habitatOf(m)] && <span>. {HABITAT_HINT[habitatOf(m)]}.</span>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <section className="mt-6">
        <h4 className="font-serif text-[24px] leading-tight text-star">
          Leads<span className="ml-3 text-[15px] text-star-2 tabular-nums">{leads.length} of {RUMOUR_MAX}</span>
        </h4>
        {leads.length === 0 ? (
          <p className="mt-2 font-serif text-[15px] leading-relaxed text-star-2">
            No leads right now. The Curator passes one on when you find a Wonder, seal an awake tear or finish the
            Daily Survey.
          </p>
        ) : (
          <div className="mt-2">
            {leads.map((l) => (
              <div key={l.id} className="py-3 border-t border-star/[0.07] first:border-t-0 flex items-baseline gap-4">
                <div className="min-w-0 flex-1">
                  <div className="font-serif italic text-[15px] text-curator">&ldquo;{l.signature}&rdquo;</div>
                  <div className="text-[14px] text-star-2">
                    {l.habitat}{l.setLabel ? `, for ${l.setLabel}` : ''}
                  </div>
                </div>
                <div className="text-[15px] tabular-nums text-star shrink-0">
                  {l.bearing
                    ? (l.bearing.inside ? <>You are here. Sweep<Key>E</Key></> : `${l.bearing.compass}, ${l.bearing.sectors} sectors`)
                    : 'Galactic scale only'}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const CodexPanel = ({ isOpen, onClose, universe, getLeads }) => {
  const [tab, setTab] = useState('catalog');
  const [selectedId, setSelectedId] = useState(null);
  const [principleId, setPrincipleId] = useState(CODEX_PRINCIPLES[0].id);

  const discoveries = useMemo(
    () => [...(universe?.discoveries || [])].reverse(), // newest first
    [universe?.discoveries]
  );
  // Wonders are their own collection (x / 12), so they don't count toward
  // the ordinary class total and can't push it past its denominator.
  const classesCataloged = useMemo(
    () => new Set(discoveries.filter((d) => !isWonder(d) && !isEcho(d)).map((d) => d.objectClass)).size,
    [discoveries]
  );
  // Wonder kinds collected: the server's never-evicting class list plus any
  // discovery not yet acknowledged.
  const wondersFound = useMemo(() => {
    const out = new Set((universe?.research?.classesDiscovered || []).filter(isWonderClass));
    for (const d of discoveries) if (isWonder(d)) out.add(d.objectClass);
    return out;
  }, [discoveries, universe?.research?.classesDiscovered]);
  const wonderKindsFound = wondersFound.size;

  if (!isOpen) return null;

  const selected = discoveries.find((d) => d.id === selectedId) || discoveries[0];
  const principle = getPrinciple(principleId) || CODEX_PRINCIPLES[0];

  const labelFor = (d) =>
    (isEcho(d) ? echoKind(d.objectClass)?.label : null)
      ?? getClassInfo(d.objectClass)?.label ?? getScaleClassInfo(d.objectClass)?.label
      ?? ANOMALY_TYPE_MAP[d.objectClass]?.label ?? wonderKind(d.objectClass)?.label ?? d.objectClass;
  const entryFor = (d) => {
    if (isEcho(d)) {
      const echo = (universe?.echoes || []).find((e) => e?.id === d.id);
      return echo ? echoLore(echo) : echoKind(d.objectClass)?.signature;
    }
    return wonderKind(d.objectClass)?.codex ?? getCodexEntry(d.objectClass);
  };

  const containment = selected && !isEcho(selected) && getCodexContainment(selected.objectClass);
  const research = (universe?.research?.points ?? 0).toLocaleString('en-US');
  const lede = tab === 'principles'
    ? `${CODEX_PRINCIPLES.length} principles behind this universe's physics. ${research} research.`
    : `${classesCataloged} of ${KNOWN_CLASS_COUNT} classes catalogued, ${wonderKindsFound} of ${WONDER_COUNT} Wonders found. ${research} research.`;

  return (
    <Sheet isOpen onClose={onClose} title="Codex" closeKey="C" lede={lede}>
      <div className="h-full flex flex-col">
        <div className="flex gap-6 border-b border-star/10 shrink-0">
          <TabButton active={tab === 'catalog'} onClick={() => setTab('catalog')}>Field catalogue</TabButton>
          <TabButton active={tab === 'wonders'} onClick={() => setTab('wonders')}>Wonders</TabButton>
          <TabButton active={tab === 'principles'} onClick={() => setTab('principles')}>Principles</TabButton>
          <TabButton active={tab === 'lore'} onClick={() => setTab('lore')}>Lore</TabButton>
        </div>

        {tab === 'catalog' && (
          <div className="flex-1 min-h-0 flex gap-6 pt-4">
            <div className="w-[38%] min-w-[200px] overflow-y-auto pr-1 -ml-3">
              {discoveries.length === 0 && (
                <p className="pl-3 font-serif text-[15px] leading-relaxed text-star-2">
                  No entries yet. Approach a galaxy, nebula or anomaly and press<Key>V</Key>to scan it.
                </p>
              )}
              {discoveries.length > 0 && wonderKindsFound === 0 && (
                <p className="pl-3 pb-2 font-serif text-[15px] leading-relaxed text-star-2">
                  <span className="text-sodium">No Wonders yet, 0 of {WONDER_COUNT}.</span> Twelve kinds of rare
                  object hide in intergalactic space. Press<Key>E</Key>to sweep for their signals.
                </p>
              )}
              {GROUPS.map((group) => {
                const entries = discoveries.filter(group.match);
                if (entries.length === 0) return null;
                return (
                  <div key={group.id} className="mb-2">
                    <div className="pl-3 pt-2 pb-1 font-serif text-[18px] text-star">
                      {group.label}<span className="ml-2 text-[14px] text-star-2 tabular-nums">{entries.length}</span>
                    </div>
                    {entries.map((d) => (
                      <ListButton
                        key={d.id}
                        active={selected?.id === d.id}
                        onClick={() => setSelectedId(d.id)}
                        title={d.name}
                        sub={labelFor(d)}
                      />
                    ))}
                  </div>
                );
              })}
            </div>

            <div className="flex-1 min-w-0 overflow-y-auto">
              {selected && (
                <>
                  <h3 className="font-serif text-[30px] leading-tight text-star">{selected.name}</h3>
                  <div className="text-[15px] text-star-2 mt-1">
                    {labelFor(selected)}
                    {selected.rarity && <span className={`ml-2 ${RARITY_COLOR[selected.rarity] || RARITY_COLOR.common}`}>{selected.rarity}</span>}
                  </div>

                  <div className="flex gap-8 mt-4 mb-5">
                    <Reading label="Coordinates" value={`${Math.round(selected.location?.x ?? 0)}, ${Math.round(selected.location?.y ?? 0)}`} />
                    <Reading label="Research" value={`${selected.researchValue ?? selected.research ?? 0}`} />
                    <Reading
                      label="Catalogued"
                      value={selected.discoveredAt ? new Date(selected.discoveredAt).toLocaleDateString() : 'unknown'}
                    />
                  </div>

                  <p className="font-serif text-[16px] leading-relaxed text-star max-w-[520px]">{entryFor(selected)}</p>

                  {containment && (
                    <div className="mt-5 max-w-[520px] border-l-2 border-hbeta/60 pl-4">
                      <div className="text-[14px] text-hbeta mb-1">Containment, the physics you use</div>
                      <p className="font-serif text-[16px] leading-relaxed text-star-2">{containment}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'wonders' && (
          <div className="flex-1 min-h-0 overflow-y-auto pt-4">
            <WondersTab found={wondersFound} leads={getLeads?.() ?? []} />
          </div>
        )}

        {tab === 'lore' && (
          <div className="flex-1 min-h-0 overflow-y-auto pt-4">
            <LoreTab />
          </div>
        )}

        {tab === 'principles' && (
          <div className="flex-1 min-h-0 flex gap-6 pt-4">
            <div className="w-[38%] min-w-[200px] overflow-y-auto pr-1 -ml-3">
              {CODEX_PRINCIPLES.map((p) => (
                <ListButton
                  key={p.id}
                  active={principle.id === p.id}
                  onClick={() => setPrincipleId(p.id)}
                  title={p.title}
                  sub={p.tag}
                />
              ))}
            </div>

            <div className="flex-1 min-w-0 overflow-y-auto">
              <div className="text-[15px] text-star-2">{principle.tag}</div>
              <h3 className="font-serif text-[30px] leading-tight text-star mb-4">{principle.title}</h3>
              <p className="font-serif text-[16px] leading-relaxed text-star max-w-[520px]">{principle.body}</p>
              <div className="mt-6 max-w-[520px] border-t border-star/10 pt-3">
                <div className="text-[14px] text-star-2 mb-1">In this universe</div>
                <div className="font-serif text-[16px] text-star-2">{principle.appliesTo}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
};
