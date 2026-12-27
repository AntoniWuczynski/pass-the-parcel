import { along, cut, disc, fringe, move, pts } from '../../cut.js';
import type { Outline } from '../../cut.js';
import { INK } from '../../ink.js';
import { type RGB, TAU, hash, lerp, mix3, settle, smooth, wobble } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import { STAGE } from './parts.js';

const { road } = STAGE;

const make = (atlas: Atlas) => {
  const one = (o: Outline, res: number): Shape => cut(atlas, [o], res);
  const curve = (d: string, res: number, step = 12): Shape => cut(atlas, along(d, step, 0.8, 3), res);
  return {
    far: one(pts('-332,140 -332,-6 -262,-34 -190,-20 -120,-58 -40,-26 30,-44 96,-12 170,-52 250,-24 332,-6 332,140'), 240),
    near: one(pts('-332,140 -332,8 -270,-10 -196,2 -118,-26 -36,-8 60,6 140,-22 214,-14 270,4 332,8 332,140'), 240),
    cloud: curve('M -60 10 C -66 -10 -40 -18 -32 -14 C -26 -34 6 -36 14 -18 C 30 -26 50 -16 48 -4 C 64 -4 66 12 54 14 L -52 16 Z', 110, 9),
    house: one(pts('-24,4 -25,-28 -12,-40 14,-41 25,-28 24,4'), 60),
    roof: one(pts('-32,-24 -4,-54 5,-54 32,-24 26,-19 0,-44 -26,-19'), 70),
    pane: one(pts('-5,-7 5,-8 5,7 -5,6'), 26),
    stack: one(pts('-30,0 -33,-18 -26,-42 -12,-62 0,-70 12,-62 25,-43 33,-18 30,0'), 90),
    thatch: one(pts('-24,-34 -9,-52 0,-58 10,-51 25,-32 14,-37 8,-30 0,-38 -9,-29 -14,-37'), 70),
    tree: cut(atlas, [pts('-5,0 -4,-16 -20,-14 -14,-26 -30,-30 -20,-42 -34,-52 -20,-62 -28,-78 -14,-82 -16,-100 0,-122 16,-100 14,-82 28,-78 20,-62 34,-52 20,-42 30,-30 14,-26 20,-14 4,-16 5,0'), pts('0,-104 5,-92 0,-84 -5,-92'), pts('0,-74 7,-60 0,-50 -7,-60'), pts('0,-42 5,-32 0,-24 -5,-32')], 130),
    sun: one(disc(58, 15, 0.03, 4), 130),
    rays: cut(atlas, Array.from({ length: 14 }, (_, i) => move(pts(i % 2 ? '66,-9 104,0 66,9' : '66,-6 88,0 66,6'), 0, 0, 1, (i / 14) * TAU)), 170),
    moon: curve('M 14 -44 C -20 -46 -44 -20 -42 8 C -40 36 -12 50 16 42 C -8 36 -20 18 -18 -4 C -16 -24 -4 -38 14 -44 Z', 110, 9),
    spark: one(pts('0,-11 2.6,-2.6 11,0 2.6,2.6 0,11 -2.6,2.6 -11,0 -2.6,-2.6'), 34),
    grass: one(fringe(300, 18, 21, 13).map(([x, y]) => [x, -y]), 240),
  };
};

/** Haystacks, their thatch and the trees after dark. */
const LATE = [mix3(INK.marigold, INK.night, 0.6), mix3(INK.marigold, INK.night, 0.42), mix3(INK.bottle, INK.night, 0.62)] as const;
/** A village: how far along, how large, and under which roof. */
const VILLAGE = [[0, 1, INK.raspberry], [52, 0.78, INK.cornflower], [104, 0.9, INK.poppy], [640, 0.92, INK.cornflower], [704, 1.04, INK.raspberry]] as const;

/** Rolls past behind the donkey: hills, a village, haystacks and trees, and the sky over all of it. */
export class Scenery {
  private readonly s: ReturnType<typeof make>;

  constructor(atlas: Atlas, private readonly paper: Paper) {
    this.s = make(atlas);
  }

