import * as z from 'zod/mini';
import { chapter, line, list, thing, view } from '../../schema.js';

/** What the sign beside the door says: a day, a year, a house number. A page without one leaves the last one up. */
const plate = z.optional(line(6));

export const doorSchema = chapter('door', {}, [
  /** Without a number there are nine. */
  view('locked', { plate, locks: z.optional(z.int().check(z.gte(1), z.lte(9))) }),
  view('ajar', { plate, terms: z.optional(list(line(36), 1, 5)) }),
  view('party', { plate }),
  /** Without a culprit it was the donkey. */
  view('blackout', { plate, culprit: z.optional(thing) }),
]);

export const DOOR_WORDS = {
  doorLock: 'Lock {n}. Try it',
  doorSign: 'Sign again',
  doorBall: 'The mirror ball. Start the dancing',
  doorKey: 'The golden key. Start the dancing',
  doorPlug: 'The plug. Put it back in',
} as const;
