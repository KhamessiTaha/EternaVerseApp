// A planet: a sphere (disc radius 0.38 of the canvas, like the static planet)
// sampling a real equirectangular map, regraded, with oceans, emissive lava,
// clouds, a soft terminator lit from the system's star, an atmosphere rim and
// halo out to 0.5, and an optional ring split behind/in front of the disc.
// A ringed planet shrinks so its ring fits inside the canvas.
import { NOISE } from "./common.js";

export const PLANET_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMap;
uniform sampler2D uClouds;
uniform sampler2D uRing;
uniform float uLon;
uniform float uTilt;
uniform float uZoom;
uniform float uHue;
uniform float uSat;
uniform float uBright;
uniform float uOcean;
uniform vec3 uOceanColor;
uniform float uCloud;
uniform vec3 uAtmoColor;
uniform float uAtmo;
uniform float uEmissive;
uniform vec2 uLight;
uniform float uHasRing;
uniform vec4 uRingGeom;   // inner, outer (planet radii), tilt (minor/major), angle
uniform vec3 uRingTint;
uniform float uRingOpacity;
uniform vec2 uLumRange;   // the map's 10th/90th percentile luminance
${NOISE}
const float PI = 3.14159265;

float nlum(float l) { return clamp((l - uLumRange.x) / max(0.02, uLumRange.y - uLumRange.x), 0.0, 1.0); }

// Land colours for a world that has seas: lowlands green, uplands olive and
// tan, peaks pale rock.
vec3 landRamp(float h) {
  vec3 low = vec3(0.16, 0.30, 0.12);
  vec3 mid = vec3(0.40, 0.42, 0.22);
  vec3 high = vec3(0.62, 0.55, 0.42);
  vec3 peak = vec3(0.70, 0.66, 0.58);
  return h < 0.4 ? mix(low, mid, h / 0.4) : h < 0.8 ? mix(mid, high, (h - 0.4) / 0.4) : mix(high, peak, (h - 0.8) / 0.2);
}

vec4 ringAt(vec2 p) {
  // p in planet radii, y down. Returns premultiplied colour and whether this
  // pixel is on the near (front) half of the ring.
  float cs = cos(-uRingGeom.w), sn = sin(-uRingGeom.w);
  vec2 q = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
  float rr = length(vec2(q.x, q.y / uRingGeom.z));
  float t = (rr - uRingGeom.x) / (uRingGeom.y - uRingGeom.x);
  if (t < 0.0 || t > 1.0) return vec4(0.0);
  vec4 s = texture(uRing, vec2(t, 0.5));
  float a = s.a * uRingOpacity * smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.96, t);
  vec3 c = saturate3(s.rgb * uRingTint * 1.25, 0.8);
  return vec4(c * a, a);
}

