import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toPublic, checkLockText } from "./check-lockfile.js";

test("mirror tarball URLs map onto the public registry", () => {
  assert.equal(
    toPublic("http://nexus.example.com:8081/repository/npm-group/@fontsource/spectral/-/spectral-6.0.2.tgz"),
    "https://registry.npmjs.org/@fontsource/spectral/-/spectral-6.0.2.tgz",
  );
  assert.equal(toPublic("https://registry.npmjs.org/a/-/a-1.0.0.tgz"), "https://registry.npmjs.org/a/-/a-1.0.0.tgz");
  assert.equal(toPublic("git+ssh://git@github.com/x/y.git"), null, "not a registry tarball");
});

test("checkLockText reports and rewrites only non-public entries", () => {
  const text = JSON.stringify({
    packages: {
      "node_modules/a": { resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz" },
      "node_modules/b": { resolved: "http://mirror.local/repository/npm/b/-/b-2.0.0.tgz" },
    },
  }, null, 2);
  const { offenders, fixed } = checkLockText(text);
  assert.deepEqual(offenders, ["http://mirror.local/repository/npm/b/-/b-2.0.0.tgz"]);
  assert.ok(fixed.includes('"resolved": "https://registry.npmjs.org/b/-/b-2.0.0.tgz"'));
});

// CI (GitHub Actions) can't reach a private mirror: `npm ci` fails with E401.
test("package-lock.json resolves every package from the public npm registry", () => {
  const text = readFileSync(new URL("../package-lock.json", import.meta.url), "utf8");
  assert.deepEqual(checkLockText(text).offenders, [], "run `npm run fix:lockfile` and commit the result");
});
