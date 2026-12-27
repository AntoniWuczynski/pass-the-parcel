import * as z from 'zod/mini';
import { HEX, INKS, PATTERNS } from './ink.js';
import { THING_NAMES } from './things/library.js';

/** The building blocks for everything a parcel can be told. Nothing here may touch the page, because the build reads it too. */

/** Words on one line. */
export const line = (max: number) => z.string().check(z.trim(), z.minLength(1), z.maxLength(max));
/** How many of something there were. */
export const count = z.int().check(z.nonnegative());
export const amount = z.number().check(z.nonnegative());
/** A day that exists. Safari cannot open a parcel with a 30th of February in it. */
export const day = z.string().check(z.regex(/^(?!\d\d(?:[02468][1235679]|[13579][013457-9])-02-29)\d{4}-(?!(?:0[2469]|11)-31|02-30)(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/));
export const time = z.string().check(z.regex(/^([01]\d|2[0-3]):[0-5]\d$/));
export const list = <T extends z.ZodMiniType>(item: T, least: number, most: number) => z.array(item).check(z.minLength(least), z.maxLength(most));

export const ink = z.enum(INKS);
z.globalRegistry.add(ink, { id: 'ink', colours: HEX });

/** A thing by its name in the library, or drawn on the spot as cut paper. */
export const thing = z.union([
  z.enum(THING_NAMES),
  z.strictObject({
    parts: list(z.strictObject({
      d: z.string().check(z.regex(/^\s*[Mm][-+\d\s,.eEMmLlHhVvCcSsQqTtAaZz]+$/), z.maxLength(900)),
      ink,
      ink2: z.optional(ink),
      pattern: z.optional(z.enum(PATTERNS)),
      repeat: z.optional(z.number().check(z.gte(2), z.lte(80))),
    }), 1, 16),
  }),
]);
z.globalRegistry.add(thing, { id: 'thing' });

/** How a claim is known. Every claim carries one. */
export const PROOFS = ['counted', 'estimated', 'told', 'opinion'] as const;

type Shape = Readonly<Record<string, z.core.$ZodType>>;

const WORDS = {
  title: line(110),
  body: z.optional(line(700)),
  proof: z.optional(z.enum(PROOFS)),
  source: z.optional(line(500)),
};

/** One page of a chapter: the picture it wants, the words, and whatever that picture has to be told. `needs` is a path the whole parcel must have filled in. */
export const view = <const V extends string, S extends Shape>(name: V, extra: S, needs?: string) => {
  const page = z.strictObject({ view: z.literal(name), ...WORDS, ...extra });
  if (needs) z.globalRegistry.add(page, { needs });
  return page;
};

/** A kind of chapter. `pages` are the pictures it knows, in the order they have to come. Any of them may be left out. */
export const chapter = <const K extends string, S extends Shape, const P extends readonly [ReturnType<typeof view>, ...ReturnType<typeof view>[]]>(kind: K, shape: S, pages: P) => {
  const order = pages.map((p) => p.shape.view.def.values[0] ?? '');
  return z.strictObject({
    kind: z.literal(kind),
    name: line(26),
    tag: line(90),
    /** What the pattern on the wrapping paper is made of. */
    paper: z.optional(line(300)),
    /** Wrapping paper of their own: one thing, printed `n` times. */
    wrap: z.optional(z.strictObject({ thing, n: z.optional(z.int().check(z.gte(1), z.lte(150))), face: z.optional(ink), ink: z.optional(ink) })),
    ...shape,
    pages: list(z.discriminatedUnion('view', pages), 1, pages.length).check(
      z.refine((all) => all.every((p, i) => i === 0 || order.indexOf(p.view) > order.indexOf(all[i - 1]?.view ?? '')), `Pages have to come in this order, each at most once: ${order.join(', ')}`),
    ),
  });
};
