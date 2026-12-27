import type { Point } from '../../math.js';

/** Something stiff with its middle at `x`, lying on these points, touches two of them, one on either side. Points go from left to right, heights grow upwards. */
export const carried = (points: readonly Point[], x: number): readonly [Point, Point] => {
  const hull: Point[] = [];
  for (const p of points) {
    for (;;) {
      const [a, b] = [hull.at(-2), hull.at(-1)];
      if (!a || !b || (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0) break;
      hull.pop();
    }
    hull.push(p);
  }
  const at = Math.max(1, hull.findIndex((p) => p[0] > x));
  return [hull[at - 1] ?? [x, 0], hull[at] ?? [x + 1, 0]];
};
