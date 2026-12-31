// src/components/menu/MenuStage.jsx
//
// The menu's living background: one 1920x1080 canvas run by createMenuScene,
// with the Curator's caption, the name of the Wonder under the pointer, and
// the Eye's click target laid over it. The page sits this inside its scaled
// 1920x1080 stage; pointer positions are read in stage pixels from the canvas.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createMenuScene } from "./menuSky.js";
import { WONDER_KINDS } from "../game/world/wonders.js";
import { playSfx } from "../game/audio.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const MenuStage = forwardRef(function MenuStage({ world, reduced = false, paused = false, hideCurator = false }, ref) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const [caption, setCaption] = useState({ text: "", visible: false });
  const [label, setLabel] = useState(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas?.getContext) return undefined;
    let scene;
    try {
      scene = createMenuScene(canvas, {
        reduced,
        onCaption: setCaption,
        onLabel: setLabel,
        onBlip: (b) => playSfx("curatorBlip", b),
        onSfx: (name) => playSfx(name),
      });
    } catch {
      return undefined; // no 2D canvas: the menu still works over a dark stage
    }
    sceneRef.current = scene;
    const toStage = (e) => {
      const r = canvas.getBoundingClientRect();
      if (!r.width) return null;
      return { x: ((e.clientX - r.left) * 1920) / r.width, y: ((e.clientY - r.top) * 1080) / r.height };
    };
    const onMove = (e) => { const p = toStage(e); if (p) scene.pointer(p.x, p.y); };
    const onKey = () => scene.input();
    const onDown = (e) => {
      if (pausedRef.current) return; // something (the end card) is over the menu
      const p = toStage(e);
      if (p) scene.pointer(p.x, p.y);
      // The Eye's own button handles clicks inside it, Wonder or poke.
      if (e.target?.classList?.contains("mm-eyehit")) return;
      if (scene.hoveredWonder() >= 0) scene.click();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      scene.destroy();
      sceneRef.current = null;
    };
  }, [reduced]);

  useEffect(() => { if (world) sceneRef.current?.setWorld(world); }, [world]);
  useEffect(() => { sceneRef.current?.setPaused(paused); }, [paused]);

  useImperativeHandle(ref, () => {
    const s = () => sceneRef.current;
    return {
      setUi: (ui) => s()?.setUi(ui),
      setHold: (h) => s()?.setHold(h),
      onSelect: (item) => s()?.onSelect(item),
      onPanel: (name) => s()?.onPanel(name),
      event: (kind) => s()?.event(kind),
      greet: (delay) => s()?.greet(delay),
      stare: (on) => s()?.stare(on),
      poke: () => s()?.click(),
      /** The camera falls into the Eye; resolves when it is deep enough to cut. */
      dive: async () => { s()?.event("enter"); s()?.dive(); await wait(reduced ? 200 : 1100); },
      undive: () => s()?.undive(),
      /** A universe is born out of the Eye; resolves when the screen is white. */
      bang: async () => { s()?.event("bang"); s()?.bang(); await wait(reduced ? 200 : 950); },
      unbang: () => s()?.unbang(),
    };
  }, [reduced]);

  const kind = label ? WONDER_KINDS[label.i] : null;
  const has = label && world?.found?.has(label.i);
  return (
    <>
      <canvas ref={canvasRef} className="mm-sky" width={1920} height={1080} aria-hidden="true" />
      <div className="mm-veil" aria-hidden="true" />
      {!hideCurator && (
        <>
          <button
            type="button"
            className="mm-eyehit"
            aria-label="Poke the Curator"
            tabIndex={-1}
            onClick={() => sceneRef.current?.click()}
            onPointerEnter={() => sceneRef.current?.stare(true)}
            onPointerLeave={() => sceneRef.current?.stare(false)}
          />
          <div className="mm-cursay" aria-live="polite" style={{ opacity: caption.visible ? 1 : 0 }}>{caption.text}</div>
          <div
            className="mm-label"
            aria-hidden="true"
            style={label ? { opacity: 1, left: `${label.x}px`, top: `${label.y}px` } : { opacity: 0 }}
          >
            <div className="mm-label-n">{kind ? (has ? kind.label : "Unknown") : ""}</div>
            <div className="mm-label-d">
              {kind ? (has ? (world?.state === "dead" ? "Found, going dark" : "A Wonder you found") : "Not found yet") : ""}
            </div>
          </div>
        </>
      )}
    </>
  );
});

export default MenuStage;
