import { type Outline, boundsOf, cut, joined } from '../cut.js';
import { INK, type InkName } from '../ink.js';
import type { Look, Paper } from '../paper.js';
import { scissors } from '../scissors.js';
import type { Atlas, Bounds, Shape } from '../sdf.js';
import { type Drawing, LIBRARY, type Part, SUBJECTS, type ThingName } from './library.js';

/** A thing from the library by name, or one drawn for this parcel only. */
export type Thing = ThingName | Drawing;

/** Somebody from the library. People are drawn to scale, and a child is smaller than a grown-up. Everything else fills its box. */
export const isHuman = (thing: Thing): boolean => typeof thing === 'string' && thing in SUBJECTS.people;

export interface ThingHow {
  readonly flip?: boolean;
  readonly r?: number;
  readonly z?: number;
  readonly on?: number;
  readonly a?: number;
  /** One colour for everything, as if it had been cut from a single sheet. */
  readonly ink?: InkName;
  /** Pastes it on card of this colour first and cuts that out a little larger, so that it shows on any ground. `edge` in grounds.ts knows when it needs to. */
  readonly edge?: InkName | undefined;
}

/** How much higher each piece lies than the one below it. */
const STACK = 1.1;
/** How far the card reaches beyond the thing. */
export const EDGE = 7;

/** Things made of cut paper, 200 units tall and standing on (0, 0). Cut when first asked for, and kept as long as the atlas. */
export class Things {
  private readonly pieces = new Map<Thing, readonly { readonly part: Part; readonly shape: Shape }[]>();
  private readonly shadows = new Map<Thing, Shape>();
  private readonly cards = new Map<Thing, Shape>();

  /** `res` is how many texels a full 200 units get. Ask for more if it will be drawn large. */
  constructor(private readonly atlas: Atlas, private readonly res = 200) {}

  static drawing(thing: Thing): Drawing {
    return typeof thing === 'string' ? LIBRARY[thing] : thing;
  }

  /** The straight cuts of every piece, back to front. */
  static outlines(thing: Thing): readonly (readonly Outline[])[] {
    return Things.drawing(thing).parts.map((part, i) => scissors(part.d, 0, 0.7, i + 1));
  }

  /** What it really takes up of its 200 units. */
  static box(thing: Thing): Bounds {
    return boundsOf(Things.outlines(thing).flat());
  }

  private cutOut(thing: Thing): readonly { readonly part: Part; readonly shape: Shape }[] {
    let made = this.pieces.get(thing);
    if (!made) {
      const outlines = Things.outlines(thing);
      made = Things.drawing(thing).parts.flatMap((part, i) => {
        const own = outlines[i] ?? [];
        if (!own.length) return [];
        const { w, h } = boundsOf(own);
        return [{ part, shape: cut(this.atlas, own, Math.max(24, (Math.max(w, h) / 200) * this.res)) }];
      });
      this.pieces.set(thing, made);
    }
    return made;
  }

  /** `size` is the height of the 200-unit box in the units you are drawing in. */
  draw(paper: Paper, thing: Thing, x: number, y: number, size: number, { flip = false, r = 0, z = 4, on = 0, a = 1, ink, edge }: ThingHow = {}): void {
    const k = size / 200;
    paper.push(x, y, r, k);
    if (edge) paper.put(this.flat(this.cards, thing, this.res * 0.7, EDGE), 0, 0, { c: INK[edge], z, on, a, mirror: flip });
    const first = edge ? z + STACK : z;
    this.cutOut(thing).forEach(({ part, shape }, i) => {
      const look: Look = {
        c: INK[ink ?? part.ink], z: first + i * STACK, on: i || edge ? first + (i - 1) * STACK : on, a, mirror: flip, seed: i,
        ...(ink ? {} : { c2: INK[part.ink2 ?? part.ink], pattern: part.pattern ?? 'plain', repeat: part.repeat ?? 20 }),
      };
      paper.put(shape, 0, 0, look);
    });
    paper.pop();
  }

  /** The whole thing as one flat shape, for a stone, a shadow or a biscuit cutter. */
  silhouette(thing: Thing): Shape {
    return this.flat(this.shadows, thing, this.res);
  }

  private flat(kept: Map<Thing, Shape>, thing: Thing, res: number, edge = 0): Shape {
    let shape = kept.get(thing);
    if (!shape) {
      shape = joined(this.atlas, Things.outlines(thing), res, edge);
      kept.set(thing, shape);
    }
    return shape;
  }
}
