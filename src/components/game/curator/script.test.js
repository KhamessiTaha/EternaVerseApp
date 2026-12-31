// A Curator line is text with stage directions in it: {mood}, {p}, {pp},
// {act:...}, {point:...}. The parser turns it into steps the Eye plays.
import test from "node:test";
import assert from "node:assert/strict";
import { parseLine } from "./script.js";

test("the Curator can point at a place", () => {
  assert.deepEqual(parseLine("{point:place}Here.").lead.points, ["place"]);
});

test("plain text is one character per step", () => {
  const r = parseLine("Hi.");
  assert.equal(r.plain, "Hi.");
  assert.equal(r.steps.length, 3);
  assert.ok(r.steps.every((s) => typeof s.ch === "string"));
  assert.equal(r.pauseMs, 0);
  assert.deepEqual(r.lead, { acts: [], points: [] });
});

test("tokens become steps and leave the plain text", () => {
  const r = parseLine("{surprised}{act:startle}Oh —{p}{warning}{point:event} a star.");
  assert.equal(r.plain, "Oh — a star.");
  assert.equal(r.lead.mood, "surprised");
  assert.deepEqual(r.lead.acts, ["startle"]);
  assert.equal(r.pauseMs, 500);
  const i = r.steps.findIndex((s) => s.pause === 500);
  const j = r.steps.findIndex((s) => s.mood === "warning");
  const k = r.steps.findIndex((s) => s.point === "event");
  assert.ok(i >= 0 && j > i && k > j);
});

test("{pp} is 950 ms", () => {
  assert.equal(parseLine("a{pp}b").pauseMs, 950);
});

test("unknown tokens vanish", () => {
  const r = parseLine("{zzz}x{act:juggle}{point:moon}");
  assert.equal(r.plain, "x");
  assert.equal(r.steps.length, 1);
});

test("old mood names resolve", () => {
  assert.equal(parseLine("{warm}x").lead.mood, "fond");
});

test("spaces left by removed tokens collapse in the plain text", () => {
  assert.equal(parseLine("Them.{p} {fond}Good.").plain, "Them. Good.");
  assert.equal(parseLine("{fond} Hi").plain, "Hi");
});
