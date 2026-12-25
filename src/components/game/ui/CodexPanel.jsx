// src/components/game/ui/CodexPanel.jsx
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

const RARITY_COLOR = {
  common: 'text-ink-dim border-line',
  uncommon: 'text-good border-good/40',
  rare: 'text-accent border-accent/40',
  exceptional: 'text-warn border-warn/40',
  legendary: 'text-accent border-accent bg-accent/10',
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
    onClick={onClick}
    className={`font-mono text-[11px] tracking-wider uppercase px-3 py-1.5 border-b-2 transition-colors ${
      active ? 'border-accent text-ink' : 'border-transparent text-ink-faint hover:text-ink-dim'
    }`}
  >
    {children}
  </button>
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
    <div className="flex-1 overflow-y-auto p-6 font-mono">
      <div className="flex items-baseline justify-between max-w-4xl mb-5">
        <p className="text-ink-dim text-[12px] leading-relaxed max-w-xl">
          Twelve kinds of Wonder, in four sets. Each set lives mostly in one part of the cosmic web —
          finish one and the server pays a bonus. Find all twelve for <span className="text-accent">{GRAND_SET.label}</span>.
        </p>
        <div className="text-right shrink-0 ml-6">
          <div className="text-[9px] text-ink-faint uppercase tracking-wider">{GRAND_SET.label}</div>
          <div className="text-accent text-sm tabular-nums">{total} / {WONDER_COUNT} · +{GRAND_SET.bonus} RP</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 max-w-4xl">
        {progress.map((s) => (
          <div key={s.id} className={`border p-4 ${s.complete ? 'border-accent bg-accent/5' : 'border-line bg-void-raised/40'}`}>
            <div className="flex items-baseline justify-between">
              <div className="font-sans text-ink text-[15px]">{s.label}</div>
              <div className={`text-[10px] tabular-nums tracking-wider ${s.complete ? 'text-accent' : 'text-ink-faint'}`}>
                {s.complete ? `✓ +${s.bonus} RP paid` : `${s.got.length}/3 · +${s.bonus} RP`}
              </div>
            </div>
            <p className="mt-1 text-[11px] text-ink-faint font-sans leading-snug">{s.blurb}</p>
            <div className="mt-3 space-y-2">
              {s.members.map((m) => {
                const k = wonderKind(m);
                const have = s.got.includes(m);
                return (
                  <div key={m} className="flex gap-2.5">
                    <span className={`text-[12px] leading-5 ${have ? 'text-accent' : 'text-ink-faint'}`}>{have ? '★' : '☆'}</span>
                    <div className="min-w-0">
                      <div className={`text-[12px] ${have ? 'text-ink' : 'text-ink-dim'}`}>{have ? k?.label : 'Unknown signal'}</div>
                      {!have && (
                        <div className="text-[10px] text-ink-faint leading-snug">
                          <span className="italic">&ldquo;{k?.signature}&rdquo;</span>
                          <span className="not-italic"> · {HABITAT_HINT[habitatOf(m)] ?? ''}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 max-w-4xl">
        <div className="text-[9px] uppercase tracking-[0.2em] text-accent mb-2">Leads · {leads.length} / {RUMOUR_MAX}</div>
        {leads.length === 0 ? (
          <p className="text-[11px] text-ink-faint leading-relaxed">
            No leads right now. The Curator passes one on when you find a Wonder, seal a critical tear or finish the Daily Survey.
          </p>
        ) : (
          <div className="space-y-2">
            {leads.map((l) => (
              <div key={l.id} className="border border-line bg-void-raised/40 px-3 py-2 flex items-baseline gap-4">
                <span className="text-accent text-[12px]">?</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-ink-dim italic">&ldquo;{l.signature}&rdquo;</div>
                  <div className="text-[10px] text-ink-faint">
                    {l.habitat}{l.setLabel ? ` · for ${l.setLabel}` : ''}
                  </div>
                </div>
                <div className="text-[11px] tabular-nums text-ink shrink-0">
                  {l.bearing ? (l.bearing.inside ? 'You are here — sweep' : `${l.bearing.compass} · ${l.bearing.sectors} sectors`) : 'Galactic scale only'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-void/85 backdrop-blur-sm">
      <div className="relative w-[90vw] h-[85vh] max-w-6xl bg-void border border-line overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-6">
            <div>
              <h2 className="font-sans text-ink font-medium text-lg tracking-wide">Codex</h2>
              <p className="text-ink-faint text-[10px] font-mono tracking-wider uppercase">
                {tab === 'catalog' ? 'Deep Field Catalog' : tab === 'wonders' ? 'Wonder Sets & Leads' : 'Principles of the Universe'}
              </p>
            </div>
            <div className="flex items-center gap-1 self-end">
              <TabButton active={tab === 'catalog'} onClick={() => setTab('catalog')}>Field Catalog</TabButton>
              <TabButton active={tab === 'wonders'} onClick={() => setTab('wonders')}>Wonders</TabButton>
              <TabButton active={tab === 'principles'} onClick={() => setTab('principles')}>Principles</TabButton>
            </div>
          </div>
          <div className="flex items-center gap-6 font-mono">
            <div className="text-right">
              <div className="text-[9px] text-ink-faint uppercase tracking-wider">Research</div>
              <div className="text-accent text-sm tabular-nums">{universe?.research?.points ?? 0} RP</div>
            </div>
            {tab !== 'principles' ? (
              <>
                <div className="text-right">
                  <div className="text-[9px] text-ink-faint uppercase tracking-wider">Classes</div>
                  <div className="text-ink text-sm tabular-nums">{classesCataloged} / {KNOWN_CLASS_COUNT}</div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] text-ink-faint uppercase tracking-wider">Wonders</div>
                  <div className="text-accent text-sm tabular-nums">{wonderKindsFound} / {WONDER_COUNT}</div>
                </div>
              </>
            ) : (
              <div className="text-right">
                <div className="text-[9px] text-ink-faint uppercase tracking-wider">Principles</div>
                <div className="text-ink text-sm tabular-nums">{CODEX_PRINCIPLES.length}</div>
              </div>
            )}
            <button
              onClick={onClose}
              className="font-mono text-[11px] tracking-wider text-ink-dim hover:text-ink border border-line-bright hover:border-accent px-3 py-1.5 transition-colors"
            >
              CLOSE [C]
            </button>
          </div>
        </div>

        {tab === 'catalog' && (
          <div className="flex-1 flex min-h-0">
            <div className="w-[340px] border-r border-line overflow-y-auto">
              {discoveries.length === 0 && (
                <p className="text-ink-faint font-mono text-xs p-5">
                  No entries yet. Approach a galaxy, nebula or anomaly and press V to scan it.
                </p>
              )}
              {discoveries.length > 0 && wonderKindsFound === 0 && (
                <p className="text-ink-faint font-mono text-[11px] px-4 pt-4 leading-relaxed">
                  <span className="text-accent">Wonders · 0 / {WONDER_COUNT}</span><br />
                  Twelve kinds of rare object hide in intergalactic space. Press E to Deep Sweep
                  for their signals.
                </p>
              )}
              {GROUPS.map((group) => {
                const entries = discoveries.filter(group.match);
                if (entries.length === 0) return null;
                return (
                  <div key={group.id}>
                    <div className="px-4 pt-4 pb-1.5 text-[9px] font-mono uppercase tracking-[0.2em] text-accent">
                      {group.label} · {entries.length}
                    </div>
                    {entries.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => setSelectedId(d.id)}
                        className={`w-full text-left px-4 py-2 font-mono border-l-2 transition-colors ${
                          selected?.id === d.id
                            ? 'border-accent bg-void-raised text-ink'
                            : 'border-transparent text-ink-dim hover:text-ink hover:bg-void-raised/50'
                        }`}
                      >
                        <div className="text-[12px]">{d.name}</div>
                        <div className="text-[10px] text-ink-faint">{labelFor(d)}</div>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-6 font-mono">
              {selected && (
                <>
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-sans text-2xl text-ink font-semibold">{selected.name}</h3>
                    <span className={`text-[9px] uppercase tracking-wider px-2 py-0.5 border ${RARITY_COLOR[selected.rarity] || RARITY_COLOR.common}`}>
                      {selected.rarity}
                    </span>
                  </div>
                  <div className="text-ink-faint text-[11px] uppercase tracking-wider mb-6">
                    {labelFor(selected)}
                  </div>

                  <div className="grid grid-cols-3 gap-px bg-line border border-line mb-6 max-w-md">
                    {[
                      ['Coordinates', `${Math.round(selected.location?.x ?? 0)}, ${Math.round(selected.location?.y ?? 0)}`],
                      ['Research', `+${selected.researchValue ?? selected.research ?? 0} RP`],
                      ['Cataloged', selected.discoveredAt ? new Date(selected.discoveredAt).toLocaleDateString() : '—'],
                    ].map(([label, value]) => (
                      <div key={label} className="bg-void-raised p-3">
                        <div className="text-[9px] text-ink-faint uppercase tracking-wider mb-1">{label}</div>
                        <div className="text-[12px] text-ink tabular-nums">{value}</div>
                      </div>
                    ))}
                  </div>

                  <p className="text-ink-dim text-[13px] leading-relaxed max-w-xl">
                    {entryFor(selected)}
                  </p>

                  {containment && (
                    <div className="mt-5 max-w-xl border-l-2 border-accent/50 pl-4">
                      <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-accent mb-1.5">
                        Containment · the physics you use
                      </div>
                      <p className="text-ink-dim text-[13px] leading-relaxed">{containment}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'wonders' && <WondersTab found={wondersFound} leads={getLeads?.() ?? []} />}

        {tab === 'principles' && (
          <div className="flex-1 flex min-h-0">
            <div className="w-[340px] border-r border-line overflow-y-auto">
              {CODEX_PRINCIPLES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPrincipleId(p.id)}
                  className={`w-full text-left px-4 py-2.5 font-mono border-l-2 transition-colors ${
                    principle.id === p.id
                      ? 'border-accent bg-void-raised text-ink'
                      : 'border-transparent text-ink-dim hover:text-ink hover:bg-void-raised/50'
                  }`}
                >
                  <div className="text-[12px]">{p.title}</div>
                  <div className="text-[10px] text-ink-faint uppercase tracking-wider">{p.tag}</div>
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-6 font-mono">
              <div className="text-ink-faint text-[11px] uppercase tracking-wider mb-1">{principle.tag}</div>
              <h3 className="font-sans text-2xl text-ink font-semibold mb-5">{principle.title}</h3>
              <p className="text-ink-dim text-[13px] leading-relaxed max-w-xl">{principle.body}</p>
              <div className="mt-6 max-w-xl border-t border-line pt-3">
                <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-ink-faint mb-1">In this universe</div>
                <div className="text-[12px] text-ink-dim">{principle.appliesTo}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
