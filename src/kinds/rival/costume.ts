import { cut, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { smooth } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import { twos } from './parts.js';

/** Where the cat stands as a paper doll, in the units of its board. */
export const DOLL = { x: 372, y: 748, size: 1.3 } as const;

export type Garment = 'ears' | 'nose' | 'sign' | 'tail';

/** What a cat needs to pass for a donkey, and the little a donkey needs to pass for a cat. */
export class Costume {
  private readonly band: Shape;
  private readonly ear: Shape;
  private readonly inner: Shape;
  private readonly muzzle: Shape;
  private readonly nostril: Shape;
  private readonly string: Shape;
  private readonly rope: Shape;
  private readonly tuft: Shape;
  private readonly sheet: Shape;
  private readonly strap: Shape;
  private readonly point: Shape;
  private readonly tip: Shape;

  constructor(atlas: Atlas) {
    const poly = (list: string, res: number): Shape => cut(atlas, [pts(list)], res);
    this.band = poly('-74,26 -66,-2 -40,-20 0,-27 40,-20 67,-2 75,25 62,28 54,8 34,-4 0,-10 -34,-4 -54,8 -61,29', 130);
    this.ear = poly('-13,12 -24,-24 -23,-66 -4,-122 17,-70 21,-26 14,12', 130);
    this.inner = poly('-7,-6 -14,-30 -12,-62 -3,-94 9,-62 11,-28 7,-4', 90);
    this.muzzle = poly('-40,-20 -22,-33 20,-34 41,-19 44,4 32,28 12,39 -14,38 -34,27 -45,3', 130);
    this.nostril = poly('-5,-6 3,-8 7,0 3,8 -5,6 -8,0', 30);
    this.string = poly('0,-1.6 74,-1 74,1 0,1.6', 80);
    this.rope = poly('-7,-8 6,-9 10,40 22,84 12,88 -2,46', 100);
    this.tuft = poly('-9,-4 9,-6 24,26 12,22 16,52 2,34 -12,56 -11,28 -25,34', 80);
    this.sheet = poly('-54,-74 53,-77 57,72 -52,76', 130);
    this.strap = poly('-6,-34 6,-34 7,30 -7,30', 60);
    this.point = poly('-24,8 -20,-24 -4,-58 9,-80 21,-46 25,-12 22,10', 80);
    this.tip = poly('-11,2 -7,-22 4,-52 13,-26 14,0', 50);
  }

  /** The other way round: pointed ears on a band and a few whiskers, for a donkey seen from the front. */
  feline(paper: Paper, z: number): void {
    for (const side of [-1, 1] as const) {
      paper.put(this.point, side * 32, -8, { c: INK.aubergine, z, on: z - 3, r: side * 0.24, mirror: side < 0 });
      paper.put(this.tip, side * 32, -8, { c: INK.raspberry, z: z + 0.6, on: z, r: side * 0.24, mirror: side < 0 });
      for (const lean of [-0.2, 0.06, 0.32]) paper.put(this.string, side * 26, 108 + lean * 20, { c: INK.night, z, on: z - 3, r: side < 0 ? Math.PI - lean : lean, s: 0.8 });
    }
    paper.put(this.band, 0, 6, { c: INK.straw, z: z + 1.5, on: z - 1, s: 0.8 });
  }

  /** `slip` lets one ear down. */
  draw(paper: Paper, name: Garment, z: number, t: number, slip = 0): void {
    const cloth = (c: Look['c'], up = 0): Look => ({ c, z: z + up, on: up ? z : z - 3 });
    if (name === 'ears') {
      for (const side of [-1, 1] as const) {
        const lean = side * 0.3 + (side > 0 ? smooth(slip) * 1.95 : 0);
        paper.put(this.ear, side * 34, -10, { ...cloth(INK.cornflower), r: lean, mirror: side < 0 });
        paper.put(this.inner, side * 34, -10, { ...cloth(INK.pink, 0.6), r: lean, mirror: side < 0 });
      }
      paper.put(this.band, 0, 0, cloth(INK.straw, 1.5));
    } else if (name === 'nose') {
      for (const side of [-1, 1] as const) paper.put(this.string, side * 34, -6, { ...cloth(INK.white), r: side < 0 ? Math.PI + 0.12 : -0.12, s: 0.55 });
      paper.put(this.muzzle, 0, 0, cloth(INK.snow));
      for (const side of [-1, 1] as const) paper.put(this.nostril, side * 14, -6, { ...cloth(INK.night, 0.6), mirror: side < 0 });
    } else if (name === 'tail') {
      const wag = 0.42 + Math.sin(twos(t) * 1.7) * 0.07;
      paper.put(this.tuft, -Math.sin(wag) * 82 + 14, Math.cos(wag) * 82, { ...cloth(INK.night), r: wag - 0.1 });
      paper.put(this.rope, 0, 0, { ...cloth(INK.cornflower, 0.5), r: wag });
    } else {
      for (const side of [-1, 1] as const) paper.put(this.strap, side * 26, -92, { ...cloth(INK.straw), r: side * -0.16 });
      paper.put(this.sheet, 0, 0, { ...cloth(INK.white), c2: INK.cornflower, pattern: 'ruled', repeat: 25 });
      paper.rect(-34, 0, 1.8, 146, { c: INK.raspberry, z: z + 0.3, on: z, shade: 0, r: 0.01 });
    }
  }
}
