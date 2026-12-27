import * as z from 'zod/mini';
import { chapter, ink, line, list, thing, view } from '../../schema.js';

const poster = z.strictObject({
  /** Exactly what was said. This is what the poster is made of. */
  line: line(70),
  /** What the film would be about. Shown when somebody takes the poster down. */
  plot: line(170),
  /** Printed small at the foot, in words: "1 August, 06:14". */
  when: z.optional(line(28)),
  /** What stands in the middle of it. */
  thing: z.optional(thing),
  /** The main colour. Chosen to suit the neighbours if left out. */
  ink: z.optional(ink),
});

export const postersSchema = chapter('posters', {}, [
  view('column', { posters: list(poster, 3, 8) }),
]);

export const POSTERS_WORDS = {
  postersRead: 'Read the plot',
  postersBack: 'Put it back',
  postersPrevious: 'Previous poster',
  postersNext: 'Next poster',
  postersLost: 'A notice about a lost goose',
} as const;
