// src/components/menu/screens/WardenScreen.jsx - what stays with you: rank,
// the Self, achievements and hulls, and the universes you have kept.
import { useEffect, useState } from "react";
import { getSelf, getWarden } from "../../game/wardenProgress.js";
import { SUMMIT } from "../../game/self/selfModel.js";
import { REVELATIONS } from "../../game/content/revelations.js";
import { ACHIEVEMENT_CATALOG } from "../../game/content/achievements.js";
import { HULL_CATALOG } from "../../game/content/hullCatalog.js";
import { getAchievements, getLoadout } from "../../../api/userApi";
import { yearsPhrase } from "../../game/ui/hudCopy.js";
import { endTitle } from "../menuModel.js";

const LEANINGS = [
  ["observer", "Observer", "var(--hbeta)"],
  ["gardener", "Gardener", "var(--oiii)"],
  ["wanderer", "Wanderer", "var(--sodium)"],
  ["unmaker", "Unmaker", "var(--halpha)"],
];

function Bar({ label, value, shown, max, color }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className="mm-bar">
      <div className="mm-l"><span>{label}</span><span>{shown}</span></div>
      <div className="mm-t"><div className="mm-f" style={{ width: `${pct}%`, background: color, color }} /></div>
    </div>
  );
}

export default function WardenScreen({ fallen = [], onOpen, onBack }) {
  const self = getSelf();
  const rank = getWarden();
  const [achieved, setAchieved] = useState(null);
  const [hulls, setHulls] = useState(null);

  useEffect(() => {
    let live = true;
    getAchievements().then((a) => { if (live) setAchieved(Array.isArray(a) ? a.length : 0); }).catch(() => {});
    getLoadout().then((l) => { if (live) setHulls((l?.unlockedHulls || []).length); }).catch(() => {});
    return () => { live = false; };
  }, []);

  const aff = self.affinity || {};
  const leanMax = Math.max(60, ...LEANINGS.map(([k]) => aff[k] || 0));
  const realized = (self.realized || []).map((id) => REVELATIONS[id]?.title).filter(Boolean);

  return (
    <div>
      <div className="mm-kicker" style={{ "--c": "var(--curator)" }}>What stays with you</div>
      <h2>The Warden</h2>
      <p className="mm-lede">Worlds end. You go on.</p>
      <div className="mm-cols">
        <div>
          <div className="mm-rank">{rank.title}</div>
          <div className="mm-rank-sub">Your rank, from the peoples you have raised to the stars</div>
          <div className="mm-bars">
            <Bar label="Recollection" value={self.recollection} shown={`${Math.min(self.recollection, SUMMIT)} of ${SUMMIT}`} max={SUMMIT} color="var(--star)" />
            {LEANINGS.map(([k, label, color]) => (
              <Bar key={k} label={label} value={aff[k] || 0} shown={Math.round(aff[k] || 0)} max={leanMax} color={color} />
            ))}
          </div>
          <p className="mm-lede" style={{ fontSize: 18, marginTop: 16 }}>
            {realized.length ? `You have become ${realized.join(", ")}.` : "Who you are becoming is still hidden."}
          </p>
          <div className="mm-rows">
            <div className="mm-row">
              <button type="button" data-nav onClick={() => onOpen("achievements")}>
                <span>Achievements</span><b>{achieved === null ? "…" : `${achieved} of ${ACHIEVEMENT_CATALOG.length}`}</b>
              </button>
            </div>
            <div className="mm-row">
              <button type="button" data-nav onClick={() => onOpen("hangar")}>
                <span>Hulls</span><b>{hulls === null ? "…" : `${hulls} of ${HULL_CATALOG.length}`}</b>
              </button>
            </div>
          </div>
        </div>
        <div style={{ width: 440 }}>
          <div className="mm-kicker" style={{ "--c": "var(--star2)" }}>Universes you have kept</div>
          <div className="mm-memory">
            {fallen.length ? fallen.map((f, i) => (
              <div className="mm-m" key={f.universeId || `${f.name}-${i}`}>
                <div className="mm-n">{f.name || "A universe"}</div>
                <div className="mm-d">Lived {yearsPhrase((f.finalAgeGyr || 0) * 1e9)}. {endTitle(f.endCondition)}.</div>
              </div>
            )) : (
              <div className="mm-m"><div className="mm-d">None yet. When a universe ends, it lives on here.</div></div>
            )}
          </div>
        </div>
      </div>
      <div className="mm-acts" style={{ marginTop: 30 }}>
        <button type="button" className="mm-link" data-nav data-default onClick={onBack}><kbd>Esc</kbd> Back</button>
      </div>
    </div>
  );
}
