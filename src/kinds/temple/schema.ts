import * as z from 'zod/mini';
import { amount, chapter, day, line, list, thing, view } from '../../schema.js';

const column = z.strictObject({
  label: line(18),
  n: amount,
  /** How the number is written, with its unit. */
  say: z.optional(line(12)),
});

export const templeSchema = chapter('temple', {}, [
  view('eater', {
    /** What is in the jar, in words. */
    jar: z.optional(line(20)),
    /** How much was eaten. Up to 60 there are exactly that many in the picture. */
    n: z.optional(z.int().check(z.gte(1))),
    /** What it eats, if it is not coins. */
    thing: z.optional(thing),
  }),
  view('columns', {
    /** From left to right. The tallest is as tall as there is room for, and the others are measured by it. */
    columns: list(column, 2, 6),
  }),
  view('bell', {
    from: day,
    /** When somebody came. Left out while nobody has. */
    to: z.optional(day),
    /** On the plate on the desk. */
    label: z.optional(line(30)),
  }),
  view('stairs', {
    /** The step it is on, out of so many. */
    n: z.int().check(z.gte(1), z.lte(100)),
    of: z.int().check(z.gte(2), z.lte(100)),
    /** `up` starts counting at the bottom, `down` at the top, where the winner stands. */
    count: z.optional(z.enum(['up', 'down'])),
    thing: z.optional(thing),
    /** Written under it on the step. */
    label: z.optional(line(24)),
  }),
]);

export const TEMPLE_WORDS = {
  templeFeed: 'Feed it',
  templeJar: 'Fill the jar again',
  templeRing: 'Please ring',
  templeDay: 'Day',
  templePush: 'Push',
} as const;