  /** `night` lets the evening down on strings, `sun` brings the sun up. */
  draw(way: number, night: number, sun: number, t: number): void {
    const { s, paper } = this;
    const dusk = (day: RGB, after: RGB): RGB => mix3(day, after, night);
    /** Something that goes past again and again, `every` units apart. */
    const passing = (x: number, depth: number, every: number): number => {
      const p = (x - way * depth) % every;
      return (p < 0 ? p + every : p) - every / 2;
    };
    paper.rect(0, -300, 480, 400, { c: INK.sky, z: 3, on: 2 });
    const up = settle(sun) * (1 - smooth(night, 0, 0.5));
    if (up > 0.01) {
      paper.push(96, lerp(-170, -378, up));
      paper.put(s.rays, 0, 0, { c: INK.poppy, z: 4, on: 3, r: way * 0.0006 });
      paper.put(s.sun, 0, 0, { c: INK.marigold, z: 6, on: 4 });
      paper.pop();
    }
    for (const [i, y] of [-420, -374, -404].entries()) paper.put(s.cloud, passing(i * 230 + 60, 0.1, 690), y, { c: INK.white, z: 6, on: 3, s: 0.8 + i * 0.16 });
    const sky = smooth(night);
    if (sky > 0) this.stars(lerp(-400, 0, settle(sky)), t);
    for (const n of [0, 1]) paper.put(s.far, passing(330 + n * 660, 0.16, 1320), -262, { c: dusk(INK.mint, INK.petrol), z: 8, on: 5 });
    for (const [i, [x, k, roof]] of VILLAGE.entries()) {
      paper.push(passing(669 + x, 0.16, 1320), -290 + (i % 2) * 5, 0, k);
      paper.put(s.house, 0, 0, { c: dusk(INK.pink, INK.lilac), z: 9, on: 8 });
      paper.put(s.pane, i % 2 ? 7 : -7, -14, { c: dusk(INK.cornflower, INK.straw), z: 9.5, on: 9 });
      paper.put(s.roof, 0, 0, { c: dusk(roof, INK.beetroot), z: 10, on: 8 });
      paper.pop();
    }
    for (const n of [0, 1]) paper.put(s.near, passing(330 + n * 660, 0.34, 1320), -222, { c: dusk(INK.leaf, INK.bottle), z: 10, on: 7 });
    for (const [i, x] of [80, 152, 470, 800, 868, 1130].entries()) {
      const px = passing(x, 0.34, 1320);
      const k = 0.62 + hash(i, 2) * 0.35;
      paper.put(s.stack, px, -204, { c: dusk(INK.straw, LATE[0]), z: 11, on: 10, s: k });
      paper.put(s.thatch, px, -204, { c: dusk(INK.marigold, LATE[1]), z: 12, on: 11, s: k });
    }
    for (const [i, x] of [0, 250, 330, 640, 930, 1010].entries()) paper.put(s.tree, passing(x, 0.66, 1200), road + 10, { c: dusk(INK.bottle, LATE[2]), z: 13, on: 9, s: 0.85 + hash(i, 6) * 0.55 });
    for (const n of [0, 1, 2]) paper.put(s.grass, passing(n * 290, 0.86, 870), road - 4, { c: dusk(INK.bottle, LATE[2]), z: 14, on: 12 });
  }

  /** The night is a dark cloth that comes down, with everything hung up in front of it. */
  private stars(y: number, t: number): void {
    const { s, paper } = this;
    paper.rect(0, -300 + y, 480, 400, { c: INK.night, z: 7, on: 3 });
    for (const [i, x] of [-176, -118, -52, 96, 128, 190].entries()) {
      const drop = -420 + hash(i, 4) * 96 + y;
      paper.rect(x, (drop - 500) / 2, 1.4, drop + 500, { c: INK.cornflower, z: 8, on: 7, shade: 0 });
      paper.put(s.spark, x, drop, { c: i % 2 ? INK.straw : INK.white, z: 9, on: 7, s: 0.7 + hash(i, 5) * 0.5, r: wobble(t * 0.5, i) * 0.1 });
    }
    paper.put(s.moon, 34, -392 + y, { c: INK.straw, z: 9, on: 7, r: -0.3 });
  }
}
