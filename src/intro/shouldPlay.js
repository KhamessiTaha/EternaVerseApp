// src/intro/shouldPlay.js - whether the launch intro plays, and how loud.
import { DEFAULT_SETTINGS } from "../components/game/settings.js";

/**
 * The intro is the desktop edition's: every launch, unless the player turned
 * it off. Never in a browser, and never in the shell's smoke run.
 */
export const shouldPlayIntro = ({ desktop, settings }) =>
  !!desktop?.offline && !desktop?.smoke && settings?.launchIntro !== false;

/**
 * The intro's loudness as a multiple of the approved mix: master × music,
 * normalised so the default settings give exactly that mix. Capped so the
 * loudest settings can't clip.
 */
export function introGain(settings) {
  const master = settings?.masterVolume ?? DEFAULT_SETTINGS.masterVolume;
  const music = settings?.musicVolume ?? DEFAULT_SETTINGS.musicVolume;
  const g = (master * music) / (DEFAULT_SETTINGS.masterVolume * DEFAULT_SETTINGS.musicVolume);
  return Math.max(0, Math.min(1.5, g));
}
