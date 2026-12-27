import { along, cut, disc, pts, star } from '../../cut.js';
import { INK } from '../../ink.js';
import { clamp, lerp, mix3 } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';

/** The people and papers at a border, each piece drawn round its own (0, 0). */

const poly = (atlas: Atlas, list: string, res = 90): Shape => cut(atlas, [pts(list)], res);

const STEEL = mix3(INK.mint, INK.leaf, 0.28);
const PANEL = mix3(INK.mint, INK.white, 0.18);

/** A robot built from office furniture. The desk is y = 0 and the cap ends 630 above it. */
export class Officer {
  private readonly cap: Shape;
  private readonly visor: Shape;
  private readonly badge: Shape;
  private readonly stampHead: Shape;

  constructor(atlas: Atlas) {
    this.cap = poly(atlas, '-128,-30 -186,-92 -172,-116 -92,-156 0,-170 96,-157 176,-118 188,-94 128,-30', 260);
    this.visor = poly(atlas, '-122,-4 122,-6 142,22 96,40 -98,41 -143,24', 180);
    this.badge = poly(atlas, '0,-34 14,-22 30,-26 24,-4 12,18 0,28 -12,18 -24,-4 -30,-26 -14,-22', 80);
    this.stampHead = poly(atlas, '-10,-64 10,-64 13,-24 34,-14 36,8 -36,8 -34,-14 -13,-24', 90);
  }

  private drawer(paper: Paper, x: number, y: number, w: number, h: number, z: number, seed: number): void {
    paper.rect(x, y, w, h, { c: PANEL, z: z + 3, on: z, off: 1.5, seed });
    paper.rect(x, y - h * 0.17, w * 0.34, h * 0.27, { c: INK.white, z: z + 4, on: z + 3, off: 1, seed: seed + 1 });
    paper.rect(x, y + h * 0.22, w * 0.42, h * 0.14, { c: INK.bottle, z: z + 7, on: z + 3, off: 1.2, seed: seed + 2 });
  }

  /** `look` is where the eyes go, -1 to 1. `nod` tips the head. `speak` opens the mouth. */
  body(paper: Paper, look: number, up: number, nod: number, speak: number): void {
    paper.rect(0, -30, 330, 470, { c: STEEL, z: 10, off: 2 });
    this.drawer(paper, 0, -208, 296, 104, 10, 1);
    this.drawer(paper, 0, -96, 296, 104, 10, 4);
    for (const side of [-1, 1]) paper.rect(side * 138, -272, 84, 22, { c: INK.marigold, z: 18, on: 10, off: 2, seed: side + 5 });
    paper.rect(0, -280, 120, 30, { c: INK.bottle, z: 11, off: 1 });
    paper.push(0, -296, nod);
    paper.rect(0, -78, 222, 170, { c: STEEL, z: 14, off: 2, seed: 7 });
    for (const side of [-1, 1]) {
      paper.rect(side * 52, -98, 74, 48, { c: INK.bottle, z: 16, on: 14, off: 1.2, seed: side + 9 });
      paper.rect(side * 52, -98, 62, 36, { c: INK.white, z: 17, on: 16, off: 1, seed: side + 12 });
      paper.rect(side * 52 + look * 18, -98 - up * 5, 19, 26, { c: INK.night, z: 18, on: 17, off: 1, seed: side + 14 });
    }
    paper.rect(0, -34, 150, 46, { c: PANEL, z: 16, on: 14, off: 1.2, seed: 17 });
    paper.rect(0, -31, 104, 11 + speak * 14, { c: INK.bottle, z: 20, on: 16, off: 1, seed: 18 });
    paper.push(0, -158);
    paper.put(this.cap, 0, 0, { c: INK.bottle, z: 24, on: 14 });
    paper.rect(0, -20, 262, 40, { c: INK.poppy, z: 26, on: 24, off: 2 });
    paper.put(this.visor, 0, 0, { c: INK.night, z: 32, on: 16 });
    paper.put(this.badge, 0, -70, { c: INK.marigold, z: 27, on: 24, s: 1.2 });
    paper.pop();
    paper.pop();
  }

