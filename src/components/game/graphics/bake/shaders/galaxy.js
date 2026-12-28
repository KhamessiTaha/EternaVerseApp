// A galaxy: a real photo, mirrored and swirled (arms wound tighter or looser),
// optionally blended with a second photo through an angular mask, graded by
// era temperature and saturation, with a core boost and pink star-forming
// knots. Alpha is the same luminance key and radial fade the static custom
// galaxies get in TextureFactory._processCustom.
import { NOISE } from "./common.js";

export const GALAXY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uPhoto;
uniform sampler2D uPhoto2;
uniform float uHas2;
uniform float uBlend;
uniform float uBlendAngle;
uniform float uMirror;
uniform float uSwirl;
uniform float uTemp;
uniform float uSat;
uniform float uCore;
uniform float uKnots;
uniform float uSeed;
${NOISE}

vec2 polar(float r, float th) { return 0.5 + 0.5 * r * vec2(cos(th), sin(th)); }

void main() {
  vec2 d = vUv - 0.5;
  if (uMirror > 0.5) d.x = -d.x;
  float r = length(d) * 2.0;
  float th = atan(d.y, d.x);
  float wound = th + uSwirl * (1.0 - min(r, 1.0));
  vec3 c = texture(uPhoto, polar(r, wound)).rgb;

  if (uHas2 > 0.5) {
    vec3 c2 = texture(uPhoto2, polar(r, wound + uBlendAngle)).rgb;
    float w = uBlend * smoothstep(-0.2, 0.7, cos(th - uBlendAngle)) * smoothstep(0.04, 0.25, r);
    c = mix(c, max(c, c2), w);
  }

  // Era grade: negative is younger and bluer, positive older and redder.
  vec3 cool = vec3(0.82, 0.95, 1.25);
  vec3 warm = vec3(1.22, 0.96, 0.74);
  c *= mix(vec3(1.0), uTemp < 0.0 ? cool : warm, abs(uTemp));
  c = saturate3(c, uSat);
  c *= 1.0 + (uCore - 1.0) * exp(-r * r * 60.0);

  float l = luma(c);
  float n = vnoise(polar(r, wound) * 46.0, uSeed) * 0.7 + vnoise(polar(r, wound) * 97.0, uSeed + 5.0) * 0.3;
  float knots = smoothstep(0.62, 0.86, n) * smoothstep(0.12, 0.35, l) * smoothstep(0.12, 0.3, r) * uKnots;
  c += vec3(1.0, 0.36, 0.62) * knots * 0.45;

  c = clamp(c, 0.0, 1.0);
  float a = clamp((luma(c) * 255.0 - 16.0) * 1.9 / 255.0, 0.0, 1.0);
  // The static radial fade starts at 0.43; a swirled photo can drag its square
  // frame edge inward, so the bake fades from 0.3 instead.
  a *= smoothstep(0.5, 0.3, length(d));
  outColor = vec4(c * a, a);
}`;
