import { wide } from './lettering.js';
import { clamp } from './math.js';
import type { Stage } from './types.js';

/** Where the page's own things leave room for a picture, in scene units. */
interface Gap {
  /** What is free along the top edge, between the name of the chapter and the buttons. */
  readonly left: number;
  readonly right: number;
  readonly top: number;
  /** Below the name, if that is a single line. */
  readonly under: number;
  /** Below the buttons. */
  readonly low: number;
  /** Where the arrows begin, if there are two pages at the most. */
  readonly turn: number;
}

/** The pixels are those of the page's style sheet. */
export const gap = ({ view, width, height, edge, bit, corner }: Stage, name: string): Gap => {
  const size = clamp(11 + height * 0.0068, 17, 23);
  // The letters it is set in cannot be measured here, but they are hardly wider than these.
  const long = Math.min(wide(name) * 1.1 * size, width - edge * 2 - 142);
  const [x, y] = [(px: number): number => (px - view.x) / view.k, (px: number): number => (px - view.y) / view.k];
  return { left: x(edge + long + 14), right: x(width - edge - bit * 3 - 32), top: y(edge), under: y(edge + size * 2 + 13), low: y(edge + bit + 16), turn: x(width - corner - bit * 2.6 - 75) };
};
