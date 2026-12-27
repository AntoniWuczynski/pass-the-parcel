import * as z from 'zod/mini';
import { chapter, line, list, thing, view } from '../../schema.js';

const piece = z.strictObject({
  thing,
  /** A normal thing comes up to the person's shoulder, and people from the library are as tall as the person. */
  size: z.optional(z.enum(['small', 'normal', 'big', 'huge'])),
  /** That many of it. Twelve or more stand together as a crowd, and all the crowds of one row are mixed. */
  n: z.optional(z.int().check(z.gte(1), z.lte(99))),
  /** Drawn the other way round. */
  flip: z.optional(z.boolean()),
  /** `float` hangs it from the ceiling on two strings. */
  moves: z.optional(z.enum(['still', 'float', 'hop', 'sway'])),
  /** What it says when somebody taps it. */
  says: z.optional(line(90)),
});

/** From left to right, as they stand. */
const row = z.optional(list(piece, 1, 6));

/** The person or the donkey. They stand in the middle row, one at each end unless told otherwise. */
const actor = z.optional(z.strictObject({
  where: z.optional(z.enum(['left', 'middle', 'right'])),
  /** `push` goes for the largest thing in the middle row. */
  does: z.optional(z.enum(['stand', 'walk', 'wave', 'push', 'dance', 'sleep'])),
  says: z.optional(line(90)),
}));

/** A backdrop or a light that is left out stays as it was in the scene before. */
const scene = {
  backdrop: z.optional(z.enum(['plain', 'hills', 'field', 'town', 'sea', 'room', 'space'])),
  light: z.optional(z.enum(['day', 'evening', 'night'])),
  back: row,
  middle: row,
  front: row,
  person: actor,
  donkey: actor,
};

export const stageSchema = chapter('stage', {}, [view('one', scene), view('two', scene), view('three', scene), view('four', scene)]);

export const STAGE_WORDS = {
  stageLight: 'Change the light',
  stageLook: 'Look closer',
} as const;
