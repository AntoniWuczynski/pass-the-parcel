import { type Outline, along, cut, move, pts, star, strip, together } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { type RGB, TAU, hash, lerp, mix3, rng } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import { type Stone, type Weather, putStone } from './stones.js';

/** What stands about in a graveyard besides the stones: candles, flowers, birches. */

/** One long petal with a blunt tip, pointing up from (0, 0). */
export const petal = (length: number, w: number, seed: number): Outline => {
  const h = (n: number): number => (hash(seed, n) - 0.5) * w * 0.3;
  return [[-w * 0.16, 0], [-w * 0.5, -length * 0.62 + h(1)], [-w * 0.34 + h(2), -length * 0.93], [h(3), -length], [w * 0.36 + h(4), -length * 0.92], [w * 0.5, -length * 0.6 + h(5)], [w * 0.16, 0]];
};

const wheel = (n: number, length: number, w: number, seed: number): readonly Outline[] =>
  Array.from({ length: n }, (_, i) => move(petal(length * (0.9 + hash(i, seed) * 0.16), w, i + seed), 0, 0, 1, ((i + (hash(i, seed + 1) - 0.5) * 0.3) / n) * TAU));

const growBirch = (): { readonly trunk: Outline; readonly marks: readonly Outline[]; readonly boughs: readonly Outline[] } => {
  const r = rng(23);
  const twigs: Outline[] = [];
  // A branch climbs, tires, and lets its ends hang.
  const grow = (x: number, y: number, side: number, up: number, long: number, w: number, tire: number, deep: number): void => {
    const line: [number, number, number][] = [[x, y, w]];
    const steps = 7;
    let [px, py, a] = [x, y, up];
    for (let k = 1; k <= steps; k++) {
      px += Math.cos(a) * side * (long / steps);
      py -= Math.sin(a) * (long / steps);
      a -= tire * (0.5 + r()) * (0.4 + k / steps);
      line.push([px, py, lerp(w, 3.2, k / steps)]);
      if (deep > 0 && k > 1) grow(px, py, r() < 0.28 ? -side : side, a * 0.4 + r() * 0.5, long * (0.26 + r() * 0.36), w * 0.42, tire * 2 + 0.16 * r(), deep - 1);
    }
    twigs.push(strip(line));
  };
  for (let i = 0; i < 11; i++) grow(0, -270 - i * 58 - r() * 26, i % 2 ? 1 : -1, 0.95 + r() * 0.3, (310 - i * 15) * (0.75 + r() * 0.4), 13 - i * 0.7, 0.13, 1);
  return {
    trunk: strip([[0, 20, 46], [4, -120, 41], [-5, -270, 36], [6, -430, 30], [0, -580, 23], [10, -730, 15], [6, -870, 7], [14, -960, 2]]),
    boughs: twigs,
    marks: Array.from({ length: 27 }, (_, i): Outline => {
      const y = -22 - i * 30 - hash(i, 3) * 16;
      const w = lerp(44, 6, -y / 880);
      const side = hash(i, 4) > 0.5 ? 1 : -1;
      const long = w * (0.35 + hash(i, 5) * 0.5);
      const thick = 3 + hash(i, 6) * 7 * (1 + y / 1100);
      const x = side * w * 0.42;
      return [[x, y - thick], [x - side * long * 0.5, y - thick * 0.4], [x - side * long, y + 1], [x - side * long * 0.45, y + thick * 0.5], [x, y + thick * 0.7]];
    }),
  };
};

const GLASS: readonly InkName[] = ['poppy', 'raspberry', 'marigold', 'poppy', 'leaf', 'raspberry'];
const glassOf = (seed: number): RGB => INK[GLASS[seed % GLASS.length] ?? 'poppy'];
const AMBER = mix3(INK.poppy, INK.marigold, 0.45);

export const flicker = (t: number, seed: number): number =>
  1 + 0.1 * Math.sin(t * (1.3 + hash(seed, 1) * 0.9) + seed * 5) + 0.07 * Math.sin(t * (3.1 + hash(seed, 2) * 1.7) + seed * 2.3) - 0.08 * Math.max(0, Math.sin(t * (0.43 + hash(seed, 3) * 0.3) + seed)) ** 8;

