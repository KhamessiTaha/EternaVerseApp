// src/pages/dev/IntroSheet.jsx - dev-only view of the launch intro.
//
//   /dev/intro             plays the run on a loop, for eyeballing
//   /dev/intro?t=5.4       draws that one frame and publishes it as a PNG data
//                          URL on <body data-png> (headless --dump-dom capture)
//   /dev/intro?bench=1     times 20 draws at several moments, in ms, on
//                          <body data-bench>
//   add &reduced           to see the reduced-motion version
// Never part of a production build (see App.jsx).
import { useEffect, useRef } from "react";
import { createIntroRenderer } from "../../intro/render";
import { INTRO_LENGTH, frameState } from "../../intro/timeline";

const BENCH_TIMES = [1.0, 3.0, 3.9, 4.6, 5.3, 6.0, 7.6, 9.2, 9.6];

export default function IntroSheet() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const params = new URLSearchParams(window.location.search);
    const reduceMotion = params.has("reduced") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = createIntroRenderer(canvas, { reduceMotion });
    const fit = () => r.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
    fit();
    let raf = 0;
    let alive = true;

    if (params.has("t")) {
      const t = parseFloat(params.get("t"));
      r.fontsReady.then(() => {
        if (!alive) return;
        r.prepareAll();
        r.draw(t, 1, 0);
        document.body.dataset.png = canvas.toDataURL("image/png");
      });
    } else if (params.has("bench")) {
      r.fontsReady.then(() => {
        if (!alive) return;
        r.prepareAll();
        const ctx = canvas.getContext("2d");
        const out = {};
        for (const t of BENCH_TIMES) {
          for (let i = 0; i < 3; i++) r.draw(t, 1, i);
          const a = performance.now();
          for (let i = 0; i < 20; i++) r.draw(t, 1, i);
          ctx.getImageData(0, 0, 1, 1);   // wait for the drawing to finish
          out[t] = +((performance.now() - a) / 20).toFixed(2);
        }
        document.body.dataset.bench = JSON.stringify(out);
      });
    } else {
      window.addEventListener("resize", fit);
      const t0 = performance.now();
      let frame = 0;
      const tick = (now) => {
        r.prepareStep();
        const t = ((now - t0) / 1000) % (INTRO_LENGTH + 1);
        const { drawT, fade } = frameState(t, null);
        r.draw(drawT, Math.max(0, fade), frame++);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
    };
  }, []);

  return <canvas ref={ref} className="fixed inset-0 w-screen h-screen bg-black z-[1000]" />;
}
