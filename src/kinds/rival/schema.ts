import * as z from 'zod/mini';
import { chapter, count, line, list, thing, view } from '../../schema.js';

/** How often: one number, or a heap for each month or each subject. */
const times = z.union([
  z.int().check(z.gte(1), z.lte(99999)),
  list(z.strictObject({ label: line(10), n: count.check(z.lte(9999)) }), 2, 12),
]);

export const rivalSchema = chapter('rival', {
  /** What the other one is called. */
  rival: z.optional(line(20)),
}, [
  view('peek', { times: z.optional(times) }),
  view('costume', {}),
  view('marking', {
    /** Who holds the red pencil. The paper is the other one's. */
    by: z.optional(z.enum(['cat', 'donkey'])),
    mark: z.optional(line(3)),
    /** What the red pencil writes. */
    notes: z.optional(list(line(40), 1, 4)),
  }),
  view('desk', {
    /** What the donkey is making. A prize cup for itself if left out. */
    thing: z.optional(thing),
    /** The label on it. */
    label: z.optional(line(20)),
    /** Cross-stitched, in a frame on the wall. */
    motto: z.optional(line(40)),
  }),
]);

export const RIVAL_WORDS = {
  rivalOpen: 'Pull off the tape',
  rivalEars: 'The ears',
  rivalNose: 'The nose',
  rivalSign: 'The sign',
  rivalTail: 'The tail',
  /** What the cat has written on the sign round its neck. It cannot spell. */
  rivalSpelt: 'Clorde',
  rivalMe: 'That is not me.',
  rivalPencil: 'The red pencil',
  rivalCat: 'The cat',
  rivalDonkey: 'The donkey',
  rivalMade: 'What the donkey is making',
  rivalGlue: 'Careful. The glue is not dry.',
} as const;
