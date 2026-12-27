import { alike } from '../contrast.js';
import type { InkName } from '../ink.js';
import { type Squares, once, squared } from './squares.js';
import { type Thing, Things } from './things.js';

/** On which papers a thing can be seen, and what to do about the others. */

/** Finds out where the ground reaches a thing from outside. What is seen through a hole in it, such as spokes, can go without being missed. */
const outside = ({ across, down, top }: Squares): ((i: number, j: number) => boolean) => {
  const wide = across + 2;
  const reached = new Uint8Array(wide * (down + 2));
  const next = [0];
  for (let at = next.pop(); at !== undefined; at = next.pop()) {
    if (reached[at] !== 0 || top((at % wide) - 1, Math.floor(at / wide) - 1) >= 0) continue;
    reached[at] = 1;
    next.push(at - 1, at + 1, at - wide, at + wide);
  }
  return (i, j) => reached[(j + 1) * wide + i + 1] === 1;
};

/** How much of a thing's rim is made of each of its papers. The rest lies on other paper and cannot get lost. */
const rim = once((thing): ReadonlyMap<InkName, number> => {
  const squares = squared(thing);
  const { across, down, top } = squares;
  const open = outside(squares);
  const { parts } = Things.drawing(thing);
  const counted = new Map<InkName, number>();
  let all = 0;
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const ink = parts[top(i, j)]?.ink;
      if (!ink || !(open(i - 1, j) || open(i + 1, j) || open(i, j - 1) || open(i, j + 1))) continue;
      counted.set(ink, (counted.get(ink) ?? 0) + 1);
      all++;
    }
  return new Map([...counted].map(([ink, n]) => [ink, n / all]));
});

/** Whether a thing would lose a good part of itself on this paper. */
export const lost = (thing: Thing, on: InkName): boolean => [...rim(thing)].reduce((sum, [ink, share]) => sum + (alike(ink, on) ? share : 0), 0) > 1 / 8;

/** The first of these papers that does not swallow it. */
export const clear = (thing: Thing, first: InkName, ...others: readonly InkName[]): InkName => [first, ...others].find((ink) => !lost(thing, ink)) ?? first;

const EDGES: readonly InkName[] = ['white', 'straw'];

/** The paper for an edge round a thing, if it needs one to be seen on all of these. */
export const edge = (thing: Thing, ...grounds: readonly InkName[]): InkName | undefined => {
  const swallowed = grounds.filter((ink) => lost(thing, ink));
  return swallowed.length ? EDGES.find((paper) => !swallowed.some((ink) => alike(paper, ink))) : undefined;
};
