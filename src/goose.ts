import { along, box, cut, disc, move } from './cut.js';
import { INK } from './ink.js';
import { TAU, clamp, wobble } from './math.js';
import type { Look, Paper } from './paper.js';
import type { Atlas, Shape } from './sdf.js';

/** A goose. She is somewhere in every layer. Drawn 200 units tall, facing left, feet at (0, 0). */
export type Pose = 'stand' | 'peek' | 'sleep' | 'fly';

export interface GooseHow {
  readonly pose?: Pose;
  /** Looks right instead of left. */
  readonly flip?: boolean;
  readonly r?: number;
  readonly z?: number;
  readonly on?: number;
  readonly a?: number;
}

const BODY = 'M -57 -180 C -60 -194 -44 -201 -32 -194 C -21 -188 -21 -173 -25 -160 C -30 -141 -27 -124 -14 -110 C 4 -105 30 -105 52 -99 C 68 -95 80 -106 95 -115 C 95 -93 86 -67 65 -48 C 45 -31 5 -28 -20 -40 C -44 -51 -56 -73 -51 -99 C -48 -120 -40 -138 -42 -154 C -44 -165 -55 -168 -57 -180 Z';
const HEAD = 'M -57 -180 C -60 -194 -44 -201 -32 -194 C -21 -188 -21 -173 -25 -160 C -30 -141 -28 -124 -16 -106 C -8 -92 -8 -70 -12 -40 C -28 -36 -44 -40 -54 -48 C -56 -70 -54 -84 -51 -99 C -48 -120 -40 -138 -42 -154 C -44 -165 -55 -168 -57 -180 Z';
const REST = 'M -56 -58 C -44 -84 -6 -104 34 -96 C 58 -92 78 -96 98 -112 C 98 -84 86 -46 62 -24 C 40 -6 -8 -4 -34 -16 C -52 -26 -62 -42 -56 -58 Z';
const NECK = 'M -40 -40 C -58 -58 -54 -92 -30 -100 C -8 -108 16 -98 22 -84 C 26 -74 14 -66 2 -70 C -10 -76 -22 -76 -24 -64 C -26 -54 -30 -44 -40 -40 Z';
const WING = 'M -8 -92 C 18 -102 54 -94 84 -80 C 66 -56 34 -46 10 -52 C -6 -57 -16 -76 -8 -92 Z';
const SPREAD = 'M -26 -4 C -18 -44 8 -96 44 -128 C 42 -112 50 -104 60 -102 C 52 -90 58 -80 68 -76 C 56 -66 58 -54 66 -48 C 50 -40 44 -18 30 0 Z';
const FLIGHT = 'M -118 -10 C -120 -24 -104 -30 -94 -22 C -80 -14 -62 -18 -40 -26 C -10 -36 34 -34 66 -22 L 104 -30 L 96 -8 C 70 10 20 20 -14 14 C -42 8 -74 2 -98 0 C -110 0 -117 -2 -118 -10 Z';

type Put = (shape: Shape, x: number, y: number, how: Look, turn?: number) => void;

export class Goose {
  private readonly body: Shape;
  private readonly head: Shape;
  private readonly rest: Shape;
  private readonly neck: Shape;
  private readonly wing: Shape;
  private readonly spread: Shape;
  private readonly flight: Shape;
  private readonly bill: Shape;
  private readonly jaw: Shape;
  private readonly eye: Shape;
  private readonly leg: Shape;
  private readonly foot: Shape;
  private readonly bow: Shape;

  constructor(atlas: Atlas) {
    const curve = (d: string, seed: number, res = 150): Shape => cut(atlas, along(d, 11, 0.8, seed), res);
    this.body = curve(BODY, 1, 210);
    this.head = curve(HEAD, 2);
    this.rest = curve(REST, 3);
    this.neck = curve(NECK, 4);
    this.wing = curve(WING, 5);
    this.spread = curve(SPREAD, 6);
    this.flight = curve(FLIGHT, 7);
    this.bill = cut(atlas, [[[2, -8], [-31, 4], [-30, 8], [2, 7]]], 60);
    this.jaw = cut(atlas, [[[2, -3], [-26, 3], [-25, 7], [2, 5]]], 48);
    this.eye = cut(atlas, [disc(3.6, 7, 0.08, 4)], 26);
    this.leg = cut(atlas, [box(5, 30, 0.6, 5)], 40);
    this.foot = cut(atlas, [[[-19, 0], [-6, -9], [3, -9], [8, 0], [-2, 3], [-8, 1], [-14, 4]]], 44);
    this.bow = cut(atlas, [[[-3, -3], [-22, -14], [-25, 9], [-3, 3], [-9, 24], [-1, 21], [1, 5], [7, 25], [14, 19], [4, 3], [23, 11], [21, -13], [3, -4]]], 70);
  }

