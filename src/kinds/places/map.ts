import { type Outline, boundsOf, cut } from '../../cut.js';
import type { InkName } from '../../ink.js';
import { type Point, clamp } from '../../math.js';
import type { Atlas, Bounds, Shape } from '../../sdf.js';
import type { Rect } from '../../types.js';
import { LAND } from './land.js';

/** The world as sailors draw it: degrees to the east, and degrees to the south, stretched towards the poles so that every angle is true. */

const ROUND = 360;
/** Kilometres in one degree at the equator. */
const DEGREE = 111.2;
/** Pieces of land that get a sheet of their own. The small islands share one. */
const OWN = 8;

export const south = (lat: number): number => (-Math.log(Math.tan(Math.PI / 4 + (clamp(lat, -84, 84) * Math.PI) / 360)) * 180) / Math.PI;
/** How much of the ground one degree of the map covers at this height, in kilometres. */
export const reach = (y: number): number => DEGREE / Math.cosh((y * Math.PI) / 180);
export const latitude = (y: number): number => (360 / Math.PI) * Math.atan(Math.exp((-y * Math.PI) / 180)) - 90;

interface Coast {
  readonly ring: Outline;
  readonly box: Bounds;
}

let known: readonly Coast[] = [];
/** Every coast, biggest land first. */
const coasts = (): readonly Coast[] => {
  if (!known.length) known = LAND.trim().split('\n').map((line) => {
    let [x, y] = [0, 0];
    const ring = line.split(' ').map((step): Point => {
      const [dx = 0, dy = 0] = step.split(',').map(Number);
      [x, y] = [x + dx, y + dy];
      return [x / 20, south(y / 20)];
    });
    return { ring, box: boundsOf([ring]) };
  });
  return known;
};

/** What is left of an outline inside a box. */
const within = (outline: Outline, { x, y, w, h }: Bounds): Outline => {
  const edges: readonly (readonly [axis: 0 | 1, at: number, way: 1 | -1])[] = [[0, x, 1], [0, x + w, -1], [1, y, 1], [1, y + h, -1]];
  return edges.reduce<Outline>((ring, [axis, at, way]) => {
    const inside = (p: Point): boolean => (p[axis] - at) * way >= 0;
    return ring.flatMap((p, i): Point[] => {
      const before = ring[(i || ring.length) - 1] ?? p;
      if (inside(p) === inside(before)) return inside(p) ? [p] : [];
      const t = (at - before[axis]) / (p[axis] - before[axis]);
      const crossing: Point = [before[0] + (p[0] - before[0]) * t, before[1] + (p[1] - before[1]) * t];
      return inside(p) ? [crossing, p] : [crossing];
    });
  }, outline);
};

const size = (ring: Outline): number => Math.abs(ring.reduce((sum, [x, y], i) => {
  const [px, py] = ring[(i || ring.length) - 1] ?? [x, y];
  return sum + px * y - x * py;
}, 0)) / 2;

const holds = (ring: Outline, x: number, y: number): boolean => {
  let inside = false;
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i || ring.length) - 1] ?? [ax, ay];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  });
  return inside;
};

interface Land {
  readonly shape: Shape;
  readonly ink: InkName;
}

const INKS: readonly InkName[] = ['marigold', 'leaf', 'straw', 'mint', 'pink', 'lilac'];

interface Left {
  readonly ring: Outline;
  /** Which coast it was cut from. */
  readonly of: number;
}

/** The coasts inside a box, the world going round and round. */
const around = (box: Bounds): Left[] =>
  [-2, -1, 0, 1, 2].flatMap((turn) => coasts().flatMap(({ ring, box: { x, y, w, h } }, of) => {
    const by = turn * ROUND;
    if (x + by > box.x + box.w || x + w + by < box.x || y > box.y + box.h || y + h < box.y) return [];
    const left = within(by ? ring.map(([px, py]): Point => [px + by, py]) : ring, box);
    return left.length > 2 ? [{ ring: left, of }] : [];
  }));

/** How much of a box is sea, from 0 to 1. */
export const seaIn = (box: Bounds): number => {
  const rings = around(box);
  const n = 20;
  const dry = Array.from({ length: n * n }, (_, i) => rings.some(({ ring }) => holds(ring, box.x + ((i % n) + 0.5) * (box.w / n), box.y + (Math.floor(i / n) + 0.5) * (box.h / n)))).filter(Boolean).length;
  return 1 - dry / (n * n);
};

/** The part of the world a journey needs. */
export class World {
  private readonly rings: readonly Outline[];
  readonly lands: readonly Land[];

  /** Takes the scissors to everything inside a box. `res` is how many texels its longer side gets. */
  constructor(atlas: Atlas, readonly box: Bounds, res: number) {
    const left = around(box).map((one) => ({ ...one, area: size(one.ring) })).sort((a, b) => b.area - a.area);
    this.rings = left.map(({ ring }) => ring);
    const fine = res / Math.max(box.w, box.h);
    const shaped = (rings: readonly Outline[]): Shape => {
      const { w, h } = boundsOf(rings);
      return cut(atlas, rings, Math.max(24, Math.max(w, h) * fine));
    };
    // The same land has the same colour, however many times the world goes round.
    const seen = [...new Set(left.map(({ of }) => of))];
    const rest = this.rings.slice(OWN);
    this.lands = [
      ...left.slice(0, OWN).map(({ ring, of }): Land => ({ shape: shaped([ring]), ink: INKS[seen.indexOf(of)] ?? 'leaf' })),
      ...(rest.length ? [{ shape: shaped(rest), ink: 'leaf' } as const] : []),
    ];
  }

  covers({ x, y, w, h }: Rect): boolean {
    const { box } = this;
    return x >= box.x && y >= box.y && x + w <= box.x + box.w && y + h <= box.y + box.h;
  }

  dry(x: number, y: number): boolean {
    return this.rings.some((ring) => holds(ring, x, y));
  }

  /** How far it is from a point to the nearest coast, in degrees of the map. */
  coast(x: number, y: number): number {
    let best = Number.POSITIVE_INFINITY;
    for (const ring of this.rings)
      ring.forEach(([bx, by], i) => {
        const [ax, ay] = ring[(i || ring.length) - 1] ?? [bx, by];
        const [dx, dy] = [bx - ax, by - ay];
        const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
        best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
      });
    return best;
  }
}
