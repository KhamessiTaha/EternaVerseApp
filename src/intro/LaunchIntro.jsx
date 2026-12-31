// src/intro/LaunchIntro.jsx - the desktop edition's title sequence.
//
// A full-screen canvas over everything, mounted beside the app (main.jsx),
// so the game boots underneath while it plays: the local sign-in happens
// behind it. Any key or button skips it; while it is up it swallows every
// key and pointer event, so nothing reaches the main menu. When it ends it
// fades away in 0.3 s onto whatever is ready - the main menu, or the
// "Opening your saves…" loader if the sign-in is still going - and renders
// nothing from then on.
import { useEffect, useRef, useState } from "react";
import { createIntroRenderer } from "./render";
import { startIntroSound } from "./sound";
import { createSkipGuard } from "./skipGuard";
import { introGain } from "./shouldPlay";
import { T, SKIP_FADE, frameState } from "./timeline";
import { getSettings } from "../components/game/settings";

const INPUT = ["keydown", "keyup", "pointerdown", "pointerup", "mousedown", "mouseup", "click", "contextmenu", "wheel"];
const REVEAL_MS = 300;

export default function LaunchIntro() {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const renderer = createIntroRenderer(canvas, { reduceMotion });
    const fit = () => renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
    fit();
    renderer.draw(0, 1, 0);   // black: the first frame the window shows

    let sound = null;
    let t0 = null;            // the first animation frame: sound and picture start together
    let skipAt = null;
    let ended = false;
    let finished = false;
    let frame = 0;
    let raf = 0;
    let revealTimer = 0;

    const guard = createSkipGuard(() => {
      skipAt = t0 === null ? 0 : (performance.now() - t0) / 1000;
      sound?.fadeOut(SKIP_FADE);
    });
    const listen = { capture: true, passive: false };
    INPUT.forEach((type) => window.addEventListener(type, guard.handle, listen));
    window.addEventListener("resize", fit);
    // The component stays mounted (rendering nothing) after it ends, so the
    // input has to be handed back here, not only on unmount.
    const release = () => {
      INPUT.forEach((type) => window.removeEventListener(type, guard.handle, listen));
      window.removeEventListener("resize", fit);
    };

    const tick = (ms) => {
      if (t0 === null) {
        t0 = ms;
        if (skipAt === null) sound = startIntroSound({ gain: introGain(getSettings()) });
      }
      const t = (ms - t0) / 1000;
      renderer.prepareStep();
      const { drawT, fade, done } = frameState(t, skipAt);
      if (!ended && skipAt === null && t > T.end) {
        ended = true;
        sound?.fadeOut(3.5);   // the last bell rings on into the main menu
      }
      renderer.draw(drawT, Math.max(0, fade), frame++);
      if (done) {
        finished = true;
        release();
        wrap.style.opacity = "0";
        revealTimer = setTimeout(() => setGone(true), REVEAL_MS);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(revealTimer);
      release();
      if (!finished) sound?.stop();
    };
  }, []);

  if (gone) return null;
  return (
    <div
      ref={wrapRef}
      data-intro=""
      aria-hidden="true"
      className="fixed inset-0 z-[1000] bg-black transition-opacity duration-300"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
