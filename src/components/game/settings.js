// src/components/game/settings.js
//
// Client-side game settings: device/player preferences (input layout,
// sensitivity, effect toggles) - deliberately NOT universe state, so they
// live in localStorage rather than on the server, and apply across all of
// the player's universes on this device.
//
// Phaser systems read via getSettings() (a module-variable lookup, safe to
// call per-frame); React reads the same and writes through updateSettings().

const STORAGE_KEY = "eternaverse:settings";

export const DEFAULT_SETTINGS = {
  keyboardLayout: "azerty", // "azerty" (ZQSD, the original bindings) | "qwerty" (WASD)
  // "direct" (arrow-key arcade: go where you point, ship auto-faces, snappy) is
  // the default so new players aren't dropped into a hard flight sim.
  // "assisted" (lateral grip + auto-brake) and "newtonian" (full inertia) are the
  // rotate-then-thrust models for players who want the sim feel.
  flightModel: "assisted", // "direct" | "assisted" | "newtonian"
  turnSensitivity: 1.0,     // 0.2 - 2.0 multiplier on rotation accel + max turn rate
  cameraShake: true,        // all camera shake effects (boost rumble, hits, breaches)
  graphicsQuality: "high", // "low" | "medium" | "high" - overall rendering detail
  trailQuality: "high",     // "off" | "low" | "high" - ship engine trail particles
  performanceTelemetry: false, // FPS / render latency overlay
  masterVolume: 0.8,        // 0 - 1, scales everything
  sfxVolume: 1.0,           // 0 - 1, one-shot effects + engine hum
  ambientVolume: 0.5,       // 0 - 1, the deep-space drone
  musicVolume: 0.6,         // 0 - 1, the adaptive score (music.js)
  minimapSize: "medium",    // "small" | "medium" | "large" - radar diameter, see MINIMAP_SIZES
  postFx: true,             // bloom + vignette post-processing (WebGL only)
  launchIntro: true,        // desktop: play the title sequence at launch
  // The Curator (curator/pace.js, curator/voice.js):
  curatorChatter: "talkative", // "talkative" | "quiet" (no musings or own questions) | "essential" (alerts, teaching, answers)
  curatorVoice: "spoken",      // "spoken" (George) | "blips" (the old chirp) | "silent"
  curatorVoiceVolume: 0.9,     // 0 - 1, the voice bus
  curatorTextSpeed: "normal",  // "slow" | "normal" | "fast" | "instant"
};

// Radar diameter in pixels per minimapSize setting - shared by MinimapPanel
// (rendering) and SettingsPanel (the picker).
export const MINIMAP_SIZES = { small: 76, medium: 104, large: 140 };

function load() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let settings = load();
const listeners = new Set();

export const getSettings = () => settings;

export function updateSettings(patch) {
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable (private mode etc.) - settings still apply for this session
  }
  // Isolate each listener: one throwing (e.g. a stale/torn-down subscriber)
  // must never stop the rest from running, or block this function's own
  // return value from reaching the caller - that's exactly what let a
  // single bad InputSystem instance silently break every settings panel.
  listeners.forEach((fn) => {
    try {
      fn(settings);
    } catch (err) {
      console.error("settings listener failed:", err);
    }
  });
  return settings;
}

export function resetSettings() {
  return updateSettings({ ...DEFAULT_SETTINGS });
}

// Subscribe to changes (returns an unsubscribe function). Used by systems
// that need to react to a change rather than poll, e.g. rebinding keys.
export function onSettingsChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
