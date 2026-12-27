import type { Room, Turn } from '../../turning.js';
import type { Frame } from '../../types.js';
import type { Pose } from './plane.js';

/** What every picture of the chapter is told in a frame, and what it gives back. */

export interface Picture {
  /** Where the crests of the `i`th sheet of sea stand. */
  readonly sea: (i: number, room: Room) => number;
  /** Called with -1 before the sea, then after each of its sheets, and with SHEETS after the plane. */
  readonly draw: (after: number, f: Frame, turn: Turn) => void;
  readonly plane: (f: Frame, turn: Turn) => Pose;
  /** A tap that hit nothing. True if it was wanted. */
  readonly tap?: (x: number, y: number) => boolean;
  /** Called once when somebody turns to another page. */
  readonly left?: () => void;
}

export const SHEETS = 7;
