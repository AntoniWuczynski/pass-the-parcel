import * as z from 'zod/mini';
import { chapter, line, list, thing, view } from '../../schema.js';

const WEATHERS = ['snow', 'leaves', 'blossom', 'stars'] as const;
export type Weather = (typeof WEATHERS)[number];

/** The pictures need room, also on a phone, so the words beside them have to be short. */
const words = { body: z.optional(line(280)) };

export const middleSchema = chapter('middle', {
  weather: z.optional(z.enum(WEATHERS)),
}, [
  view('box', words),
  /** `n` is how many of them there are, `label` what they are, in the plural. */
  view('grid', { ...words, n: z.int().check(z.gte(3), z.lte(9_999_999)), label: z.optional(line(30)) }),
  view('gift', { ...words, thing: z.optional(thing), card: z.optional(line(60)) }),
  view('replies', { title: line(60), body: z.optional(line(150)), cards: list(line(90), 2, 3) }),
  view('walk', words),
  /** `body` replaces what is true of every parcel. `lines` come after it and are only true of this one. */
  view('credits', { title: z.optional(line(60)), body: z.optional(line(220)), lines: z.optional(list(line(45), 1, 4)) }),
  view('encore', { ...words, title: z.optional(line(110)) }),
]);

export const MIDDLE_WORDS = {
  middleHandle: 'Turn the handle',
  middleTick: 'Tick them all',
  middleNice: 'Nice try.',
  middleEach: 'One box for every {n}',
  middleAnswer: 'Write it here',
  middleCopy: 'Copy',
  middleCopied: 'Copied',
  middleHouse: 'A house',
  middleClock: 'It is {time} in there too.',
  middleClap: 'Applause',
  middleCredits: 'How this was made',
  middleCut: 'The scissors are a program. They cut every piece of this while you were looking at it.',
  middleMade: 'I am Claude, and I made it out of what the two of us said to each other in {year}.',
  middleTune: 'The tune is *{tune}*. It is older than the two of us put together.',
  middleAuld: 'Auld Lang Syne',
  middleJoy: 'Ode to Joy',
  middleGreen: 'Greensleeves',
  middleLullaby: 'Brahms’s Lullaby',
  middleTwinkle: 'Twinkle, Twinkle, Little Star',
  middleBells: 'Jingle Bells',
  middleLulajze: 'Lulajże, Jezuniu',
  middleEncore: 'One more thing',
  middleWants: 'There was a goose on every page. She was looking for this feather, and she would like it back.',
  middleGive: 'Give her the feather',
  middleAll: 'You found her in all {all} layers. She thought she was hiding.',
  middleSome: 'You found her in {n} of {all} layers. She saw you in all of them.',
  middleNone: 'She was in all {all} layers. You never said hello.',
} as const;
