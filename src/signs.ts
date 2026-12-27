import { type Setting, fitted as largest } from './lettering.js';

/** From one line to the next, in ems. There is more air on a sign of the journey, or of the temple, than in a headline. */
export const LEADING = 1.16;

/** On a telephone these letters are as small as anybody can read, so one line more is nearly always worth it. */
export const WORTH = 1.03;
/** A last word of one or two letters stays with the one before it. No sign ends in a lonely 4. */
const together = (text: string): string => text.replace(/ (?=\S{1,2}$)/, '\u00a0');
export const fitted = (text: string, w: number, h: number, most: number): Setting => largest(together(text), w, h, most, { lead: LEADING, worth: WORTH });
