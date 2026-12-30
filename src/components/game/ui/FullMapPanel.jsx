import { useEffect, useRef } from 'react';
import { CHUNK_SIZE } from '../constants';
import { BANDS, wonderKind } from '../world/wonders';
import { SECTORS_PER_STEP, stepsFor, yearsPerStep } from '../world/travelConfig';

const VOID = '#070912';
const LINE = '#1e2540';
const LINE_BRIGHT = '#2c3560';
const ACCENT = '#dfa73f';
const WARN = '#e0824a';
const GOOD = '#4fd1a5';
const INK = '#e9e7f2';

// Kardashev type -> beacon color (mirrors CivilizationSystem.CIV_TYPE_COLORS)
const CIV_COLORS = {
  Type0: '#9497ad',
  Type1: '#4fd1a5',
  Type2: '#dfa73f',
  Type3: '#8b7bd8',
};

export const FullMapPanel = ({ isOpen, onClose, fullMapData, difficulty }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !fullMapData || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { player, loadedChunks, anomalies, resolvedAnomalies, civs, events, hunt } = fullMapData;

    const width = canvas.width;
    const height = canvas.height;

    ctx.fillStyle = VOID;
    ctx.fillRect(0, 0, width, height);

    // The Hunt widened the map (9 chunks each way, was 5) so a sweep's wedge
    // and the charted coastline around you have room to mean something.
    const viewRadius = hunt?.viewRadius ?? 5;
    const scale = Math.min(width, height) / (CHUNK_SIZE * (viewRadius * 2 + 1));
    const centerX = width / 2;
    const centerY = height / 2;
    // Chunk (cx, cy)'s top-left corner on the canvas. Chunks are drawn
    // relative to the player's exact position so they line up with markers.
    const chunkPx = (cx, cy) => [
      centerX + (cx * CHUNK_SIZE - player.x) * scale,
      centerY + (cy * CHUNK_SIZE - player.y) * scale,
    ];

    // Charted space: where you've actually been. Faint, but it accumulates
    // into a shape - and the dark around it is the point.
    if (hunt?.charted?.length) {
      const w = CHUNK_SIZE * scale;
      ctx.fillStyle = '#16203a';
      for (const [cx, cy] of hunt.charted) {
        const [x, y] = chunkPx(cx, cy);
        ctx.fillRect(x, y, w + 0.5, w + 0.5);
      }
    }

    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    for (let x = -viewRadius; x <= viewRadius; x++) {
      for (let y = -viewRadius; y <= viewRadius; y++) {
        const drawX = centerX + x * CHUNK_SIZE * scale;
        const drawY = centerY + y * CHUNK_SIZE * scale;
        const size = CHUNK_SIZE * scale;
        ctx.strokeRect(drawX, drawY, size, size);
      }
    }

    if (loadedChunks) {
      Object.values(loadedChunks).forEach((chunk) => {
        const [x, y] = chunkPx(chunk.chunkX, chunk.chunkY);
        const w = CHUNK_SIZE * scale;

        ctx.fillStyle = LINE;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(x, y, w, w);
        ctx.globalAlpha = 1;

        ctx.strokeStyle = LINE_BRIGHT;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, w);
      });
    }

    if (resolvedAnomalies) {
      resolvedAnomalies.forEach((anomaly) => {
        const ax = centerX + (anomaly.x - player.x) * scale;
        const ay = centerY + (anomaly.y - player.y) * scale;

        ctx.strokeStyle = GOOD;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.arc(ax, ay, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      });
    }

    if (anomalies) {
      anomalies.forEach((anomaly) => {
        const ax = centerX + (anomaly.x - player.x) * scale;
        const ay = centerY + (anomaly.y - player.y) * scale;
        const color = anomaly.isBackend ? WARN : '#565a72';

        ctx.fillStyle = color;
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(ax, ay, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(ax, ay, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ax, ay, 5, 0, Math.PI * 2);
        ctx.stroke();
      });
    }

    // Civilization beacons - diamonds, colored by Kardashev type
    if (civs) {
      civs.forEach((civ) => {
        const cx = centerX + (civ.x - player.x) * scale;
        const cy = centerY + (civ.y - player.y) * scale;
        const color = CIV_COLORS[civ.type] || CIV_COLORS.Type0;

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6);
        ctx.lineTo(cx + 5, cy);
        ctx.lineTo(cx, cy + 6);
        ctx.lineTo(cx - 5, cy);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      });
    }

    // Live cosmic events: labeled pulsing markers
    if (events) {
      const EVENT_STYLE = {
        supernova: { color: '#e0824a', label: 'DYING STAR' },
        comet: { color: '#4ec9e0', label: 'COMET' },
        derelict: { color: '#9497ad', label: 'DERELICT' },
        lifeComet: { color: '#7fffd4', label: 'LIFE COMET' },
      };
      const pulse = 1 + Math.sin(Date.now() / 180) * 0.3;
      events.forEach((ev) => {
        const style = EVENT_STYLE[ev.kind] || EVENT_STYLE.derelict;
        const ex = centerX + (ev.x - player.x) * scale;
        const ey = centerY + (ev.y - player.y) * scale;
        const r = 6 * pulse;

        ctx.fillStyle = style.color;
        ctx.beginPath();
        ctx.moveTo(ex, ey - r);
        ctx.lineTo(ex + r * 0.35, ey - r * 0.35);
        ctx.lineTo(ex + r, ey);
        ctx.lineTo(ex + r * 0.35, ey + r * 0.35);
        ctx.lineTo(ex, ey + r);
        ctx.lineTo(ex - r * 0.35, ey + r * 0.35);
        ctx.lineTo(ex - r, ey);
        ctx.lineTo(ex - r * 0.35, ey - r * 0.35);
        ctx.closePath();
        ctx.fill();

        ctx.font = '9px "IBM Plex Mono", monospace';
        ctx.fillStyle = style.color;
        ctx.textAlign = 'center';
        ctx.fillText(style.label, ex, ey - 12);
      });
    }

    // The last Deep Sweep, as a band of a wedge: the direction cone, between
    // the distance band's inner and outer edge. Never a point - see
    // SignalSystem's header for why.
    if (hunt?.signal) {
      const s = hunt.signal;
      const i = BANDS.findIndex((b) => b.id === s.band);
      const inner = i > 0 ? BANDS[i - 1].max : 0;
      const viewEdge = (viewRadius + 0.5) * CHUNK_SIZE;
      const outer = Math.min(BANDS[i]?.max ?? viewEdge, viewEdge * 1.5);
      const sx = centerX + (s.x - player.x) * scale;
      const sy = centerY + (s.y - player.y) * scale;
      const color = s.trend === 'warmer' ? '#f5cf7a' : s.trend === 'colder' ? '#5b8dd9' : '#4ec9e0';
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.14;
      ctx.beginPath();
      ctx.arc(sx, sy, outer * scale, s.angle - s.cone, s.angle + s.cone);
      ctx.arc(sx, sy, inner * scale, s.angle + s.cone, s.angle - s.cone, true);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Rumours: a dashed circle the Wonder is somewhere inside - never the
    // Wonder itself. Leads usually sit past the map's edge, so those get a
    // marker on the rim pointing the way, with the distance to the circle.
    if (hunt?.leads?.length) {
      ctx.font = '9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      const pad = 34;
      hunt.leads.forEach((l) => {
        // Legacy echoes (EchoSystem) ride the same layer in their own colour.
        const color = l.color ?? ACCENT;
        const label = l.label ?? 'LEAD';
        const lx = centerX + (l.x - player.x) * scale;
        const ly = centerY + (l.y - player.y) * scale;
        const r = l.r * scale;
        const onMap = lx + r > 0 && ly + r > 0 && lx - r < width && ly - r < height;
        if (onMap) {
          ctx.fillStyle = color;
          ctx.globalAlpha = l.arrived ? 0.05 : 0.08;
          ctx.beginPath();
          ctx.arc(lx, ly, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.75;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.25;
          ctx.setLineDash([7, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
          ctx.fillStyle = color;
          ctx.font = '600 16px "IBM Plex Mono", monospace';
          ctx.fillText('?', lx, ly + 5);
          ctx.font = '9px "IBM Plex Mono", monospace';
          ctx.fillText(label, lx, ly - 12);
          return;
        }
        // Off-map: clamp the bearing onto the canvas rim.
        const dx = lx - centerX;
        const dy = ly - centerY;
        const k = Math.min((width / 2 - pad) / Math.abs(dx || 1e-6), (height / 2 - pad) / Math.abs(dy || 1e-6));
        const ex = centerX + dx * k;
        const ey = centerY + dy * k;
        const a = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(a);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -7);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-6, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        const sectors = Math.max(0, Math.round((Math.hypot(l.x - player.x, l.y - player.y) - l.r) / CHUNK_SIZE));
        ctx.fillStyle = color;
        // Distance is time now (travel is the clock): say what the trip costs.
        ctx.fillText(`${label} · ${sectors} · ${stepsFor(sectors * CHUNK_SIZE)} steps`, ex - Math.cos(a) * 22, ey - Math.sin(a) * 22 + 3);
      });
    }

    // Wonders you've found: gold, labeled, permanent. The trophy wall.
    if (hunt?.wonders?.length) {
      ctx.font = '9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      hunt.wonders.forEach((w) => {
        const wx = centerX + (w.x - player.x) * scale;
        const wy = centerY + (w.y - player.y) * scale;
        if (wx < -40 || wy < -40 || wx > width + 40 || wy > height + 40) return;
        ctx.strokeStyle = ACCENT;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(wx, wy, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = ACCENT;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? 7 : 3;
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          ctx[k === 0 ? 'moveTo' : 'lineTo'](wx + Math.cos(a) * r, wy + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillText((wonderKind(w.kind)?.label ?? 'WONDER').toUpperCase(), wx, wy - 15);
      });
    }

    if (player) {
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(player.rotation || 0);
      ctx.fillStyle = GOOD;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(-7, 7);
      ctx.lineTo(0, 3);
      ctx.lineTo(7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = LINE_BRIGHT;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(centerX, centerY, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [isOpen, fullMapData]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-void/85 backdrop-blur-sm">
      <div className="relative w-[90vw] h-[85vh] max-w-6xl bg-void border border-line overflow-hidden">
        <div className="absolute top-0 left-0 right-0 bg-gradient-to-b from-void to-transparent p-4 z-10 pointer-events-none">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-sans text-ink font-medium text-lg tracking-wide">Full Map</h2>
              <p className="text-ink-faint text-[10px] font-mono tracking-wider uppercase">Galactic Navigation</p>
              {fullMapData?.hunt && (
                <p className="mt-1 text-[10px] font-mono tracking-wider uppercase tabular-nums">
                  <span className="text-ink-dim">Charted {fullMapData.hunt.chartedCount.toLocaleString()} sectors</span>
                  <span className="text-ink-faint"> · </span>
                  <span className="text-accent">Wonders {fullMapData.hunt.wonderKinds}/{fullMapData.hunt.wonderTotal}</span>
                </p>
              )}
            </div>
            <button
              onClick={onClose}
              className="pointer-events-auto font-mono text-[11px] tracking-wider text-ink-dim hover:text-ink border border-line-bright hover:border-accent px-3 py-1.5 transition-colors"
            >
              CLOSE [M]
            </button>
          </div>
        </div>

        <canvas ref={canvasRef} width={1200} height={800} className="w-full h-full" />

        <div className="absolute bottom-4 left-4 bg-void-raised/80 backdrop-blur-sm border border-line p-3 font-mono">
          <div className="text-accent text-[9px] tracking-wider uppercase mb-2">Legend</div>
          <div className="space-y-1.5 text-[10px] text-ink-dim">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-warn" />
              Critical anomaly
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-ink-faint" />
              Minor anomaly
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full border border-good" />
              Resolved
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rotate-45 bg-accent" />
              Civilization
            </div>
            <div className="flex items-center gap-2">
              <span className="text-accent text-[10px] leading-none">★</span>
              Wonder found
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full border border-dashed border-accent" />
              Lead — a Wonder is inside
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 border border-dashed border-[#4ec9e0]" />
              Last Deep Sweep [E]
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-line">
              <span className="w-2 h-2 bg-[#16203a]" />
              Charted
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 border border-line-bright" />
              Loaded chunk
            </div>
            <div className="pt-1 border-t border-line text-ink-faint">
              {SECTORS_PER_STEP} sectors = 1 step = {Math.round(yearsPerStep(difficulty) / 1e6)} Myr
            </div>
          </div>
        </div>

        {fullMapData?.player && (
          <div className="absolute bottom-4 right-4 bg-void-raised/80 backdrop-blur-sm border border-line p-3 font-mono">
            <div className="text-accent text-[9px] tracking-wider uppercase mb-2">Position</div>
            <div className="text-[12px] tabular-nums text-ink">
              {Math.floor(fullMapData.player.x)}, {Math.floor(fullMapData.player.y)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
