import { INK } from '../../ink.js';
import { DROP, wide } from '../../lettering.js';
import { smooth } from '../../math.js';
import type { Stage } from '../../types.js';

/** From flower to flower on the plinth. A long number takes the place of two of them, or of four. */
const ROOMS = [134, 246, 322] as const;
const LARGEST = 47;
/** The wheel a digit is printed on, in ems. */
const WHEEL = { w: 0.7, h: 1.16, gap: 0.07 } as const;
const EDGE = 0.2;

interface Mark {
  readonly char: string;
  readonly x: number;
  /** What this wheel is worth: 1, 10, 100. 0 for the signs between the digits. */
  readonly worth: number;
}

/** Counts how often it was said, on wheels like those of an old petrol pump. */
export class Counter {
  private readonly marks: readonly Mark[];
  private readonly size: number;
  private readonly wide: number;
  private readonly box: number;

  constructor(private readonly stage: Stage, private readonly n: number, private readonly number: (n: number) => string) {
    const chars = Array.from(`×${number(n)}`);
    const digits = chars.filter((c) => /\p{Nd}/u.test(c)).length;
    let x = EDGE;
    let before = 0;
    this.marks = chars.map((char): Mark => {
      const digit = /\p{Nd}/u.test(char);
      const w = digit ? WHEEL.w : wide(char) + 0.04;
      const at = x + w / 2;
      x += w + WHEEL.gap;
      return { char, x: at, worth: digit ? 10 ** (digits - ++before) : 0 };
    });
    this.wide = x - WHEEL.gap + EDGE;
    const [least, ...more] = ROOMS;
    const room = more.reduce<number>((a, b) => (a / this.wide < LARGEST * 0.85 ? b : a), least);
    this.size = Math.min(LARGEST, room / this.wide);
    this.box = room === least ? this.wide * this.size : room;
    for (const char of [...chars, ...Array.from({ length: 10 }, (_, i) => number(i))]) stage.write(char, 0, 0, 1, { a: 0 }, { narrow: true });
  }

  /** `turned` runs from 0 to 1 while it counts. */
  draw(x: number, y: number, turned: number, z: number, on: number): void {
    const { size, stage: { paper } } = this;
    const value = Math.round(this.n * smooth(turned));
    paper.rect(x, y, this.box, WHEEL.h * size + 14, { c: INK.aubergine, z, on, off: 1.4, seed: 3 });
    for (const { char, x: at, worth } of this.marks) {
      const mx = x + (at - this.wide / 2) * size;
      if (worth) paper.rect(mx, y, WHEEL.w * size, WHEEL.h * size, { c: INK.white, z: z + 1, on: z, off: 0.8, seed: worth % 97 });
      this.stage.write(worth ? this.number(Math.floor(value / worth) % 10) : char, mx, y + DROP * size, size, { c: worth ? INK.aubergine : INK.straw, z: z + 1.8, on: worth ? z + 1 : z }, { align: 'middle', narrow: true });
    }
  }
}
