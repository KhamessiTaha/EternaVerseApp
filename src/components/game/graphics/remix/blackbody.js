// Colour of a blackbody at `kelvin`, as [r,g,b] in 0..1 with the brightest
// channel at 1 (Tanner Helland's fit to the CIE data, good from 1000 K to
// 40000 K). Brightness is the shader's job; this only gives the hue.
const clamp255 = (v) => Math.min(255, Math.max(0, v));

export function blackbody(kelvin) {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
  const r = t <= 66 ? 255 : clamp255(329.698727446 * Math.pow(t - 60, -0.1332047592));
  const g = t <= 66
    ? clamp255(99.4708025861 * Math.log(t) - 161.1195681661)
    : clamp255(288.1221695283 * Math.pow(t - 60, -0.0755148492));
  const b = t >= 66 ? 255 : t <= 19 ? 0 : clamp255(138.5177312231 * Math.log(t - 10) - 305.0447927307);
  const max = Math.max(r, g, b);
  return [r / max, g / max, b / max];
}