void main() {
  vec2 d = vUv - 0.5;
  float R = 0.38;
  if (uHasRing > 0.5) R = min(R, 0.47 / uRingGeom.y);
  vec2 p = d / R;                 // planet radii
  float r = length(p);
  vec3 L = normalize(vec3(uLight, 0.6));
  float aa = fwidth(r) * 1.2;

  // Atmosphere halo outside the disc, brighter on the lit side.
  vec4 color = vec4(0.0);
  if (uAtmo > 0.0) {
    float haloR = 0.5 / R;
    float lit = clamp(dot(normalize(vec3(p, 0.001)), L) * 0.7 + 0.45, 0.0, 1.0);
    float h = exp(-max(0.0, r - 1.0) * 9.0) * uAtmo * 0.75 * lit;
    h *= smoothstep(haloR, haloR * 0.86, r) * step(1.0, r + aa);
    color = vec4(uAtmoColor * h, h);
  }

  // Far half of the ring, behind the disc.
  vec4 ring = uHasRing > 0.5 ? ringAt(p) : vec4(0.0);
  float cs = cos(-uRingGeom.w), sn = sin(-uRingGeom.w);
  bool nearHalf = (p.x * sn + p.y * cs) > 0.0;
  if (uHasRing > 0.5 && !nearHalf) color = over(ring, color);

  // The disc.
  if (r < 1.0 + aa) {
    vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
    float ct = cos(uTilt), st = sin(uTilt);
    vec3 m = vec3(n.x * ct - n.y * st, n.x * st + n.y * ct, n.z);
    float lat = asin(clamp(-m.y, -1.0, 1.0));
    float lon = atan(m.x, m.z);
    vec2 uv = vec2(uLon + lon / (2.0 * PI) * uZoom, 0.5 - lat / PI * uZoom);
    vec3 src = texture(uMap, uv).rgb;
    float detail = nlum(luma(src));
    // Continent-scale shape: the same map, heavily blurred, plus the detail.
    float blurred = nlum(luma(textureLod(uMap, uv, 4.5).rgb));
    float height = mix(blurred, detail, 0.35);

    vec3 base = src;
    if (uOcean > 0.0) base = mix(landRamp(height), src, 0.25);
    if (uEmissive > 0.0) base = saturate3(src, 0.45) * 0.42;
    vec3 surf = saturate3(hueRotate(base, uHue), uSat) * uBright;

    float diffuse = dot(n, L);
    if (uOcean > 0.0) {
      float sea = smoothstep(uOcean + 0.025, uOcean - 0.025, height);
      vec3 depth = uOceanColor * (0.55 + 0.7 * height / max(uOcean, 0.01));
      vec3 h = normalize(L + vec3(0.0, 0.0, 1.0));
      float spec = pow(max(dot(n, h), 0.0), 40.0) * 0.6 * step(0.0, diffuse);
      surf = mix(surf, depth + spec, sea);
    }

    if (uCloud > 0.0) {
      vec2 cuv = vec2(fract(uLon * 3.7 + 0.37) + lon / (2.0 * PI), 0.5 - lat / PI);
      float c = texture(uClouds, cuv).r;
      float ca = smoothstep(0.75 - uCloud * 0.65, 1.0 - uCloud * 0.35, c);
      surf = mix(surf, vec3(0.97), ca);
    }

    float light = smoothstep(-0.12, 0.4, diffuse);
    vec3 lit = surf * mix(0.05, 1.12, light);

    if (uEmissive > 0.0) {
      // Molten seams: thin valleys where the map is darker than its
      // surroundings, plus a dimmer glow pooling in the darkest basins.
      float broad = nlum(luma(textureLod(uMap, uv, 3.5).rgb));
      float mid = nlum(luma(textureLod(uMap, uv, 1.5).rgb));
      float valley = clamp((broad - mid) * 4.0, 0.0, 1.0);
      float seams = smoothstep(0.3, 0.8, valley) * (0.6 + 0.4 * vnoise(uv * 90.0, 1.0));
      float depth = smoothstep(0.28, 0.0, blurred);
      float pools = depth * (0.45 + 0.55 * smoothstep(0.3, 0.9, vnoise(uv * 40.0, 2.0) * 0.5 + depth * 0.6));
      float cracks = clamp(max(seams, pools), 0.0, 1.0);
      vec3 glow = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.72, 0.28), smoothstep(0.5, 1.0, cracks));
      lit += glow * cracks * uEmissive * (1.5 - 0.5 * light);
    }

    if (uAtmo > 0.0) {
      float rim = pow(1.0 - n.z, 2.5) * uAtmo * smoothstep(-0.25, 0.3, diffuse);
      lit = mix(lit, uAtmoColor, clamp(rim, 0.0, 0.85));
    }

    float a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
    color = over(vec4(min(lit, vec3(1.0)) * a, a), color);
  }

  // Near half of the ring, in front of the disc.
  if (uHasRing > 0.5 && nearHalf) color = over(ring, color);
  outColor = color;
}`;
