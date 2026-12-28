// Dev-only contact sheet for the object bakes (route /dev/bake-sheet, only
// registered in dev builds). Bakes a spread of planets, galaxies and stars
// and shows each on a half-black, half-grey tile: the grey half proves the
// alpha is clean (no dark boxes). Sets window.__sheetReady when done, for
// the screenshot script.
import { useEffect, useRef, useState } from "react";
import { createGlBaker } from "../../components/game/graphics/bake/glBaker";
import { planetLook } from "../../components/game/graphics/remix/planetLook";
import { galaxyLook } from "../../components/game/graphics/remix/galaxyLook";
import { starLook } from "../../components/game/graphics/remix/starLook";
import { PLANET_CLASSES } from "../../components/game/world/worldScales";

const POS = { x: 900, y: 300, rotation: 0 };
const GALAXY_CLASSES = { spiral: "Sc", barred: "SBb", elliptical: "E2", irregular: "Irr" };
const PHASES = ["dark_ages", "stellar_peak", "twilight_era", "degenerate_era"];
const STAR_CLASSES = ["O", "B", "A", "G", "K", "M"];
const SIZE = 256;

const f2 = (v) => (Math.round(v * 100) / 100).toString();

function buildEntries() {
  const entries = [];
  let i = 0;
  for (const cls of Object.keys(PLANET_CLASSES)) {
    for (let k = 0; k < 3; k++) {
      const d = { id: `sheet:planet:${i++}`, category: "planet", objectClass: cls, ...POS };
      const l = planetLook(d);
      entries.push({ look: l, caption: `${cls} · ${l.mapId} · hue ${f2((l.hueShift * 180) / Math.PI)}°` });
    }
  }
  // Rings are a 35% roll, so go looking for two ringed giants.
  let found = 0;
  for (let k = 0; found < 2 && k < 200; k++) {
    const l = planetLook({ id: `sheet:ringed:${k}`, category: "planet", objectClass: "gas", ...POS });
    if (l.ring) {
      found++;
      entries.push({ look: l, caption: `gas · ${l.mapId} · ringed` });
    }
  }
  i = 0;
  for (const [morph, cls] of Object.entries(GALAXY_CLASSES)) {
    PHASES.forEach((phase) => {
      const l = galaxyLook({ id: `sheet:galaxy:${i++}`, category: "galaxy", objectClass: cls, ...POS }, phase);
      const mix = l.photo2Id ? `+${l.photo2Id}` : "";
      entries.push({ look: l, caption: `${morph} · ${l.photoId}${mix} · ${phase.replace(/_.*/, "")} · swirl ${f2(l.swirl)}` });
    });
  }
  i = 0;
  for (const cls of STAR_CLASSES) {
    for (let k = 0; k < 2; k++) {
      const l = starLook({ id: `sheet:star:${i++}`, category: "star", objectClass: cls, ...POS });
      entries.push({ look: l, caption: `${cls} · ${Math.round(l.temperature)} K` });
    }
  }
  return entries;
}

export default function BakeSheet() {
  const gridRef = useRef(null);
  const [status, setStatus] = useState("baking…");

  useEffect(() => {
    const baker = createGlBaker();
    if (!baker) {
      setStatus("WebGL2 unavailable");
      window.__sheetReady = true;
      return undefined;
    }
    const entries = buildEntries();
    let cancelled = false;
    const started = performance.now();

    const tick = () => {
      if (cancelled) return;
      const pending = entries.filter((e) => !baker.ready(e.look) && !baker.failed(e.look));
      if (pending.length && performance.now() - started < 30000) {
        requestAnimationFrame(tick);
        return;
      }
      const grid = gridRef.current;
      let failed = 0;
      let ms = 0;
      for (const e of entries) {
        const tile = document.createElement("figure");
        tile.style.cssText = "margin:0;width:192px;font:11px monospace;color:#ccc";
        const box = document.createElement("div");
        box.style.cssText = "width:192px;height:192px;background:linear-gradient(90deg,#000 50%,#808080 50%)";
        const t0 = performance.now();
        const canvas = baker.ready(e.look) ? baker.bake(e.look, SIZE) : null;
        ms += performance.now() - t0;
        if (canvas) {
          canvas.style.cssText = "width:192px;height:192px;display:block";
          box.appendChild(canvas);
        } else {
          failed++;
        }
        const cap = document.createElement("figcaption");
        cap.textContent = canvas ? e.caption : `FAILED ${e.caption}`;
        tile.append(box, cap);
        grid.appendChild(tile);
      }
      setStatus(`${entries.length} bakes at ${SIZE}px, ${failed} failed, avg ${f2(ms / entries.length)} ms`);
      window.__sheetReady = true;
    };
    requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      baker.destroy();
    };
  }, []);

  return (
    <div style={{ padding: 16, background: "#111", minHeight: "100vh" }}>
      <p id="sheet-status" style={{ color: "#eee", font: "13px monospace", margin: "0 0 12px" }}>{status}</p>
      <div ref={gridRef} style={{ display: "grid", gridTemplateColumns: "repeat(9, 192px)", gap: 10 }} />
    </div>
  );
}
