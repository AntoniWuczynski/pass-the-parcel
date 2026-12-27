import type { Chapter } from '../../content.js';
import { HEX, type InkName } from '../../ink.js';
import { clamp, TAU } from '../../math.js';
import { fillPoints } from '../../wrap.js';

type Stops = Extract<Extract<Chapter, { readonly kind: 'places' }>['pages'][number], { readonly view: 'route' }>['stops'];

const INKS: readonly InkName[] = ['raspberry', 'cornflower'];

const sin = (degrees: number): number => Math.sin((degrees * TAU) / 360);
const cos = (degrees: number): number => sin(degrees + 90);
/** Kilometres, the short way round. */
const between = (a: Stops[number], b: Stops[number]): number =>
  6371 * Math.acos(clamp(sin(a.lat) * sin(b.lat) + cos(a.lat) * cos(b.lat) * cos(b.lon - a.lon), -1, 1));

/** Wrapping paper with airmail stripes, one for every leg of the journey and as wide as that was long. */
export const airmail = (stops: Stops = []) => (c: CanvasRenderingContext2D, size: number): void => {
  // A town may follow itself, so even no way at all gets a stripe.
  const legs = stops.slice(1).map((stop, i) => Math.sqrt(Math.max(40, between(stops[i] ?? stop, stop))));
  const wide = legs.length ? legs : [1];
  // Twice over at least, so that the two colours still take turns at the seam.
  const round = 2 * Math.ceil(4 / wide.length);
  const stripes = Array.from({ length: round }, () => wide).flat();
  const gap = (stripes.reduce((a, b) => a + b, 0) / stripes.length) * 0.62;
  const unit = size / stripes.reduce((a, b) => a + b + gap, 0);
  let x = 0;
  stripes.forEach((stripe, i) => {
    c.fillStyle = HEX[INKS[i % 2] ?? 'raspberry'];
    const w = stripe * unit;
    // Slanted at 45 degrees, and once more for the other half of the tile.
    for (const from of [x, x - size]) fillPoints(c, [[from, size], [from + w, size], [from + w + size, 0], [from + size, 0]]);
    x += w + gap * unit;
  });
};