export class Yard {
  private readonly blooms: readonly [Shape, Shape];
  private readonly heart: Shape;
  private readonly slab: Shape;
  private readonly jars: readonly [Shape, Shape];
  private readonly roofs: readonly [Shape, Shape];
  private readonly foot: Shape;
  private readonly flame: Shape;
  private readonly core: Shape;
  private readonly pot: Shape;
  private readonly rim: Shape;
  private readonly leaves: Shape;
  private readonly trunk: Shape;
  private readonly marks: Shape;
  private readonly boughs: Shape;
  private readonly level: Shape;

  constructor(atlas: Atlas) {
    const birch = growBirch();
    // The tall ones next to each other, so that they waste less of the atlas.
    this.boughs = together(atlas, birch.boughs, 560);
    this.trunk = cut(atlas, [birch.trunk], 400);
    this.marks = cut(atlas, birch.marks, 400);
    this.level = cut(atlas, [pts('-2300,900 -1900,640 -1500,510 -1150,412 -800,338 -300,300 100,306 500,292 900,336 1250,440 1500,900 1500,2600 -1500,2600')], 320);
    this.blooms = [together(atlas, wheel(17, 26, 9, 3), 90), together(atlas, wheel(13, 26, 11, 8), 90)];
    this.heart = cut(atlas, [star(7, 7, 4, 0.1, 2)], 30);
    this.slab = cut(atlas, [pts('-74,-3 73,-2 90,34 -89,35')], 180);
    this.jars = [
      cut(atlas, [pts('-13,-5 -18,-18 -18,-36 -12,-47 12,-48 18,-37 17,-18 13,-5')], 90),
      cut(atlas, [pts('-10,-5 -13,-22 -15,-54 -11,-62 11,-62 15,-55 13,-22 10,-5')], 90),
    ];
    this.roofs = [
      cut(atlas, [pts('-17,-45 -13,-55 -5,-61 -4,-67 4,-67 5,-61 13,-55 17,-46')], 60),
      cut(atlas, [pts('-15,-60 -16,-66 -5,-78 0,-84 5,-78 16,-66 15,-60')], 60),
    ];
    this.foot = cut(atlas, [pts('-15,1 -13,-8 13,-8 15,1')], 40);
    this.flame = cut(atlas, along('M 0 -13 C 2 -6 6 -2 5 4 C 4 9 -4 9 -5 4 C -6 -1 -1 -5 0 -13 Z', 4, 0.2, 2), 44);
    this.core = cut(atlas, along('M 0 -5 C 1 -1 3 1 2 4 C 1 7 -2 7 -3 4 C -3 1 -1 -1 0 -5 Z', 3, 0.1, 2), 30);
    this.pot = cut(atlas, [pts('-14,1 -20,-26 20,-27 15,1')], 60);
    this.rim = cut(atlas, [pts('-23,-23 -23,-32 23,-33 22,-24')], 60);
    this.leaves = cut(atlas, [star(11, 40, 21, 0.16, 5)], 90);
  }

  birch(paper: Paper, x: number, y: number, s: number, look: { readonly bark: RGB; readonly ink: RGB; readonly twig: RGB; readonly z: number; readonly mirror?: boolean; readonly r?: number }): void {
    const how: Look = { z: look.z, s, r: look.r ?? 0, mirror: look.mirror ?? false };
    paper.put(this.boughs, x, y, { ...how, c: look.twig, shade: 0.5 });
    paper.put(this.trunk, x, y, { ...how, c: look.bark });
    paper.put(this.marks, x, y, { ...how, c: look.ink, shade: 0 });
  }

  /** The ground of a page, highest around (0, 300), and reaching down to `bottom` whatever the size. */
  ground(paper: Paper, bottom: number, c: RGB, z: number): void {
    const s = Math.max(1, (bottom - 300) / 2250);
    paper.put(this.level, 0, 300 - 300 * s, { c, z, s });
  }

