import * as z from 'zod/mini';
import { chapter, line, list, thing, view } from '../../schema.js';

export const gravesSchema = chapter('graves', {
  /** Whatever was given up, the most important first, because it stands nearest. `words` are the last ones anybody said to it or about it. */
  graves: list(z.strictObject({ name: line(26), years: z.optional(line(24)), words: z.optional(line(90)), thing: z.optional(thing) }), 3, 12),
}, [
  view('graveyard', {}),
  /** The one that hardly lived. `things` are what is left of it. */
  view('brief', { name: line(26), born: line(20), died: line(20), things: z.optional(list(thing, 1, 3)) }),
  /** The one that was not dead after all. `name` is one of the graves, and its own `thing` comes with it. */
  view('visit', { name: line(26), thing: z.optional(thing), says: z.optional(line(60)) }),
  /** What is still going. */
  view('survivors', { things: list(z.strictObject({ name: line(22), thing }), 2, 6) }),
]);

export const GRAVES_WORDS = {
  gravesLight: 'The grave of {name}. Light a candle',
  gravesLit: 'The grave of {name}. The candle is lit',
  gravesSaid: '“{words}”',
  gravesBorn: 'born',
  gravesDied: 'died',
  gravesRibbon: 'The ribbon. Tie it and cut it once more',
  gravesAlive: '{name}, very much alive',
  gravesGreet: '{name}. Say good morning',
} as const;
