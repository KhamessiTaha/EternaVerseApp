// A star: limb-darkened, granulated disc (radius 0.1 of the canvas, like the
// static star's core), an off-centre corona that dies before the edge, and two
// crossed diffraction spikes. Alpha follows brightness so it sits on any
// background without a box.
import { NOISE } from "./common.js";

export const STAR_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec3 uColor;
uniform float uLimb;
uniform float uSeed;
uniform float uCorona;
uniform float uCoronaSkew;
uniform float uSpikeLength;
uniform float uSpikeAngle;
${NOISE}
const float R = 0.1;

float spike(vec2 q) {
  float along = abs(q.x);
  float width = 0.0035 + 0.006 * max(0.0, 1.0 - along / (R * 2.0));
  float fall = clamp(1.0 - along / uSpikeLength, 0.0, 1.0);
  return exp(-(q.y * q.y) / (width * width)) * fall * fall;
}

void main() {
  vec2 d = vUv - 0.5;
  float r = length(d);
  float edgeFade = smoothstep(0.5, 0.38, r);

  // Disc.
  float x = clamp(r / R, 0.0, 1.0);
  float mu = sqrt(max(0.0, 1.0 - x * x));
  float gran = vnoise(d / R * 7.0, uSeed) * 0.6 + vnoise(d / R * 16.0, uSeed + 3.1) * 0.4;
  float limb = 1.0 - uLimb * (1.0 - mu);
  vec3 surface = mix(uColor, vec3(1.0), 0.6 * mu) * limb * (0.82 + 0.3 * gran);
  float disc = 1.0 - smoothstep(R - fwidth(r) * 1.5, R, r);

  // Corona, pushed out on one side.
  float ang = atan(d.y, d.x);
  float skew = 1.0 + uCoronaSkew * cos(ang - uSpikeAngle * 2.0 + 1.3)
             + 0.18 * (vnoise(vec2(ang * 2.5, 0.0), uSeed + 7.0) - 0.5);
  float rr = max(0.0, r - R) / max(0.2, skew);
  float corona = uCorona * (0.55 * exp(-rr * 22.0) + 0.22 * exp(-rr * 7.0)) * edgeFade;

  // Diffraction spikes.
  float cs = cos(uSpikeAngle), sn = sin(uSpikeAngle);
  vec2 q = vec2(d.x * cs + d.y * sn, -d.x * sn + d.y * cs);
  float spikes = (spike(q) + spike(q.yx)) * 0.9 * edgeFade;

  vec3 glow = mix(uColor, vec3(1.0), 0.25) * (corona + spikes);
  vec4 glowP = vec4(min(glow, vec3(1.0)), clamp(max(glow.r, max(glow.g, glow.b)), 0.0, 1.0));
  vec4 discP = vec4(min(surface, vec3(1.0)), 1.0) * disc;
  outColor = over(discP, glowP);
}`;
