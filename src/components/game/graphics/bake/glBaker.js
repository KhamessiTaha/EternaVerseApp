// A standalone WebGL2 baker: renders a look (graphics/remix/*Look.js) into an
// offscreen WebGL2 canvas with the family's shader, then copies the frame
// into a fresh 2D canvas, which the scene turns into an ordinary canvas
// texture. Separate from Phaser's GL context on purpose: no shared state to
// corrupt, and a Phaser canvas texture is what renders cleanest here.
//
// Each source image loads once, on the first look that needs it.
import { PLANET_MAPS, GALAXY_PHOTOS, RING_MAP } from "../remix/sourceLibrary.js";
import { VERTEX } from "./shaders/common.js";
import { STAR_FRAGMENT } from "./shaders/star.js";
import { PLANET_FRAGMENT } from "./shaders/planet.js";
import { GALAXY_FRAGMENT } from "./shaders/galaxy.js";
import { isSoftwareRenderer, rendererName } from "../../../webgl.js";

const FRAGMENTS = { star: STAR_FRAGMENT, planet: PLANET_FRAGMENT, galaxy: GALAXY_FRAGMENT };

// Planet maps wrap in longitude; galaxy photos and the ring strip clamp.
function sourcesFor(look) {
  if (look.family === "planet") {
    const list = [{ path: PLANET_MAPS[look.mapId]?.path, wrap: "lon" }];
    if (look.cloudMapId) list.push({ path: PLANET_MAPS[look.cloudMapId]?.path, wrap: "lon" });
    if (look.ring) list.push({ path: PLANET_MAPS[RING_MAP].path, wrap: "clamp" });
    return list;
  }
  if (look.family === "galaxy") {
    const list = [{ path: GALAXY_PHOTOS[look.photoId]?.path, wrap: "clamp" }];
    if (look.photo2Id) list.push({ path: GALAXY_PHOTOS[look.photo2Id]?.path, wrap: "clamp" });
    return list;
  }
  return [];
}

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`bake shader: ${log}`);
  }
  return sh;
}

