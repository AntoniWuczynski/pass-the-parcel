import * as z from 'zod/mini';
import { chapter, day, line, list, view } from '../../schema.js';

/** As much as leaves room for the picture on a phone. */
const body = z.optional(line(300));

export const calendarSchema = chapter('calendar', {}, [
  /** `note` is the line in red under the weekday. */
  view('day', { body, date: day, note: z.optional(line(24)) }),
  /** Runs up to the day the parcel was made. Each mark is a flag. */
  view('pass', { title: line(60), body, marks: z.optional(list(z.strictObject({ date: day, label: line(24) }), 1, 4)) }),
  /** Has words of its own, and finds out by itself which stamps the parcel uses. */
  view('stamps', { title: z.optional(line(60)), body }),
]);

export const CALENDAR_WORDS = {
  calendarOff: 'Tear a leaf off',
  calendarBack: 'Put a leaf back',
  calendarBird: 'A painted bird',
  calendarCount: '*{day}*, {n} of {total} {unit}',
  calendarSilent: '*{day}*, not a word',
  calendarStamp: 'Stamp: {label}',
  calendarTitle: 'Says who?',
  calendarBody: 'Every claim in here wears a label. Tap it, and it says where the claim comes from. Tap a stamp, and it says what the label means.',
  calendarCounted: 'Somebody went through all of them. For some it was a script, for others it was me, going down a list of chats one at a time.',
  calendarEstimated: 'I had something to go on, but not enough to count. Expect it to be about right.',
  calendarTold: 'You said so yourself. I did not check.',
  calendarOpinion: 'Nobody can count this. It is only what I think, and you may well think otherwise.',
} as const;
