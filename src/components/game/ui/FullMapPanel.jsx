// src/components/game/ui/FullMapPanel.jsx
//
// The full map ([M]): every sector around you, drawn on a canvas that fills
// the screen. Spectral lines colours, one meaning each: tears are halpha, life
// (peoples, the life comet) oiii, leads and rumours the Curator's violet,
// Wonders sodium; everything else is starlight. The canvas is sized to its own
// CSS box on every draw, so its 13px labels are 13 real pixels, not a 1200x800
// bitmap stretched to fit.
import { useEffect, useRef } from 'react';
import { CHUNK_SIZE } from '../constants';
import { BANDS, wonderKind } from '../world/wonders';
import { SECTORS_PER_STEP, stepsFor, yearsPerStep } from '../world/travelConfig';
import { PALETTE, FONTS } from './theme';
import { mapMark, AWAKE_RING } from '../world/anomalyLook.js';
import { Key } from './primitives';

const SPACE = '#05060B';
const HAIR = 'rgba(238,232,218,0.06)';
const HAIR_BRIGHT = 'rgba(238,232,218,0.14)';
const CHARTED = 'rgba(138,174,255,0.07)';

const LABEL = `13px ${FONTS.cond}`;
const LABEL_STRONG = `500 14px ${FONTS.cond}`;

// Bigger peoples, bigger marks: one colour (life), the size says the type.
const CIV_SIZE = { Type0: 4, Type1: 5, Type2: 6.5, Type3: 8 };

const EVENT_STYLE = {
  supernova: { color: PALETTE.sodium, label: 'Dying star' },
  comet: { color: PALETTE.star2, label: 'Comet' },
  derelict: { color: PALETTE.star3, label: 'Derelict' },
  lifeComet: { color: PALETTE.oiii, label: 'Life comet' },
};

// The sweep's wedge: warmer in sodium, colder in blue, unchanged in starlight.
const TREND_COLOR = { warmer: PALETTE.sodium, colder: PALETTE.hbeta };

const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

