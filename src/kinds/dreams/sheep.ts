import { type Outline, cut, disc, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { wide } from '../../lettering.js';
import { type Point, TAU, clamp, lerp, rng } from '../../math.js';
import type { Look } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Stage } from '../../types.js';

const cloud = (rx: number, ry: number, bumps: number, deep: number, seed: number): Outline => {
  const random = rng(seed);
  return Array.from({ length: bumps }, (_, i) => {
    const grow = deep * (0.75 + random() * 0.5);
    return ([[0, 0], [0.16, 0.7], [0.4, 1], [0.66, 1], [0.88, 0.66]] as const).map(([f, k]): Point => {
      const a = ((i + f) / bumps) * TAU;
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      return [Math.sign(ca) * Math.abs(ca) ** 0.82 * (rx + grow * k), Math.sign(sa) * Math.abs(sa) ** 0.82 * (ry + grow * k)];
    });
  }).flat();
};

/** One layer of fleece: smooth along the back, scalloped below. */
const shawl = (w: number, up: number, down: number, teeth: number, deep: number): Outline => {
  const out: Point[] = [];
  for (let i = 0; i <= 8; i++) {
    const x = (i / 8 - 0.5) * 2;
    out.push([(x * w) / 2, -up * (1 - Math.abs(x) ** 2.6)]);
  }
  for (let i = teeth; i > 0; i--)
    for (const [f, d] of [[0.04, 0], [0.2, 0.7], [0.4, 1], [0.64, 1], [0.86, 0.66]] as const) {
      const x = ((i - f) / teeth - 0.5) * 2;
      out.push([(x * w) / 2, down * (1 - x * x) + deep * d]);
    }
  return out;
};

interface Gait {
  readonly r?: number;
  /** Radians, already on twos. */
  readonly step?: number;
  /** 0 on the ground, 1 at the top of a jump. */
  readonly air?: number;
  /** 1 has gone to sleep where it is, with everything hanging down. */
  readonly limp?: number;
  /** Somebody has had its wool. */
  readonly shorn?: boolean;
  readonly z?: number;
  readonly tag: string;
}

/** 200 units from tail to nose, feet at (0, 0), facing right. */
export class Sheep {
  private readonly body: Shape;
  private readonly rows: readonly Shape[];
  private readonly head: Shape;
  private readonly ear: Shape;
  private readonly tuft: Shape;
  private readonly tail: Shape;
  private readonly leg: Shape;
  private readonly eye: Shape;
  private readonly shut: Shape;
  private readonly tag: Shape;
  private readonly pyjamas: Shape;
  private readonly collar: Shape;

  constructor(private readonly stage: Stage) {
    const { atlas }: { readonly atlas: Atlas } = stage;
    this.body = cut(atlas, [cloud(82, 52, 13, 14, 2)], 230);
    this.rows = [shawl(168, 44, 22, 7, 16), shawl(146, 44, 2, 6, 16), shawl(112, 38, -14, 5, 15)].map((o) => cut(atlas, [o], 200));
    this.head = cut(atlas, [pts('-20,-28 -4,-36 16,-30 30,-10 46,16 50,30 40,40 22,38 2,24 -14,8 -24,-10')], 130);
    this.ear = cut(atlas, [pts('4,-6 -10,-12 -34,-6 -48,10 -34,14 -14,10 4,5')], 80);
    this.tuft = cut(atlas, [cloud(24, 15, 7, 8, 9)], 90);
    this.tail = cut(atlas, [cloud(12, 17, 6, 7, 4)], 60);
    this.leg = cut(atlas, [pts('-7,-6 8,-6 5,30 7,46 14,60 -6,60 -5,30')], 90);
    this.eye = cut(atlas, [pts('-8,-3 0,-7 8,-3 7,4 0,6 -7,4')], 36);
    this.shut = cut(atlas, [pts('-10,-3 0,1 10,-3 9,1 4,5 0,9 -4,5 -9,1')], 40);
    this.tag = cut(atlas, [pts('-6,-10 6,-10 28,6 27,54 -28,55 -27,5'), pts('0,-3 4,2 0,7 -4,2')], 90);
    this.pyjamas = cut(atlas, [disc(82, 14, 0.03, 6, 0.6)], 200);
    this.collar = cut(atlas, [pts('-20,-14 0,-24 20,-14 26,2 10,14 0,4 -10,14 -26,2')], 70);
  }

