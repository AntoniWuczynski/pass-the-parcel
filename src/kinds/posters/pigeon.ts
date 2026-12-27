import { along, cut, disc, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import type { RGB } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';

/** Unimpressed. A hundred units tall, facing right, feet at (0, 0). */
export class Pigeon {
  private readonly body: Shape;
  private readonly head: Shape;
  private readonly wing: Shape;
  private readonly bar: Shape;
  private readonly bib: Shape;
  private readonly beak: Shape;
  private readonly eye: Shape;
  private readonly leg: Shape;

  constructor(atlas: Atlas) {
    const curve = (d: string, seed: number, res: number): Shape => cut(atlas, along(d, 8, 0.5, seed), res);
    this.body = curve('M -34 -66 C -46 -48 -42 -22 -18 -14 C 6 -8 32 -16 50 -26 L 92 -20 L 90 -34 L 58 -46 C 40 -64 8 -78 -10 -82 C -22 -84 -30 -76 -34 -66 Z', 1, 130);
    this.bib = curve('M -34 -66 C -46 -48 -42 -30 -30 -22 C -14 -34 -8 -56 -10 -82 C -22 -84 -30 -76 -34 -66 Z', 2, 70);
    this.wing = curve('M -8 -62 C 14 -70 44 -54 78 -32 C 54 -20 20 -20 2 -32 C -10 -40 -14 -54 -8 -62 Z', 3, 100);
    this.bar = cut(atlas, [pts('-3,-13 4,-12 2,13 -4,12')], 30);
    this.head = curve('M -14 14 C -20 0 -24 -20 -12 -28 C 0 -35 14 -26 14 -12 C 15 0 13 10 16 18 Z', 4, 60);
    this.beak = cut(atlas, [pts('0,-5 -17,0 -1,5')], 24);
    this.eye = cut(atlas, [disc(4, 7, 0.06, 5)], 20);
    this.leg = cut(atlas, [pts('-2,-18 2,-18 2,-3 8,1 -11,1 -2,-3')], 30);
  }

  /** `up` is how far it has thrown its head back. */
  draw(paper: Paper, x: number, y: number, size: number, up: number, flip: boolean, z = 4): void {
    const m = flip ? 1 : -1;
    const put = (shape: Shape, px: number, py: number, c: RGB, over: number, turn = 0, s = 1): void =>
      paper.put(shape, px * m, py, { c, z: z + over, on: over ? z + over - 1 : 0, r: turn * m, mirror: !flip, s });
    paper.push(x, y, 0, size / 100);
    for (const lx of [-6, 14]) put(this.leg, lx, 0, INK.raspberry, 0);
    put(this.body, 0, 0, INK.lilac, 0);
    put(this.bib, 0, 0, INK.cornflower, 1);
    put(this.wing, 0, 0, INK.snow, 2);
    for (const bx of [22, 38]) put(this.bar, bx, -43 + bx * 0.16, INK.aubergine, 3, 0.5);
    paper.push(-20 * m, -78, up * m);
    put(this.beak, -14, -14, INK.marigold, 1);
    put(this.head, 0, 0, INK.cornflower, 2);
    put(this.eye, -7, -17, INK.straw, 3);
    put(this.eye, -8, -17, INK.aubergine, 4, 0, 0.5);
    paper.pop();
    paper.pop();
  }
}
