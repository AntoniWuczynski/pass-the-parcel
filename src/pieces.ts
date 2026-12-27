import { type Outline, boundsOf, joined } from './cut.js';
import { INK, type InkName } from './ink.js';
import { clamp } from './math.js';
import type { Paper } from './paper.js';
import type { Atlas, Shape } from './sdf.js';
import { EDGE, type Thing, type ThingHow, Things } from './things/things.js';

/** Cutting a great many pieces without using up the atlas. */

/** One piece to be cut. Every group keeps its own holes, and where groups overlap they join up. */
export interface Sheet {
  readonly groups: readonly (readonly Outline[])[];
  /** Its longest side in texels. */
  readonly res: number;
  /** How much further it reaches than its outlines. */
  readonly edge?: number;
}

/** Cuts a whole pile, the tallest first, because that leaves the least waste between them. */
export const cutAll = (atlas: Atlas, sheets: readonly Sheet[]): readonly Shape[] => {
  const shapes: Shape[] = [];
  const pile = sheets.map((sheet, i) => {
    const { w, h } = boundsOf(sheet.groups.flat());
    return { i, ...sheet, tall: (sheet.res * h) / Math.max(w, h) + sheet.res * 0.4 };
  });
  for (const { i, groups, res, edge } of pile.sort((a, b) => b.tall - a.tall)) shapes[i] = joined(atlas, groups, res, edge);
  return shapes;
};

/** How many texels one unit of a drawing may have, so that all its pieces together stay within a budget. */
export const sharpness = (outlines: readonly (readonly Outline[])[], texels: number, most: number): number => {
  let area = 0;
  for (const own of outlines) {
    if (!own.length) continue;
    const { w, h } = boundsOf(own);
    const pad = Math.max(w, h) * 0.4;
    area += (w + pad) * (h + pad);
  }
  return clamp(Math.sqrt(texels / Math.max(1, area)), 0.2, most);
};

/** A thing in its own colours. `size` is the height of its 200-unit box, as with `Things`. */
export type Cutout = (x: number, y: number, size: number, how?: Pick<ThingHow, 'r' | 'z' | 'on'>) => void;

/** All the things of a chapter, cut in one go. One after the other, as `Things` does it, they would waste half the atlas. */
export class Pile {
  private readonly sheets: Sheet[] = [];
  private shapes: readonly Shape[] = [];

  constructor(private readonly atlas: Atlas, private readonly paper: Paper) {}

  /** `texels` is its share of the atlas, `most` the texels a unit gets if there are plenty. `edge` is the card it is pasted on, as with `Things`. Nothing can be drawn before `cut`. */
  add(thing: Thing, texels: number, most = 1.3, edge?: InkName): Cutout {
    const outlines = Things.outlines(thing);
    const fine = sharpness(outlines, texels, most);
    const sheet = (groups: Sheet['groups'], sharp: number, reach?: number): number => {
      const { w, h } = boundsOf(groups.flat());
      return this.sheets.push({ groups, res: Math.max(24, Math.max(w, h) * sharp), edge: reach }) - 1;
    };
    const looks = [
      ...(edge ? [{ sheet: sheet(outlines, fine * 0.7, EDGE), c: INK[edge] }] : []),
      ...Things.drawing(thing).parts.flatMap(({ ink, ink2 = ink, pattern = 'plain', repeat = 20 }, i) => {
        const own = outlines[i] ?? [];
        return own.length ? [{ sheet: sheet([own], fine), c: INK[ink], c2: INK[ink2], pattern, repeat }] : [];
      }),
    ];
    return (x, y, size, { r = 0, z = 4, on = 0 } = {}) => {
      this.paper.push(x, y, r, size / 200);
      looks.forEach(({ sheet, ...look }, i) => {
        const shape = this.shapes[sheet];
        if (shape) this.paper.put(shape, 0, 0, { ...look, z: z + i * 1.1, on: i ? z + (i - 1) * 1.1 : on, seed: i });
      });
      this.paper.pop();
    };
  }

  cut(): void {
    this.shapes = cutAll(this.atlas, this.sheets);
  }
}
