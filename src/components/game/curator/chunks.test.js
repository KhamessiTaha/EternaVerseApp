// A line, split at its beats: the unit the voice is rendered and played in.
import test from "node:test";
import assert from "node:assert/strict";
import { chunkLine } from "./chunks.js";
import { parseLine } from "./script.js";

test("splits at beats and mood changes like the audition", () => {
  const c = chunkLine("{dry}I've watched fourteen universes end.{p}{curious} This one is...{p} promising.{p}{amused} Don't quote me.");
  assert.deepEqual(c.map((x) => [x.mood, x.text, x.pauseAfter]), [
    ["dry", "I've watched fourteen universes end.", 500],
    ["curious", "This one is...", 500],
    ["curious", "promising.", 500],
    ["amused", "Don't quote me.", 0],
  ]);
});

test("a line with no directions splits at sentence ends, not at ellipses", () => {
  const c = chunkLine("Hold still. Wait... now go! Fine?");
  assert.deepEqual(c.map((x) => x.text), ["Hold still.", "Wait... now go!", "Fine?"]);
  assert.ok(c.every((x) => x.pauseAfter === 0 && x.mood === null));
});

test("acts and points fire with the chunk they precede", () => {
  const c = chunkLine("{fond}{act:sweep}{point:people}Yours.{p} Keep them.");
  assert.deepEqual(c[0].effects, [{ mood: "fond" }, { act: "sweep" }, { point: "people" }]);
  assert.deepEqual(c[1].effects, []);
  const mid = chunkLine("Look.{p}{point:civ} There.");
  assert.deepEqual(mid[1].effects, [{ point: "civ" }]);
});

test("a mid-line mood opens its chunk with that mood as an effect", () => {
  const c = chunkLine("Calm{warning}Run.");
  assert.deepEqual(c.map((x) => [x.mood, x.text]), [[null, "Calm"], ["warning", "Run."]]);
  assert.deepEqual(c[1].effects, [{ mood: "warning" }]);
});

test("empty beats fold into the chunk before", () => {
  const c = chunkLine("{warning}Go.{p}{p} Now.");
  assert.deepEqual(c.map((x) => [x.text, x.pauseAfter]), [["Go.", 1000], ["Now.", 0]]);
});

test("chunks rebuild the plain text", () => {
  for (const s of [
    "{thinking}Hm.{pp}{curious}{point:civ} There. That world.",
    "A, b. C — d",
    "{warning}Go.{p}{p} Now.",
    "  Leading {unknown} tokens  and  spaces.  ",
    "{dry}I've watched fourteen universes end.{p}{curious} This one is...{p} promising.",
  ]) {
    assert.equal(chunkLine(s).map((x) => x.raw).join(""), parseLine(s).plain, s);
  }
});

test("an empty line has no chunks", () => {
  assert.deepEqual(chunkLine(""), []);
  assert.deepEqual(chunkLine("{p}"), []);
});
