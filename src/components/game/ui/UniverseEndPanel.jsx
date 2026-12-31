// src/components/game/ui/UniverseEndPanel.jsx
//
// The epitaph card: what this universe was, once it stopped being one.
//
// Lifted out of GameplayPage's render (where it was an inline early-return)
// so the ended state can be a SEQUENCE - cinematic, then this - instead of a
// hard cut from gameplay to a stats table. It resolves out of the colour the
// cinematic faded to, so the handoff reads as one continuous moment.
//
// It reads the server-written `chronicle` (utils/chronicle.js), frozen at the
// moment the universe died. Falls back to reading the live document for
// universes that ended before chronicles existed - those are missing the parts
// that get culled as a simulation runs, which is exactly why chronicles exist.
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Button } from '../../ui/primitives';
import { sceneFor } from '../content/universeEnds';
import { echoHex } from '../world/echoes';
import { downloadDeathCard } from './deathCard';
import { countWords } from './hudCopy';
import { getSeedLeaderboard } from '../../../api/universeApi';

const Row = ({ label, value, tone = 'text-star' }) => (
  <div className="flex justify-between items-baseline gap-6 py-[3px] text-[16px]">
    <span className="text-star-2 shrink-0">{label}</span>
    <span className={`${tone} font-medium tabular-nums text-right`}>{value}</span>
  </div>
);

const Group = ({ title, children }) => (
  <section className="mt-6 first:mt-0">
    <h3 className="font-serif text-[22px] leading-tight text-star mb-1.5">{title}</h3>
    {children}
  </section>
);

/** Read the frozen chronicle, or reconstruct what we can from the document. */
function summarise(universe) {
  if (universe?.chronicle) {
    // Heal one field. Chronicles written before the fix counted contained
    // anomalies by filtering universe.anomalies, which is pruned as the sim
    // runs and never held minor anomalies at all - so they froze a 0 for
    // players who had contained dozens. metrics.anomaliesResolved is monotonic
    // and still on the document, so an already-ended universe can be repaired
    // at read time instead of needing a migration.
    const counted = universe.metrics?.anomaliesResolved || 0;
    return {
      ...universe.chronicle,
      anomaliesResolved: Math.max(universe.chronicle.anomaliesResolved || 0, counted),
    };
  }

  const cs = universe?.currentState || {};
  const civs = universe?.civilizations || [];
  const met = civs.filter((c) => c.observed || (c.relationship || 0) !== 0);
  return {
    finalAgeGyr: Number(((cs.age || 0) / 1e9).toFixed(2)),
    galaxies: cs.galaxyCount || 0,
    stars: cs.starCount || 0,
    civilizationsMet: met.length,
    civilizationsLost: met.filter((c) => c.extinct).length,
    civilizationsRescued: civs.filter((c) => (c.rescues || 0) > 0).length,
    ascended: (universe?.legacies || []).map((l) => ({
      civId: l.civId, designation: l.designation,
    })),
    // metrics, not a filter over universe.anomalies: resolved anomalies get
    // pruned as the sim runs, and minor anomalies never enter that array at
    // all. Filtering it reported 0 to players who had contained dozens.
    anomaliesResolved: universe?.metrics?.anomaliesResolved || 0,
    interventions: universe?.metrics?.playerInterventions || 0,
    researchEarned: universe?.research?.totalEarned || 0,
    discoveries: universe?.research?.discoveryCount || 0,
  };
}

// Counts as words; past a trillion too (star counts reach 1e20+).
const big = countWords;

