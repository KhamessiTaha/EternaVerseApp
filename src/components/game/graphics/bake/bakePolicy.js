// Which objects get a baked look, at what size, under which texture key, and
// how to rescale an image so the swap keeps its on-screen size.
import { galaxyMorph } from "../remix/galaxyLook.js";

const SIZES = { high: 256, medium: 128 };

/** "planet" | "star" | "galaxy", or null to keep the static texture. */
export function bakeFamily(descriptor, quality) {
  if (!descriptor || !SIZES[quality]) return null;
  if (descriptor.category === "planet") return "planet";
  if (descriptor.category === "star") return "star";
  if (descriptor.category === "galaxy" && galaxyMorph(descriptor)) return "galaxy";
  return null;
}

export const bakeSize = (quality) => SIZES[quality] ?? SIZES.medium;

/** Galaxies are graded by cosmic era, so the phase is part of their key. */
export function bakeKey(descriptor, family, size, phaseKey) {
  const base = `bake:${family}:${descriptor.id}:${size}`;
  return family === "galaxy" ? `${base}:${phaseKey}` : base;
}

/** The scale that keeps a texture of `toWidth` as big on screen as `fromWidth` was. */
export const scaleForTexture = (scale, fromWidth, toWidth) => (scale * fromWidth) / toWidth;
