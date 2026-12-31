// src/components/game/ui/CuratorBeam.jsx
//
// The full-screen layer the Curator's beam is drawn on. It only draws: the
// Eye's loop (CuratorEye) paints it while a beam is live and clears it once
// when the beam ends. Portalled to <body> because the HUD column it lives in
// is transformed (a fixed element inside a transform would be positioned
// against that column, not the screen). Never takes the pointer.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { createPortal } from 'react-dom';

export const CuratorBeam = forwardRef(function CuratorBeam(_, ref) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const c = canvasRef.current;
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(window.innerWidth * dpr);
      c.height = Math.round(window.innerHeight * dpr);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useImperativeHandle(ref, () => ({
    /** A 2D context in CSS px (cleared), or null. */
    begin() {
      const c = canvasRef.current;
      if (!c) return null;
      const ctx = c.getContext('2d');
      const dpr = c.width / window.innerWidth;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return ctx;
    },
    clear() {
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
    },
  }), []);

  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 19 }}
    />,
    document.body,
  );
});
