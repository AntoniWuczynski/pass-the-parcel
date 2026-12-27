import { INK, type InkName } from './ink.js';

/** Which inks go together, by how different they look and not by their numbers. */

const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const eye = (ink: InkName): readonly [number, number, number] => {
  const [r = 0, g = 0, b = 0] = INK[ink].map(linear);
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.026 * l + 0.7828 * m - 0.8088 * s];
};
/** How different two inks look, 0 for the same and about 0.8 for night on white. */
export const apart = (a: InkName, b: InkName): number => {
  const [p, q] = [eye(a), eye(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
/** From 0 for black to 1 for white. */
export const light = (ink: InkName): number => eye(ink)[0];
/** How well letters of one ink can be read on another. */
export const legible = (a: InkName, b: InkName): number => Math.abs(light(a) - light(b));

export const dark = (ink: InkName): boolean => light(ink) < 0.45;
/** Whichever of these inks can be read best on that one. The first will do if it is good enough. */
export const clearest = (on: InkName, ...inks: readonly [InkName, ...InkName[]]): InkName =>
  inks.find((ink) => legible(ink, on) > 0.42) ?? inks.reduce((a, b) => (legible(b, on) > legible(a, on) ? b : a));

/** The first of these inks that stands out against that one. */
export const distinct = (from: InkName, ...inks: readonly [InkName, ...InkName[]]): InkName => inks.find((ink) => apart(ink, from) > 0.13) ?? inks[0];

/** Whether two inks run into each other. The dark ones do so much sooner. */
export const alike = (a: InkName, b: InkName): boolean => apart(a, b) < (dark(a) && dark(b) ? 0.23 : 0.12);
