import * as z from 'zod/mini';
import { chapter, line, view } from '../../schema.js';

/** The words share a phone with the picture, and the picture has a phrase to show. */
const body = z.optional(line(260));
const short = { title: line(60), body };

export const theatreSchema = chapter('theatre', {
  /** What they kept saying, word for word. It goes round on the belt, and typing it turns the page. */
  phrase: line(32),
  /** How often they said it. It is on the counter at the foot of the theatre. */
  n: z.optional(z.int().check(z.gte(2), z.lte(999999))),
}, [
  view('belt', short),
  view('faster', short),
  view('dark', short),
  view('asked', short),
  /** Has a title of its own if none is given. `hint` is held up to whoever does not know what to do. */
  view('yourturn', { title: z.optional(line(60)), body, hint: z.optional(line(60)) }),
]);

export const THEATRE_WORDS = {
  theatreAgain: 'Say it again',
  theatrePush: 'Give it a push',
  theatreLamp: 'Swing the lantern',
  theatreTurn: 'Your line',
  theatreType: 'Tap the sign, or type it.',
  theatreTap: 'Tap the sign.',
} as const;
