// .github/scripts/release.cjs - work out the next release from commit messages.
//
// SHARED: an identical copy lives in EternaVerseApp, EternaVerseApp_Backend and
// EternaVerseDesktop. The desktop repo's copy is the source of truth and the
// one with tests (tests/release.test.js) - change it there, then copy it over.
//
// Versions come from Conventional Commits since the last vX.Y.Z tag:
//   feat: ...                       -> minor   (0.1.0 -> 0.2.0)
//   fix: / perf: ...                -> patch   (0.1.0 -> 0.1.1)
//   feat!: ... / "BREAKING CHANGE:" -> major   (minor while still 0.x)
//   chore/docs/ci/test/refactor/... -> no release
//   a "Release-As: 1.0.0" line in a commit body forces that exact version
//
// Usage (in CI):
//   node .github/scripts/release.cjs plan [--extra-bump patch|minor|major]
//                                          [--note "line for the notes"]
// Writes `release`, `version`, `tag`, `bump`, `notes_file` to $GITHUB_OUTPUT and the
// release notes to notes_file. Creating the tag/release is the workflow's job.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const LEVELS = ["none", "patch", "minor", "major"];
const SUBJECT_RE = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/;
const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)$/;
const SEP_FIELD = "\x1f";
const SEP_RECORD = "\x1e";

