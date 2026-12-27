import { INK, type InkName } from '../../ink.js';
import { fromRight, ways, wide } from '../../lettering.js';
import { clamp } from '../../math.js';
import type { Stage } from '../../types.js';

/** A few words on a piece of paper, broken into lines so that the paper gets a good shape. */

/** How much wider than high a card should be. */
const SHAPE = 2.7;
const LINE = 1.16;

export class Card {
  constructor(private readonly stage: Stage, private readonly text: string) {}

  /** How it comes out: as close to a good shape as the width allows. */
  fit(most: number, letters: number): { readonly lines: readonly string[]; readonly w: number; readonly h: number; readonly size: number } {
    const pad = letters * 1.5;
    const all = ways(this.text).slice(0, 4).map(({ lines, wide: w }) => {
      const size = Math.min(letters, (most - pad) / w);
      return { lines, size, w: w * size + pad, h: lines.length * size * LINE + letters * 0.95 };
    });
    const worth = ({ lines, w, h, size }: (typeof all)[number]): number => Math.abs(Math.log(w / h / SHAPE)) + (letters - size) * 0.2 + lines.length * 0.22;
    return all.reduce((a, b) => (worth(b) < worth(a) ? b : a));
  }

  /** `done` runs from 0 to 1 while somebody writes on it. Returns where the pen is. */
  draw(x: number, y: number, card: ReturnType<Card['fit']>, look: { readonly r: number; readonly z: number; readonly a: number; readonly paper: InkName; readonly ink: InkName }, done = 1): readonly [number, number] {
    const { paper } = this.stage;
    const { lines, w, h, size } = card;
    const { r, z, a, ink } = look;
    paper.push(x, y, r);
    paper.rect(0, 0, w, h, { c: INK[look.paper], z, on: 1, a, off: 4, seed: lines.length + 3 });
    const leftward = fromRight(this.text);
    const widths = lines.map((l) => wide(l) * size);
    let left = done * widths.reduce((p, q) => p + q, 0);
    let pen: readonly [number, number] = [0, 0];
    lines.forEach((line, i) => {
      const long = widths[i] ?? 0;
      const base = -h / 2 + size * (LINE * (i + 0.5) + 0.36) + (h - lines.length * size * LINE) / 2;
      const written = clamp(left, 0, long);
      if (written <= 0) return;
      left -= long;
      const from = leftward ? long / 2 - written : -long / 2;
      if (written < long) paper.clip(from, base - size * 1.1, written, size * 1.6);
      this.stage.write(line, 0, base, size, { c: INK[ink], z: z + 1.4, on: z, a }, { align: 'middle', narrow: true });
      if (written < long) paper.clip();
      pen = [leftward ? from : from + written, base];
    });
    const [px, py] = paper.where(...pen);
    paper.pop();
    return [px, py];
  }
}
