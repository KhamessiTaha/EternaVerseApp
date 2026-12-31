// src/components/game/ui/HUDPanel.jsx
//
// Flight telemetry, bottom center: speed, where you are, hull, boost, weapon
// heat and the hull ability. No box: readings sit on the HUD shade like the
// rest of the instruments, each gauge a row of segments in its meaning colour.
import { Segments, Key } from './primitives';

const SEGMENTS = 10;

const hex = (n) => `#${(n ?? 0x8aaeff).toString(16).padStart(6, '0')}`;

const Gauge = ({ label, alarm, children }) => (
  <div className="flex items-center gap-2.5 whitespace-nowrap">
    <span className={`text-[14px] ${alarm ? 'text-halpha animate-pulse' : 'text-star-2'}`}>{label}</span>
    {children}
  </div>
);

export const HUDPanel = ({ hudData }) => {
  if (!hudData) return null;

  const { velocity, position, boostEnergy, isBoosting, boostLocked, hull = 100, ability, gamma = 1, weapon } = hudData;
  const showGamma = gamma > 1.02;

  const hullCritical = hull <= 30;
  const hullColor = hull > 60 ? 'oiii' : hull > 30 ? 'sodium' : 'halpha';
  const boostColor = boostLocked ? 'halpha' : isBoosting ? 'hbeta' : boostEnergy < 30 ? 'sodium' : 'oiii';

  return (
    // data-hud: the desktop smoke test (EternaVerseDesktop src/main.js) looks
    // for it to know the game came to life - keep it if this is rewritten.
    <div data-hud="telemetry" className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 pointer-events-auto font-cond">
      <div className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="text-[22px] font-medium tabular-nums text-star leading-none">{velocity.toFixed(0)}</span>
        <span className="text-[14px] text-star-2">u/s</span>
        {showGamma && (
          <span
            className={`ml-2 text-[14px] tabular-nums ${gamma > 1.3 ? 'text-sodium' : 'text-star-2'}`}
            title="Lorentz factor: time dilation and mass increase at your current speed"
          >
            γ {gamma.toFixed(2)}
          </span>
        )}
      </div>

      <div className="flex items-baseline gap-1.5 text-[14px] whitespace-nowrap">
        <span className="text-star-3">at</span>
        <span className="tabular-nums text-star-2">{position.x}, {position.y}</span>
      </div>

      <Gauge label="Hull" alarm={hullCritical}>
        <Segments count={SEGMENTS} filled={Math.round((hull / 100) * SEGMENTS)} color={hullColor} pulse={hullCritical} width={6} height={12} />
      </Gauge>

      <Gauge label={boostLocked ? 'Boost locked' : 'Boost'} alarm={boostLocked}>
        <Segments count={SEGMENTS} filled={Math.round((boostEnergy / 100) * SEGMENTS)} color={boostColor} pulse={boostLocked} width={6} height={12} />
      </Gauge>

      {/* Weapon heat only surfaces once the gun has been fired: a cold, silent
          gauge would be noise for players who never fight. */}
      {weapon && weapon.heat > 0 && (
        <>
          <Gauge label={weapon.locked ? 'Venting' : 'Heat'} alarm={weapon.locked}>
            <Segments
              count={SEGMENTS}
              filled={Math.round((weapon.heat / 100) * SEGMENTS)}
              color={weapon.locked || weapon.heat > 75 ? 'halpha' : 'sodium'}
              pulse={weapon.locked}
              width={6}
              height={12}
            />
          </Gauge>

          {/* Which gun is live, on the same condition as the heat gauge:
              shields against hull is the whole counterplay, so the player
              must never have to guess what they're holding. */}
          {weapon.mode && (
            <span className="flex items-center text-[15px] font-medium whitespace-nowrap">
              <span style={{ color: hex(weapon.mode.color) }}>{weapon.mode.label}</span>
              <Key>R</Key>
            </span>
          )}
        </>
      )}

      {ability && (
        <span className="flex items-center gap-1.5 text-[14px] whitespace-nowrap">
          <span className="text-star-2">{ability.label}</span>
          {ability.active ? (
            <span className="text-hbeta animate-pulse">active</span>
          ) : ability.cooldown > 0 ? (
            <span className="tabular-nums text-star-3">{ability.cooldown}s</span>
          ) : (
            <Key>Space</Key>
          )}
        </span>
      )}
    </div>
  );
};