/** "3rd" - the word the player actually reads. */
const ordinal = (n) => {
  if (!Number.isFinite(n) || n < 1) return null;
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

export const UniverseEndPanel = ({ universe, onReturn }) => {
  const [copied, setCopied] = useState(false);
  const [board, setBoard] = useState([]);
  const scene = sceneFor(universe?.endCondition);
  const c = summarise(universe);

  // The board for this seed. Fetched rather than passed in, because the run
  // this universe just contributed is written server-side as it ends.
  const code = c.shareCode;
  useEffect(() => {
    if (!code || c.shareCodeReproducible === false) return;
    let live = true;
    getSeedLeaderboard(code).then((rows) => { if (live) setBoard(rows || []); });
    return () => { live = false; };
  }, [code, c.shareCodeReproducible]);

  const myPlace = board.find((r) => r.isYou)?.place ?? null;

  return (
    <div className="w-full h-full bg-space text-star overflow-y-auto">
      <motion.div
        className="min-h-full max-w-[1180px] mx-auto px-10 py-14 grid gap-x-20 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] items-start"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: 'easeOut' }}
      >
        {/* Left: the epitaph itself, and the way out. */}
        <div>
          <div className="text-[15px] text-halpha mb-3">This universe has ended</div>

          {/* The cinematic's title, so the card names the same death the player
              just watched rather than echoing a kebab-case enum at them. */}
          <h2 className="font-serif font-light text-[64px] leading-[1.02] text-star mb-4">{scene.title}</h2>
          <p className="font-serif text-[19px] leading-relaxed text-star-2 max-w-[520px] mb-3">
            {universe?.endReason || universe?.endCondition?.replace(/-/g, ' ') || 'It ended without a recorded cause.'}
          </p>
          {/* Legacy echoes: an ended universe becomes an elegy - a findable site
              - in the player's next one (backend utils/echoes.js). */}
          <p className="font-serif italic text-[17px] leading-relaxed max-w-[520px]" style={{ color: echoHex('elegy') }}>
            Its last light will reach your next universe. Go and find it.
          </p>

          {/* What ascended comes FIRST and by name. It's the only thing that was
              ever meant to outlast the universe it happened in - burying it under
              galaxy counts was telling the player it mattered least. */}
          {c.ascended?.length > 0 && (
            <div className="mt-8 border-l-2 border-oiii pl-5 max-w-[520px]">
              <div className="text-[15px] text-oiii mb-1">
                {c.ascended.length === 1 ? 'A people outlived it' : 'Peoples outlived it'}
              </div>
              {c.ascended.map((a) => (
                <div key={a.civId} className="font-serif text-[26px] leading-snug text-star">
                  {a.designation || a.civId}
                </div>
              ))}
              <p className="font-serif text-[16px] text-star-2 mt-1.5 leading-relaxed">
                They reached the stars while you were keeping this place. That does not unhappen.
              </p>
            </div>
          )}

          <div className="mt-10 flex flex-wrap gap-3">
            <Button onClick={onReturn}>Return to the dashboard</Button>
            <Button variant="secondary" onClick={() => downloadDeathCard(universe)}>Save the death card</Button>
          </div>
        </div>

        {/* Right: the readings, the board, and the code to hand over. */}
        <div>
          <Group title="The cosmos">
            <Row label="Final age" value={`${c.finalAgeGyr} Gyr`} />
            <Row label="Galaxies" value={big(c.galaxies)} />
            <Row label="Stars" value={big(c.stars)} />
          </Group>

          <Group title="The living">
            <Row label="Peoples met" value={c.civilizationsMet ?? 0} />
            <Row
              label="Lost on your watch"
              value={c.civilizationsLost ?? 0}
              tone={c.civilizationsLost ? 'text-halpha' : 'text-star'}
            />
            <Row
              label="Saved by your hand"
              value={c.civilizationsRescued ?? 0}
              tone={c.civilizationsRescued ? 'text-oiii' : 'text-star'}
            />
          </Group>

          <Group title="Your work">
            <Row label="Anomalies contained" value={c.anomaliesResolved ?? 0} />
            <Row label="Interventions" value={c.interventions ?? 0} />
            <Row label="Discoveries" value={c.discoveries ?? 0} />
            <Row label="Research earned" value={(c.researchEarned ?? 0).toLocaleString()} tone="text-sodium" />
          </Group>

          {/* Same cosmos, different wardens. Only rendered when someone else has
              actually played this seed - a board of one is just your own row,
              and showing it would make the feature feel empty rather than new. */}
          {board.length > 1 && (
            <Group title={`Wardens of ${c.shareCode}`}>
              {myPlace && (
                <div className="text-[15px] text-sodium mb-1">You placed {ordinal(myPlace)} of {board.length}</div>
              )}
              {board.slice(0, 5).map((r) => (
                <div
                  key={r.universeId}
                  className={`flex items-baseline gap-3 py-1.5 border-t border-star/[0.07] first-of-type:border-t-0 text-[15px] ${
                    r.isYou ? 'border-l-2 border-l-sodium pl-2' : ''
                  }`}
                >
                  <span className="w-6 text-star-3 tabular-nums">{r.place}</span>
                  <span className={`flex-1 truncate ${r.isYou ? 'text-sodium' : 'text-star'}`}>{r.username}</span>
                  <span className="text-star-2 tabular-nums shrink-0">
                    {r.ascensions > 0 && <span className="text-oiii mr-3">{r.ascensions} ascended</span>}
                    {r.rescued > 0 && <span className="text-oiii mr-3">{r.rescued} saved</span>}
                    {r.finalAgeGyr} Gyr
                  </span>
                </div>
              ))}
              <p className="font-serif text-[14px] text-star-3 mt-2 leading-relaxed">
                Ranked by peoples raised to Type III, then worlds saved, then how long you held it together.
              </p>
            </Group>
          )}

          {/* The invitation. A universe nobody can replay is a story that ends
              with you; a code turns it into something you can hand over. */}
          {/* A code that cannot rebuild its universe must not LOOK like one that
              can. Presenting both the same way - big accent number, copy button,
              only the small print differing - is why a legacy code reads as
              broken: you hand it over, it builds a different cosmos, and nothing
              warned you loudly enough. Legacy codes get no copy button at all. */}
          {c.shareCode && c.shareCodeReproducible !== false && (
            <Group title="Hand it on">
              <div className="flex items-center gap-4">
                <span className="font-cond font-medium text-[30px] text-sodium tabular-nums">{c.shareCode}</span>
                <Button
                  variant="secondary"
                  className="!px-3 !py-1.5"
                  onClick={() => {
                    navigator.clipboard?.writeText(c.shareCode);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              {/* Says what a code actually reproduces. It rebuilds the COSMOS -
                  the same galaxies in the same places - not this universe at the
                  age you left it. Someone expecting their friend's 24-Gyr ruin
                  and getting a young one thinks the code failed. */}
              <p className="font-serif text-[15px] text-star-2 mt-1.5 leading-relaxed">
                Anyone who starts a universe with this code gets the same cosmos: the same galaxies, in the same
                places, young again as you first found it.
              </p>
            </Group>
          )}

          {c.shareCode && c.shareCodeReproducible === false && (
            <Group title="Its name">
              <div className="font-cond text-[24px] text-star-2 tabular-nums">{c.shareCode}</div>
              <p className="font-serif text-[15px] text-star-3 mt-1.5 leading-relaxed">
                A name, not a key. This universe was made before share codes, so nothing can rebuild it. It was
                only ever yours.
              </p>
            </Group>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default UniverseEndPanel;
