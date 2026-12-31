// src/components/game/ui/LifeCometOverlay.jsx
//
// The Life Comet's readout (systems/LifeCometSystem.js): how long to catch it
// and where, how long before a towed one melts, and - inside a star system -
// [F] and the world the throw would bend toward. The text is
// world/lifeComet.js cometReadout(), re-voiced by hudCopy cometCopy(). It
// lives in the HUD's bottom-center column, in flow, and never positions itself.
import { cometReadout } from '../world/lifeComet.js';
import { cometCopy } from './hudCopy.js';
import { Key } from './primitives';

export const LifeCometOverlay = ({ comet }) => {
  const copy = cometCopy(cometReadout(comet));
  if (!copy) return null;
  const urgent = comet.state === 'towed' && comet.msLeft <= 15000;
  return (
    <div className="pointer-events-none font-cond text-[15px] tabular-nums text-center">
      <span className={`font-medium ${urgent ? 'text-sodium' : 'text-oiii'}`}>
        {copy.key && <Key>{copy.key}</Key>}
        {copy.head}
      </span>
      {copy.detail && <span className="text-star-2">, {copy.detail}</span>}
    </div>
  );
};
