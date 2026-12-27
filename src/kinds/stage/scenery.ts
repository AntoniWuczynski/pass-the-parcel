import { cut, disc, star } from '../../cut.js';
import { INK } from '../../ink.js';
import { hash, lerp, mix3, wobble } from '../../math.js';
import type { Paper } from '../../paper.js';
import { scissors } from '../../scissors.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Stage } from '../../types.js';
import type { Air } from './light.js';

/** The scenery. The opening is 600 units high and its lower edge is y = 0. Everything is made wide enough for the widest stage and disappears behind the front of the house. */

/** Where the floor ends and the backcloth begins. */
export const HORIZON = -238;

interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** A rectangle by its middle. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Something to find. Whoever taps `at` starts it, and `Air.trick` runs from 0 to 1 while it lasts. */
interface Trick {
  readonly at: (a: Pick<Air, 'wide'>) => Spot;
  readonly sound: Parameters<Stage['sound']['hit']>[0];
  readonly lasts: number;
}

export interface Scenery {
  readonly trick: Trick;
  /** The backcloth and the floor. */
  back(p: Paper, a: Air): void;
  /** What lies between the back row and the middle row. */
  between?(p: Paper, a: Air): void;
  /** What lies between the middle row and the front row. */
  near?(p: Paper, a: Air): void;
  /** A painted flat at the side. 0 is the pair at the back and 1 the pair in front. */
  wing(p: Paper, a: Air, pair: 0 | 1, side: -1 | 1): void;
  /** What hangs down along the top. */
  border(p: Paper, a: Air): void;
  /** The sun, the moon or a lamp, whichever is up. */
  lamp(a: Air): Lamp;
}

export const curve = (atlas: Atlas, d: string, res: number, step = 16, seed = 1): Shape => cut(atlas, scissors(d, step, step * 0.04, seed), res);

/** Two threads up into the dark, for whatever hangs. */
export const strings = (p: Paper, a: Air, x: number, y: number, half: number, z: number): void => {
  const c = mix3(a.tone('aubergine'), INK.lilac, 0.25 + a.mood.night * 0.45);
  for (const side of half ? [-1, 1] : [0]) p.rect(x + side * half, (y - 620) / 2, 1.6, y + 620, { c, z, shade: 0.5 });
};

/** Where the sun is by day and in the evening, and where the moon is, as parts of the width. */
const SUN = [-0.17, 0.2] as const;
const MOON = 0.16;

export class Sky {
  private readonly band: Shape;
  private readonly clouds: readonly Shape[];
  private readonly rays: Shape;
  private readonly face: Shape;
  private readonly moon: Shape;
  private readonly star: Shape;

  constructor(atlas: Atlas) {
    this.band = curve(atlas, 'M -580 0 C -430 -30 -270 22 -80 -6 C 110 -34 300 24 580 -12 L 580 300 L -580 300 Z', 310, 34, 3);
    this.clouds = [
      'M -86 20 C -92 -4 -66 -12 -54 -8 C -48 -36 -10 -40 2 -18 C 18 -34 48 -26 46 -4 C 66 -12 88 2 82 20 Z',
      'M -64 16 C -72 -6 -44 -14 -34 -8 C -26 -34 14 -32 18 -8 C 36 -18 66 -4 60 16 Z',
      'M -100 14 C -96 -8 -66 -6 -58 -4 C -44 -26 -8 -26 2 -6 C 24 -22 52 -14 56 -2 C 76 -10 104 -2 100 14 Z',
    ].map((d, i) => curve(atlas, d, 150, 14, i + 5));
    this.rays = cut(atlas, [star(18, 62, 47, 0.03, 9)], 160);
    this.face = cut(atlas, [disc(40, 17, 0.02, 10)], 110);
    this.moon = curve(atlas, 'M 16 -50 C -26 -56 -50 -26 -48 4 C -46 38 -14 56 20 46 C -6 34 -18 14 -16 -6 C -14 -26 -2 -42 16 -50 Z', 140, 11, 11);
    this.star = cut(atlas, [star(4, 12, 3.6, 0.05, 12)], 44);
  }

  lamp({ wide, mood }: Air): Lamp {
    const night = mood.night > 0.5;
    return night ? { x: MOON * wide, y: lerp(-760, -462, mood.night), r: 54 } : { x: lerp(...SUN, mood.evening) * wide, y: lerp(-470, -372, mood.evening) + mood.night * 420, r: 58 };
  }

  draw(p: Paper, a: Air): void {
    const { wide, t, by, lean } = a;
    p.rect(0, -320, wide + 80, 640, { c: by(INK.sky, INK.lilac, INK.night), shade: 0 });
    p.put(this.band, 0, -418, { c: by(mix3(INK.sky, INK.white, 0.5), INK.pink, mix3(INK.night, INK.cornflower, 0.28)), z: 2, shade: 0.5 });
    p.put(this.band, 30, -334, { c: by(INK.white, INK.straw, mix3(INK.night, INK.cornflower, 0.5)), z: 4, on: 2, shade: 0.5, mirror: true });
    this.stars(p, a, 26, a.mood.night);
    this.lights(p, a);
    const c = by(INK.white, mix3(INK.pink, INK.white, 0.35), mix3(INK.petrol, INK.night, 0.35));
    [[-0.38, -442, 0.9, 1], [0.34, -506, 1.05, 0], [0.02, -404, 0.72, 2]].forEach(([fx = 0, cy = 0, s = 1, kind = 0], i) => {
      const shape = this.clouds[kind];
      const cx = fx * wide + wobble(t * 0.16, i) * 34 + lean * 5;
      strings(p, a, cx, cy - 10, 34 * s, 8);
      if (shape) p.put(shape, cx, cy, { c, z: 10 + i, s });
    });
  }

  /** `much` is how large they have grown. */
  stars(p: Paper, { t, wide, lean }: Air, n: number, much: number): void {
    if (much > 0.02) for (let i = 0; i < n; i++) {
      const s = (0.4 + hash(i, 3) * 0.6) * (hash(Math.floor(t * 2.4) + i * 7, 5) > 0.12 ? 1 : 0.55) * much;
      p.put(this.star, (hash(i, 1) - 0.5) * wide + lean * 2, -596 + hash(i, 2) * 260, { c: i % 4 ? INK.white : INK.straw, z: 3, s, r: hash(i, 4), shade: 0.4 });
    }
  }

  /** Both of them hang on threads, and only one is down at a time. */
  lights(p: Paper, a: Air): void {
    const { wide, t, by, mood, lean } = a;
    const x = lerp(...SUN, mood.evening) * wide;
    const y = lerp(-470, -372, mood.evening) + mood.night * 420;
    if (mood.night < 0.98) {
      const c = by(INK.marigold, INK.poppy, INK.poppy);
      strings(p, a, x + lean * 3, y - 30, 0, 5);
      p.put(this.rays, x + lean * 3, y, { c, z: 6, r: t * 0.06 });
      p.put(this.face, x + lean * 3, y, { c: mix3(c, INK.straw, 0.55), z: 8, on: 6 });
    }
    if (mood.night > 0.02) {
      const my = lerp(-760, -462, mood.night);
      strings(p, a, MOON * wide + lean * 3, my - 40, 0, 5);
      p.put(this.moon, MOON * wide + lean * 3, my, { c: INK.straw, z: 7, r: wobble(t * 0.5) * 0.05 });
    }
  }
}
