import * as z from 'zod/mini';
import { chapter, ink, line, list, thing, view } from '../../schema.js';

/** The pictures that can be on the sheets. Each comes apart into three to eight pieces. */
export const PICTURES = ['table', 'outside', 'home', 'road', 'hammock'] as const;

/** The picture is the point, also on a phone, so the words beside it have to be short. */
const words = { body: z.optional(line(280)) };

export const tissueSchema = chapter('tissue', {
  /** The things that turn out to be one, a sheet of tissue for each. `ink` also decides which bit of the picture a sheet gets. */
  sheets: list(z.strictObject({ name: line(18), when: z.optional(line(18)), line: z.optional(line(60)), ink: z.optional(ink) }), 3, 8),
  /** What they make when they lie on top of each other. The parts of a thing are dealt out over the sheets. */
  picture: z.union([z.enum(PICTURES), thing]),
}, [
  view('apart', words),
  view('together', words),
]);

export const TISSUE_WORDS = {
  tissueLay: 'Put {name} in its place',
} as const;