const parseVersion = (v) => {
  const m = SEMVER_RE.exec(String(v || "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};
const fmt = ([a, b, c]) => `${a}.${b}.${c}`;
const cmp = (x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
const maxLevel = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);

/** One commit -> { sha, type, scope, breaking, description, releaseAs }. */
function parseCommit({ sha, subject, body = "" }) {
  const m = SUBJECT_RE.exec(subject.trim());
  const releaseAs = /^Release-As:\s*v?(\d+\.\d+\.\d+)\s*$/im.exec(body)?.[1] ?? null;
  if (!m) return { sha, type: null, scope: null, breaking: false, description: subject.trim(), releaseAs };
  return {
    sha,
    type: m[1].toLowerCase(),
    scope: m[2] || null,
    breaking: !!m[3] || /^BREAKING[ -]CHANGE:/m.test(body),
    description: m[4].trim(),
    releaseAs,
  };
}

/** The bump a single parsed commit asks for. */
function levelOf(c) {
  if (c.breaking) return "major";
  if (c.type === "feat") return "minor";
  if (c.type === "fix" || c.type === "perf") return "patch";
  return "none";
}

/** Apply a bump. Before 1.0.0 a breaking change is a minor bump. */
function bump(current, level) {
  const [a, b, c] = current;
  if (level === "major") return a === 0 ? [0, b + 1, 0] : [a + 1, 0, 0];
  if (level === "minor") return [a, b + 1, 0];
  if (level === "patch") return [a, b, c + 1];
  return current;
}

/**
 * Decide the release.
 *   lastTag:    "v1.2.3" or null (no release yet)
 *   baseline:   version to start from when there's no tag (package.json)
 *   commits:    parsed commits since lastTag, newest first
 *   extraBump:  a level imposed from outside (a bundled game release)
 * Returns { release, version, level }.
 */
function planRelease({ lastTag, baseline, commits, extraBump = "none" }) {
  const forced = commits.map((c) => parseVersion(c.releaseAs)).filter(Boolean).sort(cmp).pop();

  if (!lastTag) {
    // First release ever: package.json's version if it's a real one, else 0.1.0.
    const base = parseVersion(baseline);
    const first = forced ?? (base && cmp(base, [0, 0, 0]) > 0 ? base : [0, 1, 0]);
    return { release: true, version: fmt(first), level: "initial" };
  }

  const current = parseVersion(lastTag);
  if (forced && cmp(forced, current) > 0) return { release: true, version: fmt(forced), level: "forced" };

  const level = commits.reduce((acc, c) => maxLevel(acc, levelOf(c)), extraBump);
  if (level === "none") return { release: false, version: fmt(current), level };
  return { release: true, version: fmt(bump(current, level)), level };
}

const SECTIONS = [
  ["breaking", "⚠ Breaking changes"],
  ["feat", "Features"],
  ["fix", "Fixes"],
  ["perf", "Performance"],
];

/** Markdown notes for a release. */
function renderNotes({ version, lastTag, commits, repoUrl, extraLines = [] }) {
  const out = [];
  for (const line of extraLines) out.push(line);
  if (extraLines.length) out.push("");

  if (!lastTag) {
    out.push(`First tagged release${commits.length ? ` (${commits.length} commits of history)` : ""}.`);
    return out.join("\n") + "\n";
  }

  const link = (sha) => (repoUrl ? `[\`${sha.slice(0, 7)}\`](${repoUrl}/commit/${sha})` : `\`${sha.slice(0, 7)}\``);
  const item = (c) => `- ${c.scope ? `**${c.scope}:** ` : ""}${c.description} (${link(c.sha)})`;
  let any = false;
  for (const [key, title] of SECTIONS) {
    const list = key === "breaking" ? commits.filter((c) => c.breaking) : commits.filter((c) => c.type === key && !c.breaking);
    if (!list.length) continue;
    any = true;
    out.push(`### ${title}`, "", ...list.map(item), "");
  }
  if (!any) out.push("Maintenance release.", "");
  if (repoUrl) out.push(`**Full changelog:** ${repoUrl}/compare/${lastTag}...v${version}`);
  return out.join("\n").trimEnd() + "\n";
}

// ------------------------------------------------------------------ git

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/**
 * The highest vX.Y.Z tag in HEAD's history. Not `git describe`: game and
 * backend releases re-tag the same desktop commit, and describe picks any of
 * a commit's tags - often the lowest, re-planning a version that exists.
 */
function lastReleaseTag() {
  let tags;
  try {
    tags = git("tag", "--merged", "HEAD", "--list", "v*").split("\n");
  } catch {
    return null;
  }
  const cmp = (x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  let best = null;
  for (const t of tags.map((s) => s.trim())) {
    const v = t.startsWith("v") ? parseVersion(t) : null;
    if (v && (!best || cmp(v, best.v) > 0)) best = { t, v };
  }
  return best ? best.t : null;
}

function commitsSince(tag) {
  const range = tag ? [`${tag}..HEAD`] : ["HEAD"];
  const raw = git("log", ...range, `--format=%H${SEP_FIELD}%s${SEP_FIELD}%b${SEP_RECORD}`);
  return raw
    .split(SEP_RECORD)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => {
      const [sha, subject, body] = r.split(SEP_FIELD);
      return parseCommit({ sha, subject: subject || "", body: body || "" });
    });
}

/**
 * The version THIS commit has, or is about to get: the next release if the
 * commits since the last tag are release-worthy, otherwise the last tag.
 * Used by the web build to stamp the version into the app at deploy time -
 * the deploy runs before the release workflow has created the tag, but both
 * apply the same rules to the same history, so they agree.
 */
function versionFromGit({ baseline = null } = {}) {
  const lastTag = lastReleaseTag();
  const commits = commitsSince(lastTag);
  return { lastTag, ...planRelease({ lastTag, baseline, commits }) };
}

function argValues(argv, name) {
  const out = [];
  argv.forEach((a, i) => { if (a === name && argv[i + 1] !== undefined) out.push(argv[i + 1]); });
  return out;
}

function main(argv) {
  if (argv[0] !== "plan") {
    console.error("usage: release.cjs plan [--extra-bump patch|minor|major] [--note TEXT]");
    process.exit(2);
  }
  const extraBump = argValues(argv, "--extra-bump")[0] || "none";
  if (!LEVELS.includes(extraBump)) throw new Error(`bad --extra-bump ${extraBump}`);

  const lastTag = lastReleaseTag();
  const commits = commitsSince(lastTag);
  let baseline = null;
  try { baseline = JSON.parse(fs.readFileSync("package.json", "utf8")).version; } catch { /* no package.json */ }

  const plan = planRelease({ lastTag, baseline, commits, extraBump });
  const repoUrl = process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`
    : null;
  const notes = renderNotes({ version: plan.version, lastTag, commits, repoUrl, extraLines: argValues(argv, "--note") });
  const notesFile = path.join(process.env.RUNNER_TEMP || os.tmpdir(), "release-notes.md");
  fs.writeFileSync(notesFile, notes);

  console.log(`last tag: ${lastTag ?? "(none)"} | commits since: ${commits.length} | bump: ${plan.level}`);
  console.log(plan.release ? `next release: v${plan.version}` : "no release-worthy commits (feat/fix/perf) - nothing to release");
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, [
      `release=${plan.release}`,
      `version=${plan.version}`,
      `tag=v${plan.version}`,
      // For a downstream repo's --extra-bump: first/forced releases count as minor.
      `bump=${LEVELS.includes(plan.level) ? plan.level : "minor"}`,
      `notes_file=${notesFile}`,
      "",
    ].join("\n"));
  }
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { parseCommit, levelOf, bump, planRelease, renderNotes, parseVersion, versionFromGit };
