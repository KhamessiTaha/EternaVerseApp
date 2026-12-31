// src/components/game/ui/TeachThread.jsx
//
// The thread of light: a bright mote with a 14-step fading tail, flying a
// curved path from what happened up to its line in the spectrum (1.1 s).
// Portalled to <body> like CuratorBeam (the HUD column is transformed) and
// never takes the pointer.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const DURATION_MS = 1100;
const TAIL = 14;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

export function TeachThread({ thread, onDone }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !thread) return undefined;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(window.innerWidth * dpr);
    c.height = Math.round(window.innerHeight * dpr);
    const ctx = c.getContext('2d');
    const { from, to, color } = thread;
    const cx = (from.x + to.x) / 2 + (to.x - from.x) * -0.15;
    const cy = Math.min(from.y, to.y) - 120;
    const px = (u) => (1 - u) * (1 - u) * from.x + 2 * (1 - u) * u * cx + u * u * to.x;
    const py = (u) => (1 - u) * (1 - u) * from.y + 2 * (1 - u) * u * cy + u * u * to.y;
    const t0 = performance.now();
    let raf = 0;
    const frame = (now) => {
      const k = Math.min(1, (now - t0) / DURATION_MS);
      const e = ease(k);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      for (let j = 0; j < TAIL; j++) {
        const u = Math.max(0, e - j * 0.018);
        const x = px(u), y = py(u), r = 16 - j * 0.9, a = (1 - j / TAIL) * 0.8;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(color, a));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      if (k < 1) raf = requestAnimationFrame(frame);
      else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        onDone?.(thread.id);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [thread]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!thread) return null;
  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 19 }}
    />,
    document.body,
  );
}
