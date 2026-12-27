import type { InkName } from '../../ink.js';
import type { Thing } from '../../things/things.js';
import type { Pen, Word } from './letters.js';
import type { Tear } from './press.js';
import type { Scheme } from './schemes.js';

/** What a poster is about. */
export interface Told {
  readonly words: readonly Word[];
  readonly thing?: Thing | undefined;
  /** Set small, somewhere near the foot. */
  readonly when?: string | undefined;
  readonly seed: number;
}

/** One imaginary designer: can take any line, any thing and any main colour. */
export interface Design {
  /** The main colours it looks best in. */
  readonly inks: readonly InkName[];
  readonly draw: (c: Pen, told: Told, s: Scheme) => void;
  readonly tear: Tear;
}
