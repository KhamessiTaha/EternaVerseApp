// src/components/game/ui/LifeCometOverlay.jsx
//
// The Life Comet's readout (systems/LifeCometSystem.js): how long to catch it
// and where, how long before a towed one melts, and - inside a star system -
// [F] and the world the throw would bend toward. The text is
// world/lifeComet.js cometReadout(). It lives in PhaserGame's bottom-center
// column, in flow, and never positions itself.
import { cometReadout } from '../world/lifeComet.js';

const AQUA = '#7fffd4';
const URGENT = '#f0a35a';

export const LifeCometOverlay = ({ comet }) => {
  const text = cometReadout(comet);
  if (!text) return null;
  const urgent = comet.state === 'towed' && comet.msLeft <= 15000;
  const color = urgent ? URGENT : AQUA;
  return (
    <div
      className="pointer-events-none font-mono text-[10px] tracking-[0.2em] uppercase px-3 py-1 border bg-void-raised/70 tabular-nums"
      style={{ borderColor: `${color}55`, color }}
    >
      {text}
    </div>
  );
};
