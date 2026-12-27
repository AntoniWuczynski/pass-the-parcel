import type { Bounds } from '../sdf.js';
import { type Thing, Things } from './things.js';

/** How many squares a thing is long, on its longer side. */
const LONG = 66;

/** A thing on squared paper: which of its pieces lies on top where. */
export interface Squares {
  readonly box: Bounds;
  /** How large a square is, in the units the thing was drawn in. */
  readonly cell: number;
  readonly across: number;
  readonly down: number;
  /** The number of the piece on top, or -1 where there is none. */
  readonly top: (i: number, j: number) => number;
}

/** Finds something out about a thing when first asked, and remembers it. */
export const once = <T extends object>(find: (thing: Thing) => T): ((thing: Thing) => T) => {
  const known = new Map<Thing, T>();
  return (thing) => {
    const found = known.get(thing) ?? find(thing);
    known.set(thing, found);
    return found;
  };
};

export const squared = once((thing): Squares => {
  const box = Things.box(thing);
  const cell = Math.max(box.w, box.h) / LONG;
  const [across, down] = [Math.ceil(box.w / cell), Math.ceil(box.h / cell)];
  const field = new Int8Array(across * down).fill(-1);
  Things.outlines(thing).forEach((piece, n) => {
    const cuts = piece.flatMap((o) => o.map((from, i) => [from, o[(i + 1) % o.length] ?? from] as const));
    for (let j = 0; j < down; j++) {
      const y = box.y + (j + 0.5) * cell;
      const met = cuts.flatMap(([[ax, ay], [bx, by]]) => (ay > y === by > y ? [] : [(ax + ((y - ay) / (by - ay)) * (bx - ax) - box.x) / cell - 0.5])).sort((a, b) => a - b);
      met.forEach((from, k) => { if (k % 2 === 0) field.fill(n, j * across + Math.ceil(from), j * across + Math.ceil(met[k + 1] ?? from)); });
    }
  });
  return { box, cell, across, down, top: (i, j) => (i < 0 || j < 0 || i >= across || j >= down ? -1 : field[j * across + i] ?? -1) };
});