  /** Two boxes and a hinge from the shoulder at (sx, sy) to the hand at (hx, hy). */
  arm(paper: Paper, sx: number, sy: number, hx: number, hy: number): void {
    const [upper, lower] = [112, 112];
    const reach = Math.min(Math.hypot(hx - sx, hy - sy), upper + lower - 4);
    const aim = Math.atan2(hy - sy, hx - sx);
    const a = aim + Math.acos(clamp((upper ** 2 + reach ** 2 - lower ** 2) / (2 * upper * reach), -1, 1));
    const [ex, ey] = [sx + Math.cos(a) * upper, sy + Math.sin(a) * upper];
    const b = Math.atan2(hy - ey, hx - ex);
    paper.rect((sx + ex) / 2, (sy + ey) / 2, upper + 40, 56, { c: STEEL, z: 34, on: 14, r: a, off: 2, seed: 4 });
    paper.rect((ex + hx) / 2, (ey + hy) / 2, lower + 24, 46, { c: PANEL, z: 40, on: 30, r: b, off: 2, seed: 7 });
    paper.rect(ex, ey, 26, 26, { c: INK.bottle, z: 43, on: 40, r: b + 0.7, off: 1.5 });
    paper.rect(lerp(ex, hx, 0.9), lerp(ey, hy, 0.9), 16, 54, { c: INK.poppy, z: 42, on: 40, r: b, off: 1 });
  }

  stamp(paper: Paper, x: number, y: number, z: number): void {
    paper.put(this.stampHead, x, y, { c: INK.beetroot, z, s: 1.15 });
    paper.rect(x, y + 11, 80, 9, { c: INK.night, z: z + 1, on: z, off: 1 });
  }
}

/** For the head of somebody on their way to a holiday. Brim at y = 0. */
export class Sunhat {
  private readonly brim: Shape;
  private readonly dome: Shape;
  private readonly band: Shape;

  constructor(atlas: Atlas) {
    this.brim = cut(atlas, along('M -86 10 C -70 -8 -30 -12 0 -12 C 34 -12 70 -8 88 6 C 70 16 34 10 0 11 C -36 12 -66 20 -86 10 Z', 13, 0.8, 3), 160);
    this.dome = cut(atlas, along('M -42 -4 C -42 -40 -26 -58 2 -58 C 30 -58 42 -38 43 -5 Z', 11, 0.8, 4), 100);
    this.band = poly(atlas, '-43,-20 43,-21 43,-5 -43,-4', 80);
  }

  draw(paper: Paper, x: number, y: number, k: number, r: number): void {
    paper.push(x, y, r, k);
    paper.put(this.dome, 0, 0, { c: INK.straw, z: 20 });
    paper.put(this.band, 0, 0, { c: INK.cornflower, z: 21, on: 20 });
    paper.put(this.brim, 0, 0, { c: INK.straw, z: 24, on: 12 });
    paper.pop();
  }
}

/** Stands beside its owner. Feet at (0, 0), 100 wide and 124 to the top of the handle. */
export class Suitcase {
  private readonly handle: Shape;
  private readonly sticker: Shape;

  constructor(atlas: Atlas) {
    this.handle = poly(atlas, '-20,0 -20,-22 -14,-28 14,-28 20,-22 20,0 13,0 13,-19 10,-21 -10,-21 -13,-19 -13,0', 60);
    this.sticker = cut(atlas, [disc(13, 9, 0.05, 2), star(5, 9, 4, 0.04, 3)], 44);
  }

  draw(paper: Paper, x: number, y: number, k: number, z: number): void {
    paper.push(x, y, 0.02, k);
    for (const side of [-1, 1]) paper.rect(side * 32, -3, 12, 9, { c: INK.night, z, off: 0.8, seed: side + 3 });
    paper.put(this.handle, 0, -92, { c: INK.night, z: z + 1 });
    paper.rect(0, -49, 104, 88, { c: INK.leaf, z: z + 3, off: 2, seed: 8 });
    for (const side of [-1, 1]) paper.rect(side * 30, -49, 11, 89, { c: INK.bottle, z: z + 4, on: z + 3, off: 0.8, seed: side + 6 });
    paper.put(this.sticker, 2, -60, { c: INK.straw, z: z + 4.4, on: z + 3, r: 0.2 });
    paper.rect(-1, -26, 30, 17, { c: INK.white, c2: INK.raspberry, pattern: 'stripes', repeat: 12, z: z + 4.4, on: z + 3, r: -0.1, off: 1 });
    paper.pop();
  }
}

/** What a stamp leaves behind: round, and it says nothing about yes or no. */
export const seal = (atlas: Atlas): Shape => cut(atlas, [disc(38, 14, 0.02, 3), disc(30, 13, 0.03, 5), star(6, 22, 11, 0.04, 2)], 100);
/** The point of a speech card. */
export const tail = (atlas: Atlas): Shape => cut(atlas, [pts('-15,-3 15,-3 -3,44')], 50);
