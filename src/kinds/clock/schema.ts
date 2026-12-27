import * as z from 'zod/mini';
import { chapter, line, list, thing, time, view } from '../../schema.js';

/** As much as leaves room for the picture on a phone. */
const title = line(50);
const body = z.optional(line(240));

export const clockSchema = chapter('clock', {}, [
  view('roosters', { title, body: z.optional(line(140)), roosters: list(z.strictObject({ time, what: z.optional(line(60)) }), 3, 8) }),
  view('strip', { title, body, panels: list(z.strictObject({ time, what: z.optional(line(40)) }), 3, 3) }),
  view('sun', { title, body }, 'counts.hours'),
  view('bed', { title, body, time: z.optional(time), film: z.optional(list(thing, 1, 6)) }),
  view('awake', { title, body, time: z.optional(time), label: z.optional(line(24)) }),
]);

export const CLOCK_WORDS = {
  clockRooster: 'The {time} rooster',
  clockCrow: 'Cock-a-doodle-doo.',
  clockHour: '*{from} to {to}*, {n} of {total} {unit}',
  clockQuiet: '*{from} to {to}*, nothing',
  clockPhone: 'Switch off the phone',
  clockMatch: 'Pull out the match',
} as const;
