import { useEffect, useRef, useState } from 'react';
import { CHUNK_SIZE } from '../constants';
import { getSettings, onSettingsChange, MINIMAP_SIZES } from '../settings.js';
import { PALETTE } from './theme';
import { mapMark, AWAKE_RING } from '../world/anomalyLook.js';
import { Key } from './primitives';

// The radar in the Spectral lines palette: starlight on near-black, tears in
// halpha, life in oiii, the ship itself in plain starlight.
const SCOPE = 'rgba(5,6,11,0.82)';
const HAIR = '#333230';

// Kardashev type -> beacon colour, by meaning: a young people in starlight,
// a living world oiii, a star-harvester sodium, a galactic power hbeta.
const CIV_COLORS = {
  Type0: PALETTE.star2,
  Type1: PALETTE.oiii,
  Type2: PALETTE.sodium,
  Type3: PALETTE.hbeta,
};

export const MinimapPanel = ({ minimapData, onMapToggle }) => {
  const canvasRef = useRef(null);
  // Radar size is a device setting, not scene state - read directly rather
  // than trust minimapData.size, so it responds live to the settings panel.
  const [size, setSize] = useState(MINIMAP_SIZES[getSettings().minimapSize] || MINIMAP_SIZES.medium);

  useEffect(() => onSettingsChange((s) => setSize(MINIMAP_SIZES[s.minimapSize] || MINIMAP_SIZES.medium)), []);

  useEffect(() => {
    if (!minimapData || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { player, currentChunk, loadedChunks, anomalies, civs, events } = minimapData;
    const radius = size / 2;

    ctx.clearRect(0, 0, size, size);

    // Clip to circle so everything below reads as a scope, not a square
    ctx.save();
    ctx.beginPath();
    ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = SCOPE;
    ctx.fillRect(0, 0, size, size);

    const scale = size / (CHUNK_SIZE * 3);
    const centerX = radius;
    const centerY = radius;

    if (loadedChunks) {
      Object.values(loadedChunks).forEach((chunk) => {
        const chunkOffsetX = (chunk.chunkX - currentChunk.chunkX) * CHUNK_SIZE;
        const chunkOffsetY = (chunk.chunkY - currentChunk.chunkY) * CHUNK_SIZE;
        const x = centerX + chunkOffsetX * scale;
        const y = centerY + chunkOffsetY * scale;
        const w = CHUNK_SIZE * scale;

        ctx.strokeStyle = HAIR;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, w);

        if (chunk.stars) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = PALETTE.star;
          chunk.stars.forEach((star) => {
            const starX = x + (star.x % CHUNK_SIZE) * scale;
            const starY = y + (star.y % CHUNK_SIZE) * scale;
            ctx.fillRect(starX, starY, 1, 1);
          });
          ctx.globalAlpha = 1;
        }
      });
    }

    if (anomalies) {
      anomalies.forEach((anomaly) => {
        const ax = centerX + (anomaly.x - player.x) * scale;
        const ay = centerY + (anomaly.y - player.y) * scale;
        if (ax < 0 || ax > size || ay < 0 || ay > size) return;
        // Awake: filled and pulsing. Dormant: hollow. Size from severity.
        const mark = mapMark(anomaly);
        const r = mark.r * 0.7;

        ctx.beginPath();
        ctx.arc(ax, ay, r, 0, Math.PI * 2);
        if (mark.filled) {
          ctx.fillStyle = PALETTE.halpha;
          ctx.fill();
        } else {
          ctx.strokeStyle = PALETTE.star3;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        if (mark.pulse) {
          const beat = 0.5 + 0.5 * Math.sin(performance.now() / (AWAKE_RING.periodMs / (2 * Math.PI)));
          ctx.strokeStyle = PALETTE.halpha;
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.25 + 0.4 * beat;
          ctx.beginPath();
          ctx.arc(ax, ay, r + 2 + beat * 1.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      });
    }

    // Civilization beacons - diamonds, colored by Kardashev type
    if (civs) {
      civs.forEach((civ) => {
        const cx = centerX + (civ.x - player.x) * scale;
        const cy = centerY + (civ.y - player.y) * scale;
        if (cx < 0 || cx > size || cy < 0 || cy > size) return;

        ctx.fillStyle = CIV_COLORS[civ.type] || CIV_COLORS.Type0;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 3.5);
        ctx.lineTo(cx + 3, cy);
        ctx.lineTo(cx, cy + 3.5);
        ctx.lineTo(cx - 3, cy);
        ctx.closePath();
        ctx.fill();
      });
    }

    // Live cosmic events: pulsing 4-point star, kind-colored. Drawn at the
    // radar edge (clamped) when out of range so it acts as a direction hint.
    if (events) {
      const EVENT_COLORS = { supernova: PALETTE.sodium, comet: PALETTE.hbeta, derelict: PALETTE.star2, lifeComet: PALETTE.oiii };
      const pulse = 1 + Math.sin(Date.now() / 180) * 0.35;
      events.forEach((ev) => {
        let ex = (ev.x - player.x) * scale;
        let ey = (ev.y - player.y) * scale;
        const d = Math.sqrt(ex * ex + ey * ey);
        const maxR = radius - 8;
        if (d > maxR) { ex = (ex / d) * maxR; ey = (ey / d) * maxR; }
        const px = centerX + ex, py = centerY + ey;
        const r = 4 * pulse;

        ctx.fillStyle = EVENT_COLORS[ev.kind] || PALETTE.sodium;
        ctx.beginPath();
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r * 0.35, py - r * 0.35);
        ctx.lineTo(px + r, py);
        ctx.lineTo(px + r * 0.35, py + r * 0.35);
        ctx.lineTo(px, py + r);
        ctx.lineTo(px - r * 0.35, py + r * 0.35);
        ctx.lineTo(px - r, py);
        ctx.lineTo(px - r * 0.35, py - r * 0.35);
        ctx.closePath();
        ctx.fill();
      });
    }

    // Radial sweep grid lines
    ctx.strokeStyle = HAIR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(centerX, radius * 0.15);
    ctx.lineTo(centerX, radius * 1.85);
    ctx.moveTo(radius * 0.15, centerY);
    ctx.lineTo(radius * 1.85, centerY);
    ctx.stroke();

    if (player) {
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(player.rotation || 0);
      ctx.fillStyle = PALETTE.star;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(-3.5, 3.5);
      ctx.lineTo(3.5, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    ctx.strokeStyle = HAIR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
    ctx.stroke();
  }, [minimapData, size]);

  if (!minimapData) return null;

  const activeAwake = (minimapData.anomalies || []).filter((a) => a.awake).length;

  return (
    <div className="pointer-events-auto flex flex-col items-center">
      <div className="relative">
        <canvas ref={canvasRef} width={size} height={size} className="rounded-full" />
      </div>
      <div className="mt-2 flex items-center gap-3 font-cond text-[14px]">
        {activeAwake > 0 && (
          <span className="text-halpha tabular-nums" title="Awake tears draining the fabric, filled red on the radar">
            {activeAwake} awake
          </span>
        )}
        <button
          onClick={onMapToggle}
          className="flex items-center text-star-2 hover:text-star transition-colors"
        >
          Full map<Key>M</Key>
        </button>
      </div>
    </div>
  );
};
