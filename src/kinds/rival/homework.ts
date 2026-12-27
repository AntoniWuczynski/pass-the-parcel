import { broken as filled, fromRight, pieces, wide, words } from '../../lettering.js';
import { hash } from '../../math.js';

/** Works out a marked page: rows of writing, what the red pencil puts between them, and when it gets to it. */

export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** A row of writing: nobody can read it, but it has words. */
export interface Row {
  readonly y: number;
  readonly x0: number;
  readonly x1: number;
}

export interface Stroke {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Seconds after the page has begun, and how long it takes. */
  readonly at: number;
  readonly takes: number;
}

interface Note {
  /** Letters, or whole words where the letters hang together. */
  readonly parts: readonly string[];
  /** Where it starts: the left end, or the right one if it is read from there. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly wide: number;
  readonly leftward: boolean;
  readonly at: number;
  readonly takes: number;
}

export interface Marked {
  readonly rows: readonly Row[];
  readonly strokes: readonly Stroke[];
  readonly notes: readonly Note[];
  /** When all this has been written, and the mark can go in. */
  readonly done: number;
}

export const ROW = 18.4;
/** Room between lines, in ems, and before and after a note. */
const LEADING = 1.08;
const AIR = 7;
/** Where that is too much, both in ems: just enough to tell one note from the next. */
const TIGHT = [1, 0.15] as const;
/** Seconds until the pencil starts, and for all the notes together at most. */
const START = 1.3;
const LONGEST = 5.2;

export interface Broken {
  readonly lines: readonly string[];
  /** A word had to be cut in two. */
  readonly hurt: boolean;
}

/** Whether something fits into line `n`, or into a share of it. */
type Fits = (line: string, n: number, share: number) => boolean;

/** How many letters there are up to the end of each part. */
const ends = (parts: readonly string[]): readonly number[] => {
  let sum = 0;
  return parts.map((part) => (sum += part.replace(/[\s\p{Cf}]/gu, '').length));
};

/** Breaks a text into lines, between words as long as they fit. */
export const broken = (text: string, fits: Fits, share = 1): Broken => {
  const lines = filled(text, (line, n) => fits(line, n, share));
  const whole = ends(words(text));
  return { lines, hurt: ends(lines).some((end) => !whole.includes(end)) };
};

/** The same number of lines, but all of much the same length, so that no word is left over. */
export const evenly = (text: string, fits: Fits): Broken => {
  let best = broken(text, fits);
  for (let share = 0.95; share > 0.3; share -= 0.05) {
    const tighter = broken(text, fits, share);
    if (tighter.hurt !== best.hurt || tighter.lines.length !== best.lines.length) break;
    best = tighter;
  }
  return best;
};

const cross = (x: number, y: number, size: number, at: number): readonly Stroke[] => [
  { x0: x - size, y0: y - size * 0.9, x1: x + size, y1: y + size, at, takes: 0.2 },
  { x0: x + size * 0.9, y0: y - size, x1: x - size * 0.9, y1: y + size * 0.9, at: at + 0.36, takes: 0.2 },
];

interface Laid {
  readonly rows: readonly Row[];
  readonly lines: readonly { readonly text: string; readonly y: number; readonly note: number }[];
  /** It goes on beyond the end of the sheet. */
  readonly over: boolean;
  /** It does not, and no word is cut in two. */
  readonly fits: boolean;
}

