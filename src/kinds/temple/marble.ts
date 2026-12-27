import { cut, disc, move, pts } from '../../cut.js';
import { HEX, INK } from '../../ink.js';
import { type RGB, hash, lerp, mix3, rng } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import { fillPoints, tiled } from '../../wrap.js';

/** Everything in this chapter that is made of marble or gold, except the big head. */

/** Marble comes in five papers, from the lit side to the deep cuts. */
export const LIT = INK.white;
export const VEIN = INK.snow;
export const SHADE = INK.sky;
export const CURL = mix3(INK.sky, INK.cornflower, 0.15);
export const DEEP = mix3(INK.sky, INK.cornflower, 0.36);
export const GOLD = INK.marigold;
export const DARK = INK.aubergine;

/** Stop motion: twelve pictures a second. */
export const twos = (t: number): number => Math.floor(t * 12) / 12;

export const one = (atlas: Atlas, list: string, res = 90): Shape => cut(atlas, [pts(list)], res);

/** A head in profile, facing right, about 860 units high. */
const PROFILE = '288,-326 318,-262 330,-198 320,-152 344,-124 378,-74 408,-16 420,24 396,50 330,54 324,74 348,94 338,120 340,150 314,174 320,196 338,222 326,264 280,290 172,280 150,330 190,420 -200,420 -190,280 -236,80 -278,-60 -268,-220 -190,-346 -40,-406 150,-396';

/** Gold leaves folded down the middle. */
export class Leaves {
  private readonly leaf: Shape;
  private readonly fold: Shape;

  constructor(atlas: Atlas) {
    this.leaf = one(atlas, '0,0 20,-20 58,-27 96,-16 122,2 92,15 50,21 18,13', 130);
    this.fold = one(atlas, '0,0 20,-20 58,-27 96,-16 122,2 60,-3', 110);
  }

  put(paper: Paper, x: number, y: number, r: number, s: number, z: number, on = 0): void {
    paper.put(this.leaf, x, y, { c: GOLD, z, on, r, s });
    paper.put(this.fold, x, y, { c: INK.straw, z: z + 0.4, on: z, r, s });
  }

  /** An open wreath, tied at the bottom. */
  wreath(paper: Paper, x: number, y: number, radius: number, turn: number, z: number, on = 0): void {
    paper.push(x, y, turn);
    for (let i = 0; i < 6; i++)
      for (const side of [-1, 1])
        for (const splay of [-0.55, 0.5]) {
          const a = Math.PI / 2 + side * (0.1 + i * 0.46);
          this.put(paper, Math.cos(a) * radius * 0.86, Math.sin(a) * radius * 0.86, a + side * Math.PI * 0.55 + splay, (radius / 122) * lerp(0.62, 0.44, i / 5), z, on);
        }
    paper.pop();
  }
}

export class Coins {
  private readonly rim: Shape;
  private readonly inner: Shape;
  private readonly head: Shape;

  constructor(atlas: Atlas) {
    this.rim = cut(atlas, [disc(50, 11, 0.04, 3)], 110);
    this.inner = cut(atlas, [disc(38, 11, 0.05, 8)], 90);
    this.head = one(atlas, PROFILE);
  }

  put(paper: Paper, x: number, y: number, r: number, look: Look = {}): void {
    const z = look.z ?? 6;
    const s = r / 50;
    paper.put(this.rim, x, y, { ...look, c: GOLD, c2: INK.straw, s });
    paper.put(this.inner, x, y, { ...look, c: INK.straw, c2: GOLD, s, z: z + 0.5, on: z });
    if (Math.cos(look.ry ?? 0) > 0) paper.put(this.head, x, y, { ...look, c: GOLD, s: s * 0.074, z: z + 0.9, on: z + 0.5 });
  }
}

interface StatuePose {
  readonly r?: number;
  readonly z?: number;
  readonly flip?: boolean;
  /** Legs: 0 straight down, 1 sitting. */
  readonly sit?: number;
  /** Arms in radians: 0 hangs down, -1.6 points ahead, -3 is straight up. */
  readonly near?: number;
  readonly far?: number;
  readonly nod?: number;
  readonly swing?: number;
  /** Something under the arm, in this ink. */
  readonly folder?: RGB;
}

