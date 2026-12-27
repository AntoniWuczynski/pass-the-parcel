import * as z from 'zod/mini';
import { chapter, count, ink, line, list, thing, view } from '../../schema.js';

const side = z.strictObject({ label: line(26), n: count });

export const heapSchema = chapter('heap', {
  /** What the scraps are about, biggest first. Not needed if `counts` has topics, except to choose their colours. Without `n` they are all about as big. */
  groups: z.optional(list(z.strictObject({ name: line(28), n: z.optional(count), ink: z.optional(ink) }), 2, 9)),
  /** Scraps that can be read. */
  notes: z.optional(list(line(110), 1, 60)),
}, [
  view('pile', {}),
  view('columns', {}, 'counts.topics'),
  view('shape', { thing: z.optional(thing), only: z.optional(list(line(28), 1, 8)) }),
  view('versus', { sides: z.tuple([side, side]) }),
]);

export const HEAP_WORDS = {
  heapScrap: 'One scrap of paper for every {n}',
} as const;