  draw(x: number, y: number, size: number, { r = 0, step = 0, air = 0, limp = 0, shorn = false, z = 10, tag }: Gait): void {
    const { paper } = this.stage;
    const put = (shape: Shape, px: number, py: number, look: Look, turn = 0): void => paper.put(shape, px, py, { ...look, r: turn });
    paper.push(x, y, r, size / 200);
    const bob = Math.abs(Math.sin(step)) * 5 * (1 - air) * (1 - limp);
    const striped: Look = { c: INK.sky, c2: INK.cornflower, pattern: 'stripes', repeat: 24 };
    const leg = (lx: number, phase: number, far: boolean): void => {
      const turn = lerp(lerp(Math.sin(step + phase) * 0.42, lx > 0 ? -1.15 : 1.1, air), lx > 0 ? -0.1 : 0.14, limp);
      put(this.leg, lx, -58 - bob, { c: INK[far ? 'night' : 'aubergine'], z: far ? z - 2 : z - 1 }, turn);
      // Short sleeves.
      if (shorn) paper.rect(lx + Math.sin(-turn) * 14, -48 - bob, 24, 34, { ...striped, z: far ? z - 1.6 : z - 0.6, r: turn, off: 1.5, seed: lx });
    };
    leg(-44, 0, true);
    leg(52, 2, true);
    leg(-58, 3.3, false);
    leg(38, 5.2, false);
    paper.push(0, -98 - bob);
    put(this.tail, -92, -10, { c: INK.snow, z: z - 1 }, 0.4);
    if (shorn) {
      put(this.pyjamas, 0, 4, { ...striped, z });
      for (const [i, bx] of [-30, 0, 30].entries()) put(this.eye, bx, -28 + Math.abs(i - 1) * 4, { c: INK.marigold, z: z + 3, on: z });
    } else {
      put(this.body, 0, 0, { c: INK.white, z });
      this.rows.forEach((row, i) => put(row, -2 - i * 5, [10, -4, -20][i] ?? 0, { c: i % 2 ? INK.white : INK.snow, z: z + 2.5 + i * 2.5, on: z + i * 2.5 }));
    }
    const nod = air * 0.2 * (1 - limp) + limp * 0.62 + Math.sin(step + 1) * 0.05 * (1 - limp);
    paper.push(84, lerp(-26, -8, limp), nod);
    put(this.ear, -6, -12, { c: INK.night, z: z + 6 }, 0.5);
    if (shorn) put(this.collar, -20, 14, { c: INK.white, z: z + 8, on: z }, 1.1);
    put(this.head, 0, 0, { c: INK.aubergine, z: z + 10, on: z });
    if (limp > 0.5) put(this.shut, 14, -8, { c: INK.white, z: z + 11, on: z + 10 }, 0.35);
    else {
      put(this.eye, 14, -10, { c: INK.white, z: z + 11, on: z + 10 }, 0.3);
      paper.rect(16, -9, 5, 6, { c: INK.aubergine, z: z + 11.4, on: z + 11 });
    }
    put(this.tuft, -8, -34, { c: INK.white, z: z + 13, on: z + 10 }, -0.2);
    put(this.ear, -14, -12, { c: INK.aubergine, z: z + 14, on: z + 10 }, -0.35 + limp * 0.5);
    this.number(tag, Math.sin(step * 0.5) * 0.12 + air * 0.24 - r, z);
    paper.pop();
    paper.pop();
    paper.pop();
  }

  /** The tag round its neck. A long number gets a larger one. */
  private number(tag: string, turn: number, z: number): void {
    const { paper } = this.stage;
    const narrow = tag.length > 2;
    const long = wide(tag, narrow);
    const grown = clamp(long / 1.5, 1, 1.75);
    paper.push(-46, 2, turn, grown);
    paper.put(this.tag, 0, 0, { c: INK.marigold, z: z + 18, on: z + 6 });
    const size = Math.min(50, 49 / long);
    this.stage.write(tag, 0, 31 + size * 0.35, size, { c: INK.aubergine, z: z + 18, shade: 0 }, { align: 'middle', narrow });
    paper.pop();
  }

  /** A long way off, where it is little more than a scrap of wool. Facing left. */
  far(x: number, y: number, size: number, step: number, z: number): void {
    const { paper } = this.stage;
    paper.push(x, y - Math.abs(Math.sin(step)) * size * 0.05, Math.sin(step) * 0.05, size / 200);
    for (const lx of [-46, 44]) paper.rect(lx, -26, 15, 64, { c: INK.aubergine, z, shade: 0, r: Math.sin(step + lx) * 0.3, off: 1 });
    paper.put(this.body, 0, -92, { c: INK.white, z: z + 5, on: z });
    paper.put(this.head, -92, -112, { c: INK.aubergine, z: z + 9, shade: 0, mirror: true });
    paper.put(this.tuft, -84, -146, { c: INK.white, z: z + 10, shade: 0 });
    paper.pop();
  }

  /** Wool without a sheep. */
  puff(x: number, y: number, size: number, r: number, z: number, a: number): void {
    const { paper } = this.stage;
    paper.push(x, y, r, size / 200);
    paper.put(this.body, 0, 0, { c: INK.white, z, a });
    this.rows.slice(1).forEach((row, i) => paper.put(row, -4 - i * 8, -6 - i * 14, { c: i ? INK.white : INK.snow, z: z + 3 + i * 2.5, on: z + i * 2.5, a }));
    paper.pop();
  }
}