/** Marble people. One puppet in a toga, pinned at the hip, 200 units tall and facing right. */
export class Statue {
  private readonly head: Shape;
  private readonly hair: Shape;
  private readonly torso: Shape;
  private readonly sash: Shape;
  private readonly skirt: Shape;
  private readonly fold: Shape;
  private readonly foot: Shape;
  private readonly arm: Shape;

  constructor(atlas: Atlas) {
    this.head = one(atlas, PROFILE, 100);
    this.hair = one(atlas, '306,-300 230,-410 40,-462 -160,-420 -300,-300 -420,-330 -470,-210 -400,-120 -300,-130 -290,20 -220,120 -120,60 -40,-90 90,-100 150,-230');
    this.torso = one(atlas, '-22,8 -30,-26 -32,-62 -14,-80 14,-80 30,-64 24,-28 24,8');
    this.sash = one(atlas, '-32,-64 -16,-82 2,-76 26,-22 26,14 4,16 -26,-24');
    this.skirt = one(atlas, '-26,-8 24,-10 34,34 28,92 -28,92 -34,40', 110);
    this.fold = one(atlas, '-20,2 -6,0 4,50 0,88 -8,88 -10,46', 80);
    this.foot = one(atlas, '-9,-8 6,-9 24,0 24,6 -9,6', 40);
    this.arm = one(atlas, '-9,-6 7,-10 12,24 8,52 12,78 4,92 -5,86 -6,54 -13,26');
  }

  /** (x, y) is the hip, which is where they sit. Standing feet are 0.52 of the size below it. */
  draw(paper: Paper, x: number, y: number, size: number, { r = 0, z = 8, flip = false, sit = 0, near = 0.1, far = 0.2, nod = 0, swing = 0, folder }: StatuePose = {}): void {
    const m = flip ? -1 : 1;
    const put = (shape: Shape, px: number, py: number, c: RGB, up: number, turn = 0, scale = 1): void =>
      paper.put(shape, px * m, py, { c, z: z + up, on: up > 0 ? z : 0, r: turn * m, mirror: flip, s: scale });
    paper.push(x, y, r, size / 200);
    put(this.arm, 12, -66, SHADE, -1, far);
    const bend = -1.35 * sit + swing;
    for (const [lx, ly] of [[14, 94], [-12, 95]] as const) put(this.foot, lx * Math.cos(bend) - ly * Math.sin(bend), lx * Math.sin(bend) + ly * Math.cos(bend), VEIN, -0.5, bend);
    put(this.skirt, 0, 0, LIT, 0, bend);
    put(this.fold, 0, 0, SHADE, 0.5, bend);
    put(this.fold, Math.cos(bend) * 17, Math.sin(bend) * 17, SHADE, 0.5, bend, 0.92);
    put(this.torso, 0, 0, LIT, 1);
    put(this.sash, 0, 0, SHADE, 1.6);
    put(this.head, 0, -106, LIT, 2.4, nod, 0.066);
    put(this.hair, 0, -106, DEEP, 2.9, nod, 0.066);
    if (folder) paper.rect(-4 * m, -30, 64, 44, { c: folder, z: z + 3, on: z + 1, r: 0.2 * m, off: 1.5 });
    put(this.arm, -12, -66, VEIN, 4, near);
    paper.pop();
  }
}

