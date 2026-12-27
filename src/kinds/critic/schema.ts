import * as z from 'zod/mini';
import { chapter, count, line, thing, view } from '../../schema.js';

const some = z.int().check(z.gte(1), z.lte(999999));
/** The words share a phone with the picture, and every picture here has something to say. */
const short = { title: line(60), body: z.optional(line(260)) };

export const criticSchema = chapter('critic', {
  /** What was judged. It lies on the judge's desk. A pile of paper lies there without it. */
  thing: z.optional(thing),
}, [
  /** `who` goes on the name plate. */
  view('face', { body: short.body, who: z.optional(line(24)) }),
  /** `n` judged in all, and `broken` of them not good enough. `good` and `bad` say what the two sorts are called. */
  view('wall', { ...short, n: some, broken: count, good: z.optional(line(18)), bad: z.optional(line(18)) }),
  /** The words on the two keys, 0 and 1 without them. The title is the question. */
  view('guess', { ...short, body: z.optional(line(160)), keys: z.optional(z.tuple([line(14), line(14)])) }),
  /** `for` is printed under the mark. */
  view('mark', { ...short, mark: line(3), for: z.optional(line(40)) }),
]);

export const CRITIC_WORDS = {
  criticJudge: 'The judge',
  criticTile: 'One tile for every {n}',
  criticMend: 'Stick it back together',
  criticTape: 'I can see the tape.',
  criticScore: '{hits} of {all}',
  criticCoin: 'A coin gets half.',
  criticStart: 'Press one. I have already written down which.',
  criticSoon: 'Go on. After twenty I say what I think.',
  criticLow: 'Worse than a coin. That takes effort.',
  criticChance: 'Nobody could tell you from a coin.',
  criticSome: 'You have a habit. I have found it.',
  criticHigh: 'I knew that before you did.',
} as const;
