import * as z from 'zod/mini';
import { HAIR, SKIN, STYLES } from './looks.js';
import { SCHEMAS } from './kinds/schemas.js';
import { PHRASES } from './say.js';
import { count, day, line, list } from './schema.js';
import { TUNE_NAMES } from './tunes.js';

/** Everything one parcel has to be told. */

const counts = z.strictObject({
  /** What was counted, in the plural: chats, messages. */
  unit: line(24),
  from: day,
  /** One number for each day from then on. */
  days: list(count, 1, 400),
  hours: z.optional(z.array(count).check(z.length(24))),
  /** For each topic, one number for each month of the year. */
  topics: z.optional(z.record(line(28), z.array(count).check(z.length(12)))),
});
z.globalRegistry.add(counts, { id: 'counts' });

const person = z.strictObject({
  skin: z.optional(z.enum(SKIN)),
  hair: z.optional(z.enum(HAIR)),
  style: z.optional(z.enum(STYLES)),
  glasses: z.optional(z.boolean()),
  beard: z.optional(z.boolean()),
});

const HEADER = {
  year: z.int().check(z.gte(1900), z.lte(2999)),
  name: line(24),
  title: z.optional(line(60)),
  /** The day it was made. */
  date: day,
  language: z.optional(z.string().check(z.regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/))),
  cover: z.strictObject({ to: line(34), from: z.optional(line(34)), contents: line(34), weight: line(34), rules: z.optional(line(180)) }),
  about: line(900),
  counts: z.optional(counts),
  person: z.optional(person),
  tune: z.optional(z.enum(TUNE_NAMES)),
  /** Printed on the label as numbers, A is 01. Whoever types the word hears a bell. */
  secret: z.optional(z.strictObject({ word: z.string().check(z.regex(/^[A-Za-z]{3,14}$/)), found: line(160) })),
  ui: z.optional(z.partialRecord(z.enum(PHRASES), line(400))),
};

const headerSchema = z.strictObject(HEADER);
export const contentSchema = z.strictObject({ ...HEADER, layers: list(z.discriminatedUnion('kind', SCHEMAS), 2, 14) });

export type Header = z.infer<typeof headerSchema>;
export type Content = z.infer<typeof contentSchema>;
export type Chapter = Content['layers'][number];
export type Counts = z.infer<typeof counts>;
export type PersonLook = z.infer<typeof person>;