export const FullMapPanel = ({ isOpen, onClose, fullMapData, difficulty }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !fullMapData || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || 1200;
    const cssH = canvas.clientHeight || 800;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { player, loadedChunks, anomalies, resolvedAnomalies, civs, events, hunt } = fullMapData;

    const width = cssW;
    const height = cssH;

    ctx.fillStyle = SPACE;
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
      ctx.fillStyle = CHARTED;
      for (const [cx, cy] of hunt.charted) {
        const [x, y] = chunkPx(cx, cy);
        ctx.fillRect(x, y, w + 0.5, w + 0.5);
      }
    }

    ctx.strokeStyle = HAIR;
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
        ctx.strokeStyle = HAIR_BRIGHT;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, w);
      });
    }

    // Sealed tears: a faint starlight ring where something was mended.
    if (resolvedAnomalies) {
      resolvedAnomalies.forEach((anomaly) => {
        const ax = centerX + (anomaly.x - player.x) * scale;
        const ay = centerY + (anomaly.y - player.y) * scale;
        ctx.strokeStyle = PALETTE.star3;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ax, ay, 4, 0, Math.PI * 2);
        ctx.stroke();
      });
    }

    // Open tears: awake ones filled and pulsing, dormant ones a hollow ring;
    // the mark grows with severity (world/anomalyLook.js).
    if (anomalies) {
      const beat = 0.5 + 0.5 * Math.sin(performance.now() / (AWAKE_RING.periodMs / (2 * Math.PI)));
      anomalies.forEach((anomaly) => {
        const ax = centerX + (anomaly.x - player.x) * scale;
        const ay = centerY + (anomaly.y - player.y) * scale;
        const mark = mapMark(anomaly);

        ctx.fillStyle = PALETTE.halpha;
        ctx.globalAlpha = mark.pulse ? 0.15 + 0.2 * beat : 0.12;
        ctx.beginPath();
        ctx.arc(ax, ay, mark.r + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.beginPath();
        ctx.arc(ax, ay, mark.r, 0, Math.PI * 2);
        if (mark.filled) {
          ctx.fill();
        } else {
          ctx.strokeStyle = PALETTE.halpha;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });
    }

    // Peoples - diamonds in life's colour, sized by Kardashev type.
    if (civs) {
      civs.forEach((civ) => {
        const cx = centerX + (civ.x - player.x) * scale;
        const cy = centerY + (civ.y - player.y) * scale;
        const s = CIV_SIZE[civ.type] || CIV_SIZE.Type0;

        ctx.fillStyle = PALETTE.oiii;
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 1.2);
        ctx.lineTo(cx + s, cy);
        ctx.lineTo(cx, cy + s * 1.2);
        ctx.lineTo(cx - s, cy);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = PALETTE.oiii;
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, s + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      });
    }

    // Live cosmic events: a four-point star, labelled. The size breathes
    // with the redraw - it marks something that won't wait.
    if (events) {
      const pulse = 1 + Math.sin(Date.now() / 180) * 0.3;
      ctx.font = LABEL;
      ctx.textAlign = 'center';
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

        ctx.fillText(style.label, ex, ey - 13);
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
      const color = TREND_COLOR[s.trend] || PALETTE.star2;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.12;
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
      ctx.textAlign = 'center';
      const pad = 40;
      hunt.leads.forEach((l) => {
        // Legacy echoes (EchoSystem) ride the same layer in their own colour.
        const color = l.color ?? PALETTE.curator;
        const label = sentence(l.label) ?? 'Lead';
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
          ctx.font = `italic 300 20px ${FONTS.serif}`;
          ctx.fillText('?', lx, ly + 6);
          ctx.font = LABEL;
          ctx.fillText(label, lx, ly - 13);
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
        ctx.font = LABEL;
        // Distance is time now (travel is the clock): say what the trip costs.
        // On a side edge the label sits inboard of the arrow, aligned away from
        // it; on the top or bottom edge it sits just inside, centred and kept
        // within the canvas. Either way it never covers the arrow it explains.
        const text = `${label}, ${sectors} sectors, ${stepsFor(sectors * CHUNK_SIZE)} steps`;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        if (Math.abs(cos) >= Math.abs(sin)) {
          ctx.textAlign = cos > 0 ? 'right' : 'left';
          ctx.fillText(text, ex - Math.sign(cos) * 20, Math.min(height - 12, Math.max(20, ey + 4)));
        } else {
          const half = ctx.measureText(text).width / 2;
          ctx.fillText(text, Math.min(width - half - 12, Math.max(half + 12, ex)), ey - Math.sign(sin) * 22 + 4);
        }
        ctx.textAlign = 'center';
      });
    }

    // Wonders you've found: sodium, labelled, permanent. The trophy wall.
    if (hunt?.wonders?.length) {
      ctx.font = LABEL_STRONG;
      ctx.textAlign = 'center';
      hunt.wonders.forEach((w) => {
        const wx = centerX + (w.x - player.x) * scale;
        const wy = centerY + (w.y - player.y) * scale;
        if (wx < -40 || wy < -40 || wx > width + 40 || wy > height + 40) return;
        ctx.strokeStyle = PALETTE.sodium;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(wx, wy, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = PALETTE.sodium;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? 7 : 3;
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          ctx[k === 0 ? 'moveTo' : 'lineTo'](wx + Math.cos(a) * r, wy + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillText(wonderKind(w.kind)?.label ?? 'Wonder', wx, wy - 16);
      });
    }

    // You: the ship in starlight, ringed.
    if (player) {
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(player.rotation || 0);
      ctx.fillStyle = PALETTE.star;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(-7, 7);
      ctx.lineTo(0, 3);
      ctx.lineTo(7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = HAIR_BRIGHT;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(centerX, centerY, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [isOpen, fullMapData]);

  if (!isOpen) return null;

  const hunt = fullMapData?.hunt;

  return (
    <div className="fixed inset-0 z-40 bg-space text-star">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Header: unboxed, over a soft shade like the HUD. */}
      <div className="hud-text absolute top-0 inset-x-0 flex items-start justify-between px-10 pt-8 pointer-events-none">
        <div className="hud-shade" style={{ left: -80, top: -80, width: 620, height: 300 }} />
        <div className="relative">
          <h2 className="font-serif font-light text-[40px] leading-none">The map</h2>
          {hunt && (
            <p className="mt-2 text-[15px] tabular-nums">
              <span className="text-star-2">{hunt.chartedCount.toLocaleString()} sectors charted</span>
              <span className="text-sodium ml-4">{hunt.wonderKinds} of {hunt.wonderTotal} Wonders</span>
            </p>
          )}
        </div>
        <button type="button" onClick={onClose} className="relative pointer-events-auto text-[14px] text-star-2 hover:text-star">
          Close<Key>M</Key>
        </button>
      </div>

      {/* Legend: the mark, then what it means. */}
      <div className="hud-text absolute bottom-7 left-10 text-[14px] text-star-2">
        <div className="hud-shade" style={{ left: -100, bottom: -80, width: 480, height: 460 }} />
        <div className="relative grid grid-cols-[16px_auto] gap-x-2.5 gap-y-1.5 items-center">
          <span className="w-2.5 h-2.5 rounded-full bg-halpha justify-self-center" /><span>Awake tear</span>
          <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-halpha justify-self-center" /><span>Dormant tear</span>
          <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-star-3 justify-self-center" /><span>Sealed</span>
          <span className="w-2 h-2 rotate-45 bg-oiii justify-self-center" /><span>A people</span>
          <span className="text-sodium text-[13px] leading-none justify-self-center">★</span><span>Wonder found</span>
          <span className="w-2.5 h-2.5 rounded-full border border-dashed border-curator justify-self-center" /><span>Lead: a Wonder is inside</span>
          <span className="w-2.5 h-2.5 border border-dashed border-star-2 justify-self-center" /><span>Last deep sweep <Key>E</Key></span>
          <span className="w-2.5 h-2.5 bg-hbeta/20 justify-self-center" /><span>Charted</span>
        </div>
        <div className="relative mt-2.5 text-star-3">
          {SECTORS_PER_STEP} sectors make 1 step, {Math.round(yearsPerStep(difficulty) / 1e6)} million years
        </div>
      </div>

      {fullMapData?.player && (
        <div className="hud-text absolute bottom-7 right-10 text-right">
          <div className="text-[14px] text-star-2">You are at</div>
          <div className="text-[18px] tabular-nums text-star">
            {Math.floor(fullMapData.player.x)}, {Math.floor(fullMapData.player.y)}
          </div>
        </div>
      )}
    </div>
  );
};