/** Faceted scallops standing on a flat edge at y = 0: x, radius, height of the middle above the edge. */
export const cloud = (atlas: Atlas, puffs: readonly (readonly [number, number, number])[], res: number): Shape => {
  const x0 = Math.min(...puffs.map(([x, r]) => x - r));
  const x1 = Math.max(...puffs.map(([x, r]) => x + r));
  const top = Math.max(...puffs.map(([, r, up]) => up + r));
  return atlas.draw((c) => {
    c.save();
    c.beginPath();
    c.rect(x0 - 4, -top, x1 - x0 + 8, top);
    c.clip();
    c.beginPath();
    puffs.forEach(([x, r, up], i) => {
      disc(r, 13, 0.02, i + 3).forEach(([px, py], j) => (j ? c.lineTo(x + px, py - up) : c.moveTo(x + px, py - up)));
      c.closePath();
    });
    c.fill('nonzero');
    c.restore();
  }, { x: x0, y: -top, w: x1 - x0, h: top }, res);
};
export const LONG_CLOUD = [[-300, 46, 0], [-228, 78, 14], [-110, 108, 30], [14, 74, 10], [112, 124, 44], [236, 84, 8], [318, 50, 0]] as const;
export const ROUND_CLOUD = [[-120, 52, 0], [-52, 92, 22], [58, 74, 8], [134, 44, 0]] as const;
export const SMALL_CLOUD = [[-62, 30, 0], [-22, 50, 14], [34, 40, 8], [70, 24, 0]] as const;

/** A cube, a ball, a cone, a jug and an urn, each with its shaded side. About 48 units wide, standing on y = 0. */
export const trophies = (atlas: Atlas): readonly (readonly [Shape, Shape])[] => [
  [one(atlas, '-22,-44 22,-44 22,0 -22,0', 50), one(atlas, '6,-44 22,-44 22,0 6,0', 40)],
  [cut(atlas, [move(disc(24, 11, 0.03, 4), 0, -24)], 60), one(atlas, '4,-48 18,-42 24,-26 20,-8 6,0 12,-18', 40)],
  [one(atlas, '0,-58 24,0 -24,0', 60), one(atlas, '0,-58 24,0 6,0', 50)],
  [one(atlas, '-10,-58 12,-58 9,-44 20,-30 16,0 -14,0 -20,-28 -9,-44', 60), one(atlas, '12,-52 30,-46 28,-22 17,-14 20,-30 21,-40 9,-44', 40)],
  [one(atlas, '-20,-54 20,-54 12,-46 22,-32 8,-10 14,0 -14,0 -8,-10 -22,-32 -12,-46', 60), one(atlas, '8,-46 12,-46 22,-32 8,-10 14,0 4,0', 40)],
];

/** Spread over a tile so that no two are quite in line. */
const scatter = (n: number, size: number): readonly (readonly [number, number])[] => {
  const random = rng(54);
  const out: (readonly [number, number])[] = [];
  const gap = (a: number, b: number): number => Math.min(Math.abs(a - b), size - Math.abs(a - b));
  while (out.length < n) {
    let best: readonly [number, number] = [0, 0];
    let far = -1;
    for (let i = 0; i < 40; i++) {
      const at = [random() * size, random() * size] as const;
      const d = Math.min(...out.map(([x, y]) => Math.hypot(gap(x, at[0]), gap(y, at[1]))), size);
      if (d > far) [best, far] = [at, d];
    }
    out.push(best);
  }
  return out;
};

/** Wrapping paper with so many gold coins on it, heads and tails. */
export const printCoins = (n: number) => (c: CanvasRenderingContext2D, size: number): void => {
  const usual = Math.min(150, 367 / Math.sqrt(n));
  scatter(n, size).forEach(([x, y], i) => {
    const r = usual * (0.9 + hash(i, 2) * 0.24);
    tiled(c, size, x, y, r * 1.1, () => {
      c.rotate((hash(i, 3) - 0.5) * 1.1);
      c.fillStyle = HEX.marigold;
      fillPoints(c, disc(r, 11, 0.05, i + 1));
      c.fillStyle = HEX.straw;
      fillPoints(c, disc(r * 0.8, 11, 0.05, i + 5));
      c.fillStyle = HEX.marigold;
      if (i % 3) fillPoints(c, move(pts(PROFILE), 0, 2, r * 0.00125));
      // Tails: a temple, with the roof still on.
      else {
        fillPoints(c, move([[-46, -14], [0, -44], [46, -14]], 0, 0, r / 100));
        for (const k of [-32, -11, 11, 32]) fillPoints(c, move([[k - 6, -9], [k + 6, -9], [k + 6, 26], [k - 6, 26]], 0, 0, r / 100));
        fillPoints(c, move([[-46, 31], [46, 31], [46, 41], [-46, 41]], 0, 0, r / 100));
      }
    });
  });
};
