// src/version.js - which EternaVerse this is.
//
// Stamped at build time by scripts/appVersion.js: the release version this
// deploy belongs to (same rules as the release workflow), and its commit.
// In a desktop build, window.eternaverseDesktop (the shell's preload) also
// says which DESKTOP release is running, for the update check.
const env = import.meta.env || {};

export const APP_VERSION = env.VITE_APP_VERSION || "dev";
export const APP_COMMIT = env.VITE_APP_COMMIT || "";
export const IS_DEV_SERVER = !!env.DEV;

/** The desktop shell's info, or null in a browser. */
export const desktopInfo = () =>
  (typeof window !== "undefined" && window.eternaverseDesktop) || null;

/** "0.3.0" -> "v0.3.0"; anything that isn't a version is shown as-is. */
export const versionLabel = (v) => (/^\d+\.\d+\.\d+/.test(String(v)) ? `v${v}` : String(v || "dev"));

const parse = (v) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};

/** True if `candidate` is a strictly newer version than `current`. */
export function isNewerVersion(candidate, current) {
  const a = parse(candidate);
  const b = parse(current);
  if (!a || !b) return false;
  return (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) > 0;
}

/**
 * Should a deployed build (from /version.json) be offered as an update to
 * the running one? A newer version: yes. A non-version build (dev-<sha>,
 * when git was unavailable at deploy) that differs by commit: also yes, so
 * the notice still works if the stamp ever falls back.
 */
export function isUpdateAvailable(deployed, running = { version: APP_VERSION, commit: APP_COMMIT }) {
  if (!deployed?.version) return false;
  if (parse(deployed.version) && parse(running.version)) return isNewerVersion(deployed.version, running.version);
  return !!deployed.commit && !!running.commit && deployed.commit !== running.commit;
}

/**
 * Where the update notice goes. On the main menu, beside the version line in
 * the bottom-right corner (the top of the menu is the Eye's ring of Wonder
 * labels). Everywhere else, the header band's empty middle.
 */
export function updateNoticeSpot(pathname) {
  return typeof pathname === "string" && pathname.startsWith("/menu") ? "menu" : "header";
}
