// scripts/appVersion.js - stamp the release version into the build.
//
// Where the version comes from, first match wins:
//   1. VITE_APP_VERSION from the environment - the desktop build sets it to
//      the exact game release it bundles;
//   2. git history + tags, through the shared release script
//      (.github/scripts/release.cjs): the version this commit has, or is
//      ABOUT to get. Vercel deploys a push before the release workflow has
//      tagged it, but both apply the same rules to the same history, so the
//      site shows the version its release page will have;
//   3. "dev-<commit>" if git can't tell us (it never breaks the build).
//
// Vercel clones shallowly and without tags, so the full history is fetched
// first (the repo is public; this costs a second or two per deploy).
//
// The result is exposed to the app as import.meta.env.VITE_APP_VERSION /
// VITE_APP_COMMIT (src/version.js) and written to /version.json, which open
// copies of the game poll to notice that a newer version has been deployed.
/* global process */ // Node build script; the repo's lint config assumes browser code.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const PUBLIC_REPO = "https://github.com/KhamessiTaha/EternaVerseApp.git";

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30000 }).trim();

/** Strip a leading "v": "v0.3.0" -> "0.3.0". */
export const cleanVersion = (v) => String(v || "").trim().replace(/^v(?=\d)/, "");

function ensureHistory() {
  try {
    if (git("rev-parse", "--is-shallow-repository") !== "true") return;
  } catch {
    return; // not a git checkout at all
  }
  for (const remote of ["origin", PUBLIC_REPO]) {
    try {
      git("fetch", "--quiet", "--unshallow", "--tags", remote);
      return;
    } catch { /* try the next source */ }
  }
}

function commitSha() {
  const env = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env;
  try { return git("rev-parse", "HEAD"); } catch { return ""; }
}

/** { version, commit, source } for this build. Never throws. */
export function resolveAppVersion() {
  const commit = commitSha();
  const short = commit.slice(0, 7) || "local";

  const fromEnv = cleanVersion(process.env.VITE_APP_VERSION);
  if (/^\d+\.\d+\.\d+/.test(fromEnv)) return { version: fromEnv, commit, source: "env" };

  try {
    ensureHistory();
    const { versionFromGit } = require("../.github/scripts/release.cjs");
    const { version } = versionFromGit();
    if (version) return { version, commit, source: "git" };
  } catch { /* fall through */ }

  return { version: `dev-${short}`, commit, source: "fallback" };
}

/**
 * Vite plugin: defines the env constants and emits /version.json.
 * `info` is resolved once in vite.config so dev and build agree.
 */
export function appVersionPlugin(info) {
  return {
    name: "eternaverse-app-version",
    config: () => ({
      define: {
        "import.meta.env.VITE_APP_VERSION": JSON.stringify(info.version),
        "import.meta.env.VITE_APP_COMMIT": JSON.stringify(info.commit),
      },
    }),
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: JSON.stringify({ version: info.version, commit: info.commit, builtAt: new Date().toISOString() }, null, 2),
      });
    },
    buildStart() {
      console.log(`EternaVerse version ${info.version} (${info.source}, ${info.commit.slice(0, 7) || "no commit"})`);
    },
  };
}