  stone(paper: Paper, stone: Stone, x: number, y: number, s: number, ink: RGB, warm: number, weather?: Weather): void {
    putStone(paper, stone, this.slab, x, y, s, ink, warm, weather);
  }

  /** Coloured glass, a tin roof, and a flame if somebody came. */
  candle(paper: Paper, x: number, y: number, s: number, seed: number, lit: number, flick: number, dim = 0.42, dusk = INK.night): void {
    const tall = seed % 2;
    const glass = glassOf(seed);
    const tin = mix3(mix3(INK.straw, dusk, 0.35 + dim * 0.6), INK.marigold, lit * 0.6);
    const seat = tall ? -26 : -20;
    paper.push(x, y, 0, s);
    paper.put(this.jars[tall ? 1 : 0], 0, 0, { c: mix3(mix3(glass, dusk, dim), mix3(glass, INK.marigold, 0.14), lit), z: 5 });
    if (lit > 0.01) {
      paper.glow(0, seat, 19 + tall * 3, INK.marigold, 0.5 * lit * flick);
      paper.put(this.flame, 0, seat, { c: INK.straw, z: 5, shade: 0, s: (1.25 + tall * 0.2) * lit * flick, r: (flick - 1) * 0.9 });
      paper.put(this.core, 0, seat + 2, { c: INK.white, z: 5, shade: 0, s: 1.2 * lit });
    }
    paper.put(this.roofs[tall ? 1 : 0], 0, 0, { c: tin, z: 7, on: 3 });
    paper.put(this.foot, 0, 0, { c: tin, z: 7, on: 3 });
    paper.pop();
  }

  /** What a flame does to the dark around it, in the colour of the glass it burns in. */
  shine(paper: Paper, x: number, y: number, s: number, seed: number, a: number): void {
    if (a < 0.01) return;
    paper.glow(x, y - 20 * s, 210 * s, AMBER, 0.085 * a);
    paper.glow(x, y - 24 * s, 92 * s, mix3(glassOf(seed), INK.marigold, 0.55), 0.24 * a);
    paper.glow(x, y - 26 * s, 34 * s, INK.straw, 0.3 * a);
  }

  bloom(paper: Paper, x: number, y: number, s: number, c: RGB, seed: number, z: number, dim: number, dusk: RGB = INK.night): void {
    const [full, small] = this.blooms;
    const r = hash(seed, 5) * 6;
    const base = mix3(c, dusk, dim);
    paper.put(full, x, y, { c: mix3(base, INK.beetroot, 0.2), z, s, r });
    paper.put(full, x, y, { c: base, z: z + 1, on: z, s: s * 0.8, r: r + 0.6 });
    paper.put(small, x, y, { c: mix3(base, INK.white, 0.3), z: z + 2, on: z + 1, s: s * 0.5, r: r + 1.1 });
    paper.put(this.heart, x, y, { c: mix3(INK.marigold, dusk, dim), z: z + 2, on: z + 1, s, r });
  }

  bouquet(paper: Paper, x: number, y: number, s: number, c: RGB, seed: number, dim: number, dusk: RGB = INK.night): void {
    const clay = mix3(INK.beetroot, dusk, dim * 0.8);
    paper.push(x, y, 0, s);
    paper.put(this.leaves, 0, -46, { c: mix3(INK.bottle, dusk, dim * 0.6), z: 4, r: seed, s: 1.02 });
    paper.put(this.pot, 0, 0, { c: clay, z: 5 });
    paper.put(this.rim, 0, 0, { c: mix3(clay, INK.poppy, 0.25), z: 6, on: 4 });
    this.bloom(paper, -19, -48, 0.86, c, seed, 7, dim, dusk);
    this.bloom(paper, 20, -51, 0.8, c, seed + 1, 7, dim, dusk);
    this.bloom(paper, 1, -68, 0.94, c, seed + 2, 9, dim, dusk);
    paper.pop();
  }
}
