// Shared GLSL for the bake programs. One full-screen triangle with no vertex
// buffer; vUv is 0..1 with y pointing DOWN (texture space, like the canvas
// and the look generators). Fragment shaders output premultiplied alpha.

export const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Seeded value noise and colour helpers, pasted into each fragment shader.
export const NOISE = `
float hash(vec2 p, float seed) {
  return fract(sin(dot(p, vec2(127.1, 311.7)) + seed * 13.17) * 43758.5453);
}
float vnoise(vec2 p, float seed) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i, seed), hash(i + vec2(1.0, 0.0), seed), f.x),
             mix(hash(i + vec2(0.0, 1.0), seed), hash(i + vec2(1.0, 1.0), seed), f.x), f.y);
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
// Rotate hue by \`a\` radians in YIQ space (cheap, keeps luminance).
vec3 hueRotate(vec3 c, float a) {
  mat3 toYiq = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  mat3 toRgb = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 yiq = toYiq * c;
  float cs = cos(a), sn = sin(a);
  yiq.yz = vec2(yiq.y * cs - yiq.z * sn, yiq.y * sn + yiq.z * cs);
  return toRgb * yiq;
}
vec3 saturate3(vec3 c, float s) { return mix(vec3(luma(c)), c, s); }
// Premultiplied "a over b".
vec4 over(vec4 a, vec4 b) { return a + b * (1.0 - a.a); }
`;
