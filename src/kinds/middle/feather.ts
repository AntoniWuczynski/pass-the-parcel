import { along } from '../../cut.js';
import { feather } from '../../goose.js';
import { INK } from '../../ink.js';
import { type Point, type RGB, clamp, follow, hash } from '../../math.js';
import type { Look, Paper, RectLook } from '../../paper.js';
import type { Stage } from '../../types.js';
import type { Stand } from './box.js';

/** Her feather, which is also a pen, and what it leaves behind on the ground. */

/** How far it leans to the right by itself. */
export const UPRIGHT = 0.44;

export class Feather {
  /** Where the point is, which way it leans and how large it is. */
  nib = { x: 0, y: 0, r: 0, s: 1 };
  private readonly shapes: ReturnType<typeof feather>;

  constructor(private readonly stage: Stage) {
    this.shapes = feather(stage.atlas);
    this.nib = { x: 0, y: -stage.hh * 1.6, r: 0, s: 1 };
  }

  hold(dt: number, x: number, y: number, r: number, s: number, rate: number): void {
    const { nib } = this;
    const to = (from: number, goal: number, by: number): number => (this.stage.still ? goal : follow(from, goal, by, dt));
    this.nib = { x: to(nib.x, x, rate), y: to(nib.y, y, rate), r: to(nib.r, r, rate * 0.7), s: to(nib.s, s, rate) };
  }

  draw(z: number, a = 1): void {
    const { paper } = this.stage;
    const { x, y, r, s } = this.nib;
    const look: Look = { s, r, z, a };
    paper.put(this.shapes.vane, x, y, { ...look, c: INK.white, c2: INK.sky, pattern: 'stripes', repeat: 15 });
    paper.put(this.shapes.quill, x, y, { ...look, c: INK.cornflower, z: z + 1.5, on: z });
  }
}

/** More than this and the oldest lines go. */
const MOST = 3000;
const look: { -readonly [K in keyof RectLook]: RectLook[K] } = { shade: 0, off: 0.3, z: 0.5 };

/** Lines on the ground, measured from the music box and in music boxes, so that they stay where they were drawn. */
export class Ink {
  private readonly strokes: Point[][] = [];
  private many = 0;

  /** `fresh` when the pen has just come down here. */
  add({ x, y, size }: Stand, px: number, py: number, fresh: boolean): void {
    if (fresh || !this.strokes.length) this.strokes.push([]);
    const line = this.strokes.at(-1);
    const last = line?.at(-1);
    const [dx, dy] = [(px - x) / size, (py - y) / size];
    if (!line || (last && Math.hypot(last[0] - dx, last[1] - dy) * size < 1.8)) return;
    line.push([dx, dy]);
    this.many++;
    while (this.many > MOST) this.many -= this.strokes.shift()?.length ?? this.many;
  }

  draw(paper: Paper, { x, y, size }: Stand, c: RGB, a: number): void {
    if (a <= 0) return;
    look.c = c;
    look.a = a;
    for (const line of this.strokes)
      for (let i = 0; i < line.length; i++) {
        const [dx = 0, dy = 0] = line[i] ?? [];
        const [bx, by] = line[i - 1] ?? [dx - 0.006, dy];
        const [wide, high] = [(dx - bx) * size, (dy - by) * size];
        const d = Math.hypot(wide, high);
        // Broad on the way down, thin on the way up.
        const broad = clamp(4.6 + (high / Math.max(d, 1)) * 1.9 - d * 0.05, 2.4, 6.4);
        look.r = Math.atan2(high, wide);
        look.seed = i % 9;
        paper.rect(x + ((dx + bx) / 2) * size, y + ((dy + by) / 2) * size, d + broad * 0.7, broad, look);
      }
  }
}

/** A goose without lifting the pen, more or less. 200 high, feet on 0. */
const GOOSE = [
  'M -92 -170 L -56 -182 C -52 -202 -24 -200 -24 -176 C -24 -156 -40 -134 -26 -114 C -8 -98 40 -106 66 -108 C 80 -110 92 -118 104 -130 C 104 -96 84 -52 40 -42 L 40 -4 L 22 2 L 44 0 L 40 -42 C 26 -36 12 -34 4 -36 L 4 -4 L -14 2 L 8 0 L 4 -36 C -36 -38 -62 -66 -54 -102 C -48 -126 -38 -142 -46 -158 C -52 -166 -70 -166 -92 -170',
  'M 2 -84 C 24 -96 52 -92 76 -82 C 62 -62 30 -54 8 -60',
  'M -44 -184 L -41 -181 L -44 -178',
];

export interface Mark {
  readonly x: number;
  readonly y: number;
  readonly fresh: boolean;
}

/** The way the pen goes when it draws her, 1 high. */
export const herself = (): readonly Mark[] =>
  GOOSE.flatMap((d) => along(d, 3).flat().map(([x, y], i) => ({ x: x / 200 + hash(i, 3) * 0.004, y: y / 200 + hash(i, 4) * 0.004, fresh: i === 0 })));