/** `corner` is how much of the lower right corner is taken: its width and height. Letters are no larger than `most`, and only smaller than `least` if there is no other way. */
export const corrected = (notes: readonly string[], box: Box, corner: readonly [number, number], least: number, most: number): Marked => {
  const { x0, y0, x1, y1 } = box;
  const end = (y: number): number => (y > y1 - corner[1] ? x1 - corner[0] : x1);
  const lay = (size: number, gaps: readonly number[], tight = false, breaking = broken): Laid => {
    const [leading, air] = tight ? [TIGHT[0], Math.min(AIR, TIGHT[1] * size)] : [LEADING, AIR];
    const rows: Row[] = [];
    const lines: Laid['lines'][number][] = [];
    let y = y0;
    let hurt = false;
    gaps.forEach((gap, i) => {
      for (let n = 0; n < gap; n++, y += ROW) {
        const seed = rows.length;
        rows.push({ y: y + ROW / 2, x0: x0 + hash(seed, 1) * 7, x1: end(y + ROW) - (n === gap - 1 && gap > 1 ? (x1 - x0) * 0.42 : hash(seed, 2) * (x1 - x0) * 0.13) });
      }
      const note = notes[i];
      if (note === undefined) return;
      y += air;
      const from = y;
      const cut = breaking(note, (line, n, share) => wide(line) * size <= (end(from + (n + 1) * size * leading) - x0) * share);
      hurt ||= cut.hurt;
      for (const text of cut.lines) {
        y += size * leading;
        lines.push({ text, y: y - size * 0.22, note: i });
      }
      y += air;
    });
    return { rows, lines, over: y > y1, fits: y <= y1 && !hurt };
  };
  let size = most;
  let gaps = notes.map(() => 1).concat(notes.length ? 0 : 1);
  while (size > least && !lay(size, gaps).fits) size -= 1;
  if (notes.length && !lay(size, gaps).fits) gaps = gaps.map(() => 0);
  const tight = notes.length > 0 && !lay(size, gaps).fits;
  while (notes.length && size > least * 0.7 && !lay(size, gaps, tight).fits) size -= 1;
  // Still too much. Rather a word in two halves than letters nobody can read, but whatever it says has to be on the sheet.
  while (size > 6 && lay(size, gaps, tight).over) size -= 1;
  for (let i = 0; i < 60; i++) {
    const more = gaps.map((g, k) => (k === i % gaps.length ? g + 1 : g));
    if (lay(size, more, tight).fits) gaps = more;
  }

  const { rows, lines } = lay(size, gaps, tight, evenly);
  const strokes: Stroke[] = [];
  if (!notes.length) {
    const mid = (part: number, from: number): readonly [number, number] => {
      const row = rows[Math.floor(rows.length * part)] ?? { x0, x1, y: y0 };
      return [row.x0 + (row.x1 - row.x0) * from, row.y];
    };
    ([[0.16, 0.86, 15], [0.3, 0.12, 13], [0.46, 0.8, 17], [0.62, 0.2, 14]] as const).forEach(([part, from, large], i) => strokes.push(...cross(...mid(part, from), large, START + i * 0.9)));
    const [, y] = mid(0.78, 0);
    strokes.push({ x0: x0 + 4, y0: y + 6, x1: end(y) - 8, y1: y - 3, at: 5, takes: 0.7 }, { x0: end(y) - 14, y0: y + 6, x1: x0 + 14, y1: y + 15, at: 5.85, takes: 0.55 });
    return { rows, strokes, notes: [], done: 6.7 };
  }
  const parts = lines.map((l) => pieces(l.text));
  const each = Math.min(0.055, LONGEST / parts.flat().length);
  let at = START;
  const written = lines.map((line, i): Note => {
    if (line.note !== lines[i - 1]?.note) {
      // Something is wrong with what stands right above it.
      const row = rows.filter((r) => r.y < line.y).at(-1);
      if (row && gaps[line.note]) {
        if (line.note % 2) strokes.push(...cross(row.x0 + (row.x1 - row.x0) * 0.82, row.y, 11, at));
        else strokes.push({ x0: row.x0 - 3, y0: row.y + 9, x1: row.x0 + (row.x1 - row.x0) * 0.9, y1: row.y + 6, at, takes: 0.45 });
        at += 0.75;
      }
    }
    const own = parts[i] ?? [];
    const takes = own.length * each;
    const leftward = fromRight(line.text);
    const note = { parts: own, x: leftward ? end(line.y) : x0, y: line.y, size, wide: wide(line.text) * size, leftward, at, takes };
    at += takes + 0.18;
    return note;
  });
  return { rows, strokes, notes: written, done: at + 0.2 };
};
