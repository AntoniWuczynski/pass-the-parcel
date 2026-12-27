import * as z from 'zod/mini';
import { chapter, count, line, list, thing, view } from '../../schema.js';

const some = (least: number, most: number) => z.int().check(z.gte(least), z.lte(most));
/** Shorter than elsewhere. A moon and a bed need some sky, also on a telephone. */
const body = z.optional(line(300));

export const dreamsSchema = chapter('dreams', {}, [
  /** Pulled out, a drawer shows its note. `n` is how many times the same note is in there. */
  view('drawers', { body, drawers: z.optional(list(z.strictObject({ label: line(18), note: z.optional(line(90)), n: z.optional(some(1, 60)) }), 1, 6)) }),
  /** Counts from `from`, or from nothing, up to `n`. */
  view('sheep', { body, n: some(1, 9_999_999), from: z.optional(count), label: z.optional(line(24)) }),
  /** `who` is both sender and receiver, the parcel's own name if left out. The last letter is in the innermost envelope. */
  view('envelopes', { body, who: z.optional(line(40)), letters: z.optional(list(line(60), 1, 5)) }),
  /** What the cake has been filed as. `thing` stands on top of it. */
  view('cake', { body, label: line(20), candles: z.optional(some(1, 60)), thing: z.optional(thing) }),
]);

export const DREAMS_WORDS = {
  dreamsAsleep: 'A filing cabinet, asleep',
  dreamsSheep: 'Sheep number {n}',
  dreamsAwake: 'Wake it up, so that it has to start again',
  dreamsDeeper: 'Open the next envelope',
  dreamsShut: 'Put them all back',
  dreamsMoth: 'A moth',
  dreamsLabel: 'Print another label',
  dreamsBlow: 'Blow out the candles',
} as const;
