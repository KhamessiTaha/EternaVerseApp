// scripts/check-lockfile.js - keep package-lock.json on the public npm registry.
//
// An install made through a private registry mirror records the MIRROR's
// tarball URLs in package-lock.json. Anyone without that mirror's login -
// including GitHub Actions - then can't `npm ci` (E401). The tarballs are the
// same bytes either way, and every entry's `integrity` hash is still checked,
// so pointing the URLs back at registry.npmjs.org is safe.
//
//   node scripts/check-lockfile.js         exit 1 if any entry isn't public
//   node scripts/check-lockfile.js --fix   rewrite them in place
//
// (A machine that must use a mirror is unaffected: npm swaps the registry
// host in lockfile URLs for its configured registry at install time.)
// Same as EternaVerseDesktop/scripts/check-lockfile.js, as an ES module.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PUBLIC = "https://registry.npmjs.org/";
const file = fileURLToPath(new URL("../package-lock.json", import.meta.url));

/**
 * Rewrite one tarball URL to the public registry, or null if it isn't a
 * registry tarball at all (git/file deps are left alone). Handles mirrors
 * that nest the registry under a path, e.g. /repository/npm-group/.
 */
export function toPublic(url) {
  if (url.startsWith(PUBLIC)) return url;
  const m = /^https?:\/\/[^/]+\/(?:.*?\/)??((?:@[^/]+\/)?[^/@]+\/-\/[^/]+\.tgz)$/.exec(url);
  return m ? PUBLIC + m[1] : null;
}

/** Returns { offenders, fixed } where fixed is the rewritten lockfile text. */
export function checkLockText(text) {
  const offenders = [];
  const fixed = text.replace(/("resolved": ")([^"]+)(")/g, (all, a, url, b) => {
    if (url.startsWith(PUBLIC)) return all;
    const pub = toPublic(url);
    offenders.push(url);
    return pub ? a + pub + b : all;
  });
  return { offenders, fixed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = readFileSync(file, "utf8");
  const { offenders, fixed } = checkLockText(text);
  if (!offenders.length) {
    console.log("package-lock.json: all packages resolve to the public npm registry.");
    process.exit(0);
  }
  const hosts = [...new Set(offenders.map((u) => new URL(u).host))].join(", ");
  if (process.argv.includes("--fix")) {
    writeFileSync(file, fixed);
    console.log(`package-lock.json: rewrote ${offenders.length} entries from ${hosts} to ${PUBLIC}`);
    process.exit(0);
  }
  console.error(`package-lock.json has ${offenders.length} packages from a private registry (${hosts}).`);
  console.error("Run `npm run fix:lockfile` and commit the result.");
  process.exit(1);
}
