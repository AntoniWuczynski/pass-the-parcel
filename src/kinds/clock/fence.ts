import { along, box, cut, disc, star } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { wide } from '../../lettering.js';
import { type Point, type RGB, hash, wobble } from '../../math.js';
import type { Shape } from '../../sdf.js';
import type { Rect, Stage } from '../../types.js';

const PICKET = 62;
/** The size of the figures on a tag. */
export const LETTERS = 34;
/** From the feet on the rail to the nail of the tag. */
const NAIL = 14;
/** How far below the feet a tag ends. */
export const hanging = (size: number, low = 0): number => NAIL + (88 + low) * size;

/** A garden fence with tags hanging from it, and what goes up and down in the sky behind. */
export class Fence {
  private readonly picket: Shape;
  private readonly label: Shape;
  private readonly disc: Shape;
  private readonly rays: Shape;
  private readonly crescent: Shape;
  private readonly spark: Shape;

  constructor(private readonly stage: Stage) {
    const { atlas } = stage;
    this.picket = cut(atlas, [box(PICKET - 8, 330, 2, 3), [[0, -96], [13, -74], [0, -50], [-13, -74]]], 220);
    this.label = cut(atlas, [[[-67, -14], [-56, -26], [58, -25], [68, -13], [66, 26], [-65, 27]], disc(4, 6, 0.05, 4).map(([x, y]): Point => [x, y - 16])], 100);
    this.disc = cut(atlas, [disc(100, 17, 0.025, 5)], 150);
    this.rays = cut(atlas, [star(20, 132, 108, 0.03, 6)], 260);
    this.crescent = cut(atlas, along('M 10 -50 C -30 -46 -54 -18 -48 14 C -42 44 -10 58 22 46 C -2 38 -16 20 -16 -4 C -16 -24 -8 -40 10 -50 Z', 11, 0.6, 7), 130);
    this.spark = cut(atlas, [star(5, 13, 5.5, 0.06, 8)], 40);
  }

  /** The beam they stand on. `y` is where the feet go. */
  rail(y: number, from: number, to: number, c: InkName, seed = 3): void {
    if (to > from) this.stage.paper.rect((from + to) / 2, y + 12, to - from, 28, { c: INK[c], z: 4, on: 1, off: 2, seed });
  }

  /** The boards under it. `ink` says what colour the paint has at a place. */
  boards(y: number, from: number, to: number, ink: (x: number) => InkName): void {
    const n = Math.ceil((to - from) / PICKET);
    for (let i = 0; i < n; i++) {
      const x = from + (i + 0.5) * PICKET;
      this.stage.paper.put(this.picket, x, y + 186 + hash(i, 4) * 9, { c: INK[ink(x)], z: 2, r: (hash(i, 5) - 0.5) * 0.02, seed: i });
    }
  }

  /** `y` is where the feet go, as for the rail. `low` makes the string longer. */
  tag(text: string, x: number, y: number, size: number, c: InkName, t: number, seed: number, low = 0): void {
    const { stage } = this;
    const { paper } = stage;
    const swing = wobble(t * 0.8, seed) * 0.05 + (hash(seed, 9) - 0.5) * 0.08;
    const letters = Math.min(LETTERS, 118 / wide(text, false));
    paper.push(x, y + NAIL, swing, size);
    paper.rect(0, 20 + low / 2, 3, 44 + low, { c: INK.white, z: 4.4, on: 3.4 });
    paper.put(this.label, 0, 56 + low, { c: INK[c], z: 5, on: 2 });
    stage.write(text, 0, 64 + low + letters * 0.35, letters, { c: INK.aubergine, z: 5.4, on: 5 }, { align: 'middle' });
    paper.pop();
  }

  sun(x: number, y: number, size: number, t: number, z: number, edge: RGB = INK.straw): void {
    const { paper } = this.stage;
    paper.push(x, y, Math.sin(t * 0.05) * 0.1, size);
    paper.put(this.rays, 0, 0, { c: edge, z, on: z - 1 });
    paper.put(this.disc, 0, 0, { c: INK.marigold, z: z + 2, on: z });
    paper.pop();
  }

  moon(x: number, y: number, size: number, t: number, z: number): void {
    this.stage.paper.put(this.crescent, x, y, { c: INK.straw, z, on: z - 2, r: 0.3 + wobble(t * 0.3) * 0.035, s: size });
  }

  /** Each star has a strip of the sky to itself, so that no two of them collide. */
  stars({ x, y, w, h }: Rect, n: number, t: number, z: number, seed = 0): void {
    for (let i = 0; i < n; i++)
      this.stage.paper.put(this.spark, x + (w * (i + 0.2 + 0.6 * hash(i, 41 + seed))) / n, y + h * hash(i, 42 + seed), { c: i % 3 ? INK.white : INK.lilac, z, on: z - 1, r: hash(i, 43) * 3 + wobble(t * 0.5, i) * 0.12, s: 0.6 + hash(i, 44) * 0.7 });
  }
}
