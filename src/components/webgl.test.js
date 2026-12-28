import { test } from "node:test";
import assert from "node:assert/strict";
import { webglAvailable, isSoftwareRenderer } from "./webgl.js";

const docWith = (getContext) => ({ createElement: () => ({ getContext }) });

test("no WebGL context at all means WebGL is unavailable", () => {
  assert.equal(webglAvailable(docWith(() => null)), false);
});

test("a getContext that throws means WebGL is unavailable", () => {
  assert.equal(webglAvailable(docWith(() => { throw new Error("blocked"); })), false);
});

test("a WebGL1-only browser still counts as available", () => {
  const ctx = { getExtension: () => null };
  assert.equal(webglAvailable(docWith((kind) => (kind === "webgl" ? ctx : null))), true);
});

test("the probe context is released so it does not hold a GPU slot", () => {
  let lost = false;
  const ctx = { getExtension: (n) => (n === "WEBGL_lose_context" ? { loseContext: () => { lost = true; } } : null) };
  assert.equal(webglAvailable(docWith(() => ctx)), true);
  assert.equal(lost, true);
});

test("without a document (node, SSR) WebGL is unavailable", () => {
  assert.equal(webglAvailable(undefined), false);
});

test("software rasterisers are recognised", () => {
  assert.equal(isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)"), true);
  assert.equal(isSoftwareRenderer("llvmpipe (LLVM 15.0.7, 256 bits)"), true);
  assert.equal(isSoftwareRenderer("ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)"), true);
  assert.equal(isSoftwareRenderer("ANGLE (Intel, Intel(R) Graphics (0x00007D45) Direct3D11 vs_5_0 ps_5_0, D3D11)"), false);
  assert.equal(isSoftwareRenderer(null), false);
});
