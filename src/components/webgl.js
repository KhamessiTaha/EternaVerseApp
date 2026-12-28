// What this browser can draw with. Some machines (locked-down work laptops,
// a Chrome whose GPU process crashed, "graphics acceleration" switched off)
// have no WebGL at all, or only a software one. Everything built on three.js
// or the object baker asks here first instead of failing over and over.

/** True when the browser can create any WebGL context. The probe is released at once. */
export function webglAvailable(doc = globalThis.document) {
  if (!doc?.createElement) return false;
  try {
    const canvas = doc.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return false;
    gl.getExtension?.("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** True for CPU rasterisers, which run WebGL but far too slowly for extra work. */
export function isSoftwareRenderer(renderer) {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer ?? "");
}

/** The GPU's own name for a context, when the browser will tell. */
export function rendererName(gl) {
  try {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  } catch {
    return null;
  }
}