  /** `honk` runs from 1 down to 0 after she has been touched. */
  draw(paper: Paper, x: number, y: number, size: number, t: number, honk: number, { pose = 'stand', flip = false, r = 0, z = 5, on = 0, a = 1 }: GooseHow): void {
    const k = size / 200;
    const m = flip ? -1 : 1;
    const look = { z, on, a };
    const white = { ...look, c: INK.white };
    const gold = { ...look, c: INK.marigold };
    const shout = Math.sin(clamp(honk) * TAU / 2);
    const put: Put = (shape, px, py, how, turn = 0) => paper.put(shape, px * m, py, { ...how, mirror: flip, r: turn * m });
    paper.push(x, y, r + shout * 0.06 * m, k);
    if (pose === 'fly') {
      const flap = Math.sin(t * 5 + honk * 9);
      put(this.spread, 8, -8, { ...white, c: INK.snow, rx: flap * 0.9, z: z - 1 }, -0.25);
      put(this.flight, 0, 0, white);
      this.face(put, -104, -16, look, gold, shout);
      put(this.bow, -66, -12, { ...look, c: INK.raspberry, s: 0.62, z: z + 1 }, 1.4);
      put(this.spread, 14, 2, { ...white, rx: flap, z: z + 2 });
    } else if (pose === 'sleep') {
      put(this.rest, 0, 0, white);
      put(this.neck, 0, wobble(t) * 1.2, { ...white, z: z + 2, on: z });
      put(this.bill, 16, -84, { ...gold, z: z + 3, on: z + 2, s: 0.8 }, 3.5);
      put(this.eye, -2, -89, { ...look, c: INK.aubergine, z: z + 3, on: z + 2, s: honk > 0 ? 1 : 0.55 });
      put(this.bow, -42, -62, { ...look, c: INK.raspberry, s: 0.7, z: z + 3, on: z }, 0.6);
    } else {
      if (pose === 'stand') {
        for (const [lx, turn] of [[4, 0.04], [26, -0.05]] as const) {
          put(this.leg, lx, -18, gold, turn);
          put(this.foot, lx, 0, gold);
        }
        put(this.body, 0, 0, white);
        put(this.wing, 0, 0, { ...white, c: INK.snow, z: z + 2, on: z }, shout * -0.3);
      } else put(this.head, 0, 0, white);
      this.face(put, -52, -178, look, gold, shout);
      put(this.bow, -33, -124, { ...look, c: INK.raspberry, z: z + 2, on: z }, wobble(t, 2) * 0.06);
    }
    paper.pop();
  }

  private face(put: Put, x: number, y: number, look: Look, gold: Look, shout: number): void {
    put(this.jaw, x + 1, y + 7, gold, shout * -0.55);
    put(this.bill, x, y, gold, shout * 0.3);
    put(this.eye, x + 13, y - 5, { ...look, c: INK.aubergine });
  }
}

/** Her feather. The prize in the middle. Point at (0, 0), 200 units long, leaning up and to the right. */
export const feather = (atlas: Atlas): { readonly vane: Shape; readonly quill: Shape } => ({
  vane: cut(atlas, along('M 26 -66 C 20 -104 40 -160 84 -196 C 96 -190 98 -176 92 -160 L 80 -156 L 90 -148 C 84 -124 68 -98 52 -84 L 42 -86 L 46 -76 C 38 -68 32 -64 26 -66 Z', 9, 0.6, 3), 220),
  quill: cut(atlas, [move([[0, 0], [5, -11], [30, -70], [82, -190], [84, -188], [34, -68], [9, -8]], 0, 0)], 220),
});
