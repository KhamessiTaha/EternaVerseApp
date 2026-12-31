// src/components/menu/HoldButton.jsx
//
// Press and hold to confirm (holdModel.js): the mouse held down, or Enter or
// Space held, for two unbroken seconds. Letting go drains the fill. It reports
// its progress so the sky behind can react while it is held.
import { useEffect, useRef, useState } from "react";
import { createHold } from "./holdModel.js";

export default function HoldButton({ label, color, onDone, onProgress, durationMs = 2000, ...rest }) {
  const hold = useRef(createHold({ durationMs }));
  const raf = useRef(0);
  const [p, setP] = useState(0);
  const cb = useRef({ onDone, onProgress });
  cb.current = { onDone, onProgress };

  const tick = () => {
    const now = performance.now();
    const prog = hold.current.progress(now);
    setP(prog);
    cb.current.onProgress?.(prog);
    if (hold.current.done(now)) {
      setP(1);
      cb.current.onProgress?.(0);
      cb.current.onDone?.();
      return;
    }
    if (prog > 0) raf.current = requestAnimationFrame(tick);
  };
  const press = (repeat = false) => {
    if (repeat) return;
    hold.current.press(performance.now(), { repeat });
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  };
  const release = () => {
    hold.current.release();
    cancelAnimationFrame(raf.current);
    setP(0);
    cb.current.onProgress?.(0);
  };
  useEffect(() => () => { cancelAnimationFrame(raf.current); cb.current.onProgress?.(0); }, []);

  return (
    <button
      type="button"
      className="mm-hold"
      style={{ "--c": color }}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.focus(); press(); }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        press(e.repeat);
      }}
      onKeyUp={(e) => { if (e.key === "Enter" || e.key === " ") release(); }}
      onBlur={release}
      onClick={(e) => e.preventDefault()}
      {...rest}
    >
      <i className="mm-fill" style={{ transform: `scaleX(${p})`, transition: p === 0 ? "transform .35s ease" : "none" }} />
      <span>{label}</span>
    </button>
  );
}
