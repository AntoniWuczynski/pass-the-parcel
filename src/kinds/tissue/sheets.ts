import { INK, type InkName } from '../../ink.js';
import { type RGB, hash, mix3 } from '../../math.js';
import type { Rect } from '../../types.js';
import { HIGH, WIDE } from './cuts.js';

/** How the sheets are coloured, and where they lie before anybody touches them. */

const lightness = ([r, g, b]: RGB): number => r * 0.3 + g * 0.59 + b * 0.11;

/** Tissue in an ink. Never so pale that nothing shows on white, never so dark that no light comes through. */
export const tissueOf = (ink: InkName): RGB => {
  const c = INK[ink === 'white' ? 'snow' : ink];
  const least = Math.min(...c);
  if (least > 0.55) {
    // As if it lay there in several layers.
    const layers = Math.log(0.55) / Math.log(least);
    return [c[0] ** layers, c[1] ** layers, c[2] ** layers];
  }
  const light = lightness(c);
  return light < 0.33 ? mix3(c, INK.white, (0.33 - light) / (1 - light)) : c;
};

/** The same colour, dark enough to be read on white. */
export const legible = (c: RGB): RGB => {
  const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  let out = c;
  for (let i = 1; i <= 20 && linear(out[0]) * 0.2126 + linear(out[1]) * 0.7152 + linear(out[2]) * 0.0722 > 0.17; i++) out = mix3(c, INK.aubergine, i / 20);
  return out;
};

/** How different two colours are. */
export const apart = (a: InkName, b: InkName): number => {
  const [p, q] = [tissueOf(a), tissueOf(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/** Which bit of the picture goes on which sheet, by rank. A sheet with an ink of its own gets the bit that is closest to it, the others take what is left in turn. */
export const assign = (wanted: readonly (InkName | undefined)[], inks: readonly InkName[]): readonly number[] => {
  const left = wanted.map((_, rank) => rank);
  const far = (ink: InkName, rank: number): number => apart(ink, inks[rank] ?? 'white');
  const chosen = wanted.map((ink) => (ink ? left.splice(left.indexOf(left.reduce((a, b) => (far(ink, b) < far(ink, a) ? b : a))), 1)[0] : undefined));
  return chosen.map((rank) => rank ?? left.shift() ?? 0);
};

export interface Lying {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** Which end the label is stuck to: 1 is the lower one. */
  readonly end: 1 | -1;
}

/** Rows that look like somebody laid them out by hand. */
const ROWS: readonly ((n: number) => readonly number[])[] = [
  (n) => [n],
  (n) => [Math.floor(n / 2), Math.ceil(n / 2)],
  (n) => (n % 3 === 1 ? [(n - 1) / 3, (n + 2) / 3, (n - 1) / 3] : n % 3 === 2 ? [(n + 1) / 3, (n - 2) / 3, (n + 1) / 3] : [n / 3, n / 3, n / 3]),
];
const rowsOf = (n: number): readonly (readonly number[])[] => ROWS.map((rows) => rows(n)).filter((rows) => rows.every((many) => many > 0));
/** How much of a sheet has to stay clear of the next one, across and down. */
const CLEAR = [0.74, 0.82] as const;

/** How wide a name is at full size, on one line and on two. */
interface Label {
  readonly one: number;
  readonly two: number;
}

interface Layout {
  readonly k: number;
  readonly places: readonly Lying[];
  /** The size of the letters on the labels, or 0 if there are none. */
  readonly letters: number;
  /** Whether a long name goes on two lines. */
  readonly two: boolean;
}

/** How large the sheets can be in these rows. */
const scale = (rows: readonly number[], w: number, h: number): number => Math.min((w * 0.93) / (WIDE * (1 + (Math.max(...rows) - 1) * CLEAR[0])), h / (HIGH * (1.04 + (rows.length - 1) * CLEAR[1])), 0.62);

/** Where each of them lies, measured from the middle. `tab` is how high a label is, and `shift` how much of that every other sheet is moved up or down. */
const places = (rows: readonly number[], k: number, w: number, h: number, tab = 0, shift = 0): readonly Lying[] => {
  const last = rows.length - 1;
  const down = last ? Math.min((h - tab * (1.5 + shift * 2) - HIGH * k * 1.04) / last, HIGH * k * 1.06) : 0;
  let i = 0;
  return rows.flatMap((many, at) => Array.from({ length: many }, (_, col): Lying => {
    const seed = i++;
    const across = many > 1 ? Math.min((w * 0.93 - WIDE * k) / (many - 1), WIDE * k * 1.22) : 0;
    const up = (last ? col + at : Math.floor(col / 2)) % 2 ? 1 : -1;
    return {
      x: (col - (many - 1) / 2) * across + (hash(seed, 3) - 0.5) * WIDE * k * 0.06,
      y: (at - last / 2) * down + (many > 1 ? up * tab * shift : 0),
      r: ((col + at) % 2 ? 1 : -1) * (0.04 + hash(seed, 5) * 0.06),
      end: last ? (at === last ? 1 : -1) : (many - col) % 2 ? 1 : -1,
    };
  }));
};

/** Lays the sheets out in a room, as large as they will go. The lowest labels hang down and the others stick up, so that no picture is covered. Nothing if every sheet would vanish behind the labels. */
export const spread = (labels: readonly Label[], { w, h }: Rect, size: number, least: number): Layout | null => {
  const tries = rowsOf(labels.length).flatMap((rows) => [false, true].flatMap((two) => [0.2, 0.66].flatMap((shift) => {
    const cols = Math.max(...rows);
    const fit = (letters: number): { readonly k: number; readonly tab: number } => {
      const tab = letters * (two ? 2.3 : 1.3);
      return { tab, k: scale(rows, w, h - tab * (1.5 + shift * 2)) };
    };
    const longest = (letters: number, k: number): number => Math.max(...labels.map((l) => (two && l.one > WIDE * k ? l.two : l.one))) * (letters / size) + letters * 0.9;
    const first = fit(size);
    const letters = Math.min(size, Math.max(least, (size * WIDE * first.k * 1.05) / longest(size, first.k)));
    const { k, tab } = fit(letters);
    const step = cols > 1 ? Math.min((w * 0.93 - WIDE * k) / (cols - 1), WIDE * k * 1.22) : w;
    // Labels next to each other are only on one level if there is room for it, and no label is more than half as high as a sheet.
    if (k * HIGH < tab * 2 || longest(letters, k) > step * (rows.length > 1 ? 0.95 : 1.9) * (shift > 0.5 ? 2 : 1)) return [];
    return [{ rows, two, shift, letters, k, tab }];
  })));
  if (!tries.length) return null;
  const { rows, two, shift, letters, k, tab } = tries.reduce((a, b) => (b.k * (2 + b.letters / size) > a.k * (2 + a.letters / size) ? b : a));
  return { k, letters, two, places: places(rows, k, w, h, tab, shift) };
};

/** Without labels, for a room too small for a word. */
export const bare = (n: number, { w, h }: Rect): Layout => {
  const high = Math.max(h, 40);
  const rows = rowsOf(n).reduce((a, b) => (scale(b, w, high) > scale(a, w, high) ? b : a));
  const k = scale(rows, w, high);
  return { k, letters: 0, two: false, places: places(rows, k, w, high) };
};