export function createGlBaker() {
  if (typeof document === "undefined") return null;
  const glCanvas = document.createElement("canvas");
  let gl = null;
  try {
    gl = glCanvas.getContext("webgl2", {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: true,
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  // A CPU rasteriser would bake at a crawl and steal the frame from the game.
  if (isSoftwareRenderer(rendererName(gl))) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }

  const vao = gl.createVertexArray();
  const programs = new Map(); // family -> { program, uniforms: Map }
  const sources = new Map(); // path -> { state: "loading"|"ready"|"failed", texture }
  let blank = null; // 1x1 transparent texture for unused samplers
  let lost = false;
  glCanvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; });

  function program(family) {
    if (programs.has(family)) return programs.get(family);
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, FRAGMENTS[family]));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`bake link: ${gl.getProgramInfoLog(p)}`);
    const entry = { program: p, uniforms: new Map() };
    programs.set(family, entry);
    return entry;
  }

  function blankTexture() {
    if (blank) return blank;
    blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return blank;
  }

  function upload(entry, img, wrap) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap === "lon" ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    entry.texture = tex;
    entry.lum = lumRange(img);
    entry.state = "ready";
  }

  // 10th and 90th percentile luminance of a small copy of the image, so the
  // planet shader can put sea level and lava cracks at the same share of the
  // surface whatever the map's overall brightness.
  function lumRange(img) {
    try {
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 32;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 64, 32);
      const d = ctx.getImageData(0, 0, 64, 32).data;
      const lums = [];
      for (let i = 0; i < d.length; i += 4) lums.push((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255);
      lums.sort((a, b) => a - b);
      const lo = lums[Math.floor(lums.length * 0.1)];
      const hi = lums[Math.floor(lums.length * 0.9)];
      return hi - lo > 0.02 ? [lo, hi] : [0, 1];
    } catch {
      return [0, 1];
    }
  }

  function load({ path, wrap }) {
    if (!path) return { state: "failed" };
    let entry = sources.get(path);
    if (entry) return entry;
    entry = { state: "loading", texture: null };
    sources.set(path, entry);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (lost) { entry.state = "failed"; return; }
      try { upload(entry, img, wrap); } catch { entry.state = "failed"; }
    };
    img.onerror = () => { entry.state = "failed"; };
    img.src = path.startsWith("/") ? path : `/${path}`;
    return entry;
  }

  function texturesFor(look) {
    return sourcesFor(look).map((s) => sources.get(s.path)?.texture ?? null);
  }

  function setUniform(entry, name, value) {
    let loc = entry.uniforms.get(name);
    if (loc === undefined) {
      loc = gl.getUniformLocation(entry.program, name);
      entry.uniforms.set(name, loc);
    }
    if (loc === null) return; // optimised away
    if (typeof value === "number") gl.uniform1f(loc, value);
    else if (value.length === 2) gl.uniform2f(loc, value[0], value[1]);
    else if (value.length === 3) gl.uniform3f(loc, value[0], value[1], value[2]);
    else gl.uniform4f(loc, value[0], value[1], value[2], value[3]);
  }

  function bindSampler(entry, name, unit, texture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture ?? blankTexture());
    const loc = gl.getUniformLocation(entry.program, name);
    if (loc !== null) gl.uniform1i(loc, unit);
  }

  function uniformsFor(look) {
    if (look.family === "planet") {
      const lum = sources.get(PLANET_MAPS[look.mapId]?.path)?.lum ?? [0, 1];
      return { ...planetUniforms(look), uLumRange: lum };
    }
    return familyUniforms(look);
  }

  function planetUniforms(look) {
    const ring = look.ring;
    return {
      uLon: look.lon, uTilt: look.tilt, uZoom: look.zoom, uHue: look.hueShift, uSat: look.saturation,
      uBright: look.brightness, uOcean: look.oceanLevel, uOceanColor: look.oceanColor,
      uCloud: look.cloudMapId ? look.cloudCover : 0, uAtmoColor: look.atmoColor, uAtmo: look.atmoThickness,
      uEmissive: look.emissive, uLight: look.light, uHasRing: ring ? 1 : 0,
      uRingGeom: ring ? [ring.inner, ring.outer, ring.tilt, ring.angle] : [1.2, 2, 0.3, 0],
      uRingTint: ring ? ring.tint : [1, 1, 1], uRingOpacity: ring ? ring.opacity : 0,
    };
  }

  function familyUniforms(look) {
    if (look.family === "star") {
      return {
        uColor: look.color, uLimb: look.limb, uSeed: look.granulationSeed, uCorona: look.corona,
        uCoronaSkew: look.coronaSkew, uSpikeLength: look.spikeLength, uSpikeAngle: look.spikeAngle,
      };
    }
    return {
      uHas2: look.photo2Id ? 1 : 0, uBlend: look.blend, uBlendAngle: look.blendAngle, uMirror: look.mirror ? 1 : 0,
      uSwirl: look.swirl, uTemp: look.temperature, uSat: look.saturation, uCore: look.core,
      uKnots: look.knots, uSeed: look.seed,
    };
  }

  const SAMPLERS = { planet: ["uMap", "uClouds", "uRing"], galaxy: ["uPhoto", "uPhoto2"], star: [] };

  // Compile everything now, while the scene is loading, rather than on the
  // first bake mid-flight. A driver that rejects a shader means no baker at
  // all: every object simply keeps its static texture.
  try {
    for (const family of Object.keys(FRAGMENTS)) program(family);
  } catch (err) {
    console.warn("Object bakes unavailable:", err.message);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }

  return {
    /** True once every source the look needs has loaded; starts loading on first call. */
    ready(look) {
      if (!look || lost) return false;
      return sourcesFor(look).every((s) => load(s).state === "ready");
    },

    /** True when a source the look needs can never load (missing file, lost context). */
    failed(look) {
      if (!look || lost) return true;
      return sourcesFor(look).some((s) => load(s).state === "failed");
    },

    /** Render `look` at size×size into a new 2D canvas, or null if it can't. */
    bake(look, size) {
      if (!look || lost || gl.isContextLost() || !this.ready(look)) return null;
      const entry = program(look.family);
      if (glCanvas.width !== size || glCanvas.height !== size) {
        glCanvas.width = size;
        glCanvas.height = size;
      }
      gl.viewport(0, 0, size, size);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(entry.program);
      gl.bindVertexArray(vao);

      const textures = texturesFor(look);
      if (look.family === "planet") {
        // Order in sourcesFor: map, then clouds (if any), then ring (if any).
        let i = 1;
        const clouds = look.cloudMapId ? textures[i++] : null;
        const ring = look.ring ? textures[i++] : null;
        bindSampler(entry, "uMap", 0, textures[0]);
        bindSampler(entry, "uClouds", 1, clouds);
        bindSampler(entry, "uRing", 2, ring);
      } else {
        SAMPLERS[look.family].forEach((name, unit) => bindSampler(entry, name, unit, textures[unit] ?? null));
      }
      for (const [name, value] of Object.entries(uniformsFor(look))) setUniform(entry, name, value);

      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const out = document.createElement("canvas");
      out.width = size;
      out.height = size;
      out.getContext("2d").drawImage(glCanvas, 0, 0);
      return out;
    },

    destroy() {
      for (const { texture } of sources.values()) if (texture) gl.deleteTexture(texture);
      for (const { program: p } of programs.values()) gl.deleteProgram(p);
      if (blank) gl.deleteTexture(blank);
      gl.deleteVertexArray(vao);
      sources.clear();
      programs.clear();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      lost = true;
    },
  };
}
