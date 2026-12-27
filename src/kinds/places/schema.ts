import * as z from 'zod/mini';
import { chapter, line, list, thing, view } from '../../schema.js';

const stop = z.strictObject({
  name: line(22),
  /** Degrees, north and east are positive. */
  lat: z.number().check(z.gte(-84), z.lte(84)),
  lon: z.number().check(z.gte(-180), z.lte(180)),
  when: z.optional(line(24)),
  note: z.optional(line(90)),
});

export const placesSchema = chapter('places', {}, [
  view('route', {
    /** In the order they were visited. Coming home counts. */
    stops: list(stop, 2, 8),
  }),
  view('island', {
    /** One paper umbrella for each day. */
    n: z.optional(z.int().check(z.gte(1), z.lte(60))),
    /** On the table nobody sat at. */
    sign: z.optional(line(16)),
    /** What else is on holiday, on sunbeds. */
    things: z.optional(list(thing, 1, 4)),
  }),
  view('border', {
    asks: line(60),
    answer: z.optional(line(60)),
    /** What they were stopped for. */
    thing: z.optional(thing),
  }),
  view('postcard', {
    text: line(160),
    to: z.optional(line(30)),
    when: z.optional(line(24)),
    stamp: z.optional(thing),
  }),
]);

export const PLACES_WORDS = {
  placesReserved: 'reserved',
  placesTable: 'The table',
  placesDrink: 'The drink',
  placesUmbrellas: 'Paper umbrellas',
  placesBarrier: 'The barrier',
  placesTurn: 'Turn the postcard over',
} as const;
