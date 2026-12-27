import { HEX, type InkName } from './ink.js';
import type { Look } from './paper.js';
import type { Lettering, Stage } from './types.js';

/** Words in headline letters, whatever their length and whatever their script. What is measured here is what the scissors cut and what gets printed. */

/** A line is measured in thousandths of an em. */
export const EM = 1000;
/** Added to every space of the narrow font, which has hardly any of its own. */
const APART = 90;
/** From the middle of a capital down to the line it stands on, in ems. */
export const DROP = 0.345;
/** From one line to the next, in ems. */
const LEAD = 1.06;

/** Whatever the scissors have not cut comes from the heaviest letters the reader's own machine has. The style sheet says which those are. */
let others = '';
export const headline = (narrow: boolean, size = EM): string => {
  others ||= getComputedStyle(document.documentElement).getPropertyValue('--others');
  return `900 ${size}px ${narrow ? '"Scissors Narrow"' : 'Scissors'}, ${others}`;
};

/** Letters the headline fonts have in three cuts, two of them at code points of their own, see tools/cutfont.py. */
const CUT_THRICE = /^[!-~\u00a1-\u017f\u01a0\u01a1\u01af\u01b0]$/;
export const variant = (char: string, cut: number): string => (cut % 3 && CUT_THRICE.test(char) ? String.fromCodePoint(0xe000 + ((cut % 3) - 1) * 0x200 + (char.codePointAt(0) ?? 0)) : char);

// ---------------------------------------------------------------- Scripts

/** Scripts whose letters hang together. Their words are cut out whole. */
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Myanmar}\p{Script=Khmer}\p{Script=Tibetan}]/u;
/** Marks that nobody sees. They stand in for an Arabic letter, for any other that runs from right to left, and for one that does not. */
const [ARABIC, OTHER, LATIN] = ['\u061c', '\u200f', '\u200e'];
/** Scripts that run from right to left. */
const FROM_RIGHT = String.raw`(?!${ARABIC})[\u0640\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]`;
const LEFTWARD = new RegExp(`[${ARABIC}${OTHER}]|${FROM_RIGHT}`, 'u');
/** Such words inside a line that runs to the right. A number after them belongs to them, a full stop does not. */
const RUN = new RegExp(String.raw`(${FROM_RIGHT}(?:[^\p{L}]*(?:${FROM_RIGHT}|\p{N}))*\p{M}*)`, 'u');
/** Where a line that runs to the left is cut up: at every blank, unless there are words or numbers on both sides of it that run to the right, and before such a word if anything is stuck to the front of it. */
const ROUND = new RegExp(String.raw`(?<=(?:^|${FROM_RIGHT})[^\p{L}]*)(\s+)|(\s+)(?=[^\p{L}\p{N}]*(?:${FROM_RIGHT}|$))|(?<=${FROM_RIGHT}[^\p{L}\s]*)(?=(?!${FROM_RIGHT})\p{L})`, 'u');
/** Words that run to the right, and the signs at either end of them, which do not. A bracket in the middle may belong to one of these, and a percent sign to the number. */
const SIGNED = /^([^\p{L}\p{N}]*)(\p{L}[^\p{Ps}\p{Pe}]*[\p{L}\p{M}\p{N}])([^\p{L}\p{N}%‰]*)$/u;
/** Scripts that put no space between their words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const LETTERS = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const WORDS = new Intl.Segmenter(undefined, { granularity: 'word' });

const letters = (text: string): readonly string[] => Array.from(LETTERS.segment(text), (s) => s.segment);
/** What a text is cut into: letters, or words where the letters hang together. Joined up again it is the same text. */
export const pieces = (text: string): readonly string[] => text.split(/(\s+)/).flatMap((word) => (JOINED.test(word) ? [word] : letters(word)));

/** Whether a line begins on the right. Its first letter decides, as it does for the browser. */
export const fromRight = (text: string): boolean => LEFTWARD.test(/[\u061c\u200e\u200f\p{L}]/u.exec(text)?.[0] ?? '');
/** The mark for whatever comes next in a text from right to left. By itself it does not know what it came after, and that decides where a percent sign goes. */
const after = (before: string): string => (/\p{Script=Arabic}[^\p{L}]*$/u.test(before) ? ARABIC : OTHER);
/** A line out of a text. If anything in the text runs from right to left it gets a mark, so that it runs the way the whole text does, whatever it begins with. */
export const excerpt = (text: string, before: string, line: string): string => `${LEFTWARD.test(text) ? (fromRight(text) ? after(before) : LATIN) : ''}${line.trim()}`;
/** A canvas has to be told, or the quotation marks of an Arabic word end up on the wrong side of it. */
export const direct = (pen: CanvasRenderingContext2D, text: string): void => {
  pen.direction = LEFTWARD.test(text) ? 'rtl' : 'ltr';
  pen.textAlign = 'left';
};

// ---------------------------------------------------------------- How wide a line is

let pen: CanvasRenderingContext2D | null = null;
/** What a canvas that nobody sees says about some letters. */
export const metrics = (text: string, font: string): TextMetrics => {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) throw new Error('No 2D canvas');
  pen.font = font;
  direct(pen, text);
  return pen.measureText(text);
};
const measured = (text: string, narrow: boolean): number => metrics(text, headline(narrow)).width + (narrow ? (text.split(' ').length - 1) * APART : 0);

/** Much of this is asked for in every frame, so it is worked out once for each text. */
export const remembered = <T>(work: (text: string, narrow: boolean) => T): ((text: string, narrow?: boolean) => T) => {
  const known = new Map<string, T>();
  return (text, narrow = true) => {
    const key = `${narrow ? 'n' : 'w'}${text}`;
    let made = known.get(key);
    if (made === undefined) known.set(key, (made = work(text, narrow)));
    return made;
  };
};

/** How wide a line is, in ems. */
export const wide = remembered((text, narrow) => measured(text, narrow) / EM);

/** A line of text cut up. */
interface Line {
  readonly pieces: readonly { readonly text: string; readonly pen: number }[];
  readonly wide: number;
}

/** Where the pen stands for each piece of a line, kerning included. Each of them can be written by itself. */
export const laid = remembered((text, narrow): Line => {
  const back = fromRight(text);
  const whole = measured(text, narrow);
  const said = text.replace(/^[\u061c\u200e\u200f]/, '');
  // Whatever runs against the line stays in one piece, or 14 would turn into 41.
  const parts = back ? said.split(ROUND).flatMap((part = '') => (LEFTWARD.test(part) ? [part] : SIGNED.exec(part)?.slice(1) ?? [part])) : said.split(RUN).flatMap((part, i) => (i % 2 ? [part] : pieces(part)));
  let before = text.slice(0, text.length - said.length);
  return {
    wide: whole,
    pieces: parts.filter(Boolean).flatMap((part) => {
      const mark = after(before);
      before += part;
      const end = measured(before, narrow);
      const left = back ? whole - end : end - measured(part, narrow);
      // Words that run against the line are a line of their own.
      if (LEFTWARD.test(part) !== back && /^\p{L}.*[\p{L}\p{M}\p{N}]$/u.test(part)) return laid(part, narrow).pieces.map((piece) => ({ ...piece, pen: left + piece.pen }));
      return [{ text: back && part.trim() && !LEFTWARD.test(part) ? `${mark}${part}` : part, pen: left }];
    }),
  };
});

// ---------------------------------------------------------------- Where it may be broken

/** Goes with the word after it, unlike any other sign. */
const OPENING = /[\p{Ps}\p{Pi}]$/u;
/** So does a number, and whatever has no letter in it yet. */
const WAITING = /^[^\p{L}\p{N}]+$|[\p{Nd}第〇一二三四五六七八九十百千万]$/u;
/** Endings and little words lean on the word before. */
const LEANING = /^[\p{Script=Hiragana}ー々]+$/u;

/** Breaks words that have no space between them the way they are spoken. */
const phrases = (text: string): readonly string[] => {
  const out: string[] = [];
  for (const { segment, isWordLike } of WORDS.segment(text)) {
    const last = out.at(-1) ?? '';
    const leans = isWordLike ? LEANING.test(segment) && (last + segment).length < 8 : !OPENING.test(segment);
    if (last && (leans || WAITING.test(last))) out[out.length - 1] = last + segment;
    else out.push(segment);
  }
  return out;
};

/** What a line may be broken between, each with the space after it. Joined up again it is the same text. */
export const words = (text: string): readonly string[] => text.split(/(?<=[^\S\u00a0\u202f])/).flatMap((word) => (UNSPACED.test(word) ? phrases(word) : [word]));

/** A word cut up, except for the end of it. Nobody wants to find a full stop on a line of its own. */
const cuttings = (word: string): readonly string[] => [...letters(word).slice(0, -3), letters(word).slice(-3).join('')];

/** What nobody wants to find at the end of a line: words of one letter, or a short one behind a comma. */
const STUMP = /(?:(?<=[,.;:!?…]["'”’)]*\s+)\p{L}{1,3}|(?<=\S\s+)\p{Ll}(?:\s+\p{Ll})*)\s*$/u;

/** Fills one line after the other. Only a word that is longer than a line is cut in two. `fits` is told which line it is, in case they are not all the same. A tidy text may need a line more. */
export const broken = (text: string, fits: (line: string, n: number) => boolean, tidy = true): readonly string[] => {
  const lines = [''];
  const written = (line: string, n: number): string => excerpt(text, lines.slice(0, n).join(''), line);
  const add = (part: string): void => {
    const n = lines.length - 1;
    const line = lines[n] ?? '';
    const next = (start: string): boolean => fits(written(start, n + 1), n + 1);
    if (fits(written(`${line}${part}`, n), n)) lines[n] = `${line}${part}`;
    else if (next(part) || cuttings(part).length < 2) {
      const [stump = ''] = (tidy && STUMP.exec(line)) || [];
      const along = next(`${stump}${part}`) ? stump : '';
      lines[n] = line.slice(0, line.length - along.length);
      lines.push(`${along}${part}`);
    } else {
      if (line.trim()) lines.push('');
      cuttings(part).forEach(add);
    }
  };
  words(text).forEach(add);
  return lines.flatMap((line, n) => (line.trim() ? [written(line, n)] : []));
};

type Measure = (line: string) => number;

/** One way to break a text into lines, and how wide the longest of them is, in ems. */
interface Way {
  readonly lines: readonly string[];
  readonly wide: number;
}

/** If a line ends in a stump or in a number, the letters have to be this much larger to make up for it. */
const TORN = 1.2;

/** A text on one line, on two, on three and so on, each time in the narrowest column that will do, which makes its lines most alike. */
const poured = (text: string, measure: Measure): readonly Way[] => {
  const ways = new Map<number, Way>();
  const least = Math.max(...words(text).map((word, i, all) => measure(excerpt(text, all.slice(0, i).join(''), word))));
  const cost = ({ lines, wide }: Way): number => wide * (lines.slice(0, -1).some((line) => STUMP.test(line) || /\p{N}$/u.test(line)) ? TORN : 1);
  for (let room = measure(excerpt(text, '', text)); room >= least; ) {
    const both = [false, true].map((tidy): Way => {
      const lines = broken(text, (line) => measure(line) <= room, tidy);
      return { lines, wide: Math.max(...lines.map(measure)) };
    });
    for (const way of both) {
      const before = ways.get(way.lines.length);
      if (!before || cost(way) < cost(before)) ways.set(way.lines.length, way);
    }
    room = Math.max(...both.map(({ wide }) => wide)) - 1 / EM;
  }
  return [...ways.values()];
};
export const ways = remembered((text, narrow) => poured(text, (line) => wide(line, narrow)));

// ---------------------------------------------------------------- How large it can be

/** A text set in a box. */
export interface Setting {
  readonly lines: readonly string[];
  /** The em, in the units of the box. */
  readonly size: number;
  /** What the words really fill. */
  readonly w: number;
  readonly h: number;
  readonly narrow: boolean;
}

/** Sets lines in letters of a given size. */
export const sized = (lines: readonly string[], size: number, narrow = true): Setting => ({ lines, size, w: Math.max(...lines.map((line) => wide(line, narrow))) * size, h: lines.length * LEAD * size, narrow });

interface Fitting {
  /** On no more lines than this. */
  readonly rows?: number;
  readonly narrow?: boolean;
  readonly lead?: number;
  /** How much larger the letters have to get for one line more. */
  readonly worth?: number;
  /** For handwriting and other letters that are not those of a headline: how wide a line is, in ems. */
  readonly measure?: Measure;
}

/** Sets a text as large as a box allows, but no larger than `most`. */
export const fitted = (text: string, w: number, h: number, most: number, { rows = Infinity, narrow = true, lead = LEAD, worth = 1.15, measure }: Fitting = {}): Setting => {
  let best: Setting = { lines: [], size: 0, w: 0, h: 0, narrow };
  for (const way of measure ? poured(text, measure) : ways(text, narrow)) {
    const n = way.lines.length;
    const size = Math.min(most, w / way.wide, h / (n * lead));
    if (n <= rows && size > best.size * worth) best = { lines: way.lines, size, w: way.wide * size, h: n * lead * size, narrow };
  }
  return best;
};

/** The baseline of a line, seen from the middle of the box. */
export const baseline = ({ lines, size, h }: Setting, line: number): number => ((line + 0.5) / lines.length - 0.5) * h + DROP * size;

/** Cuts it out of paper, with its middle at (x, y). With `align` left, x is the left edge. */
export const set = (stage: Stage, setting: Setting, x: number, y: number, look: Look, { align = 'middle', cut = 0 }: Lettering = {}): void => {
  const { lines, size, w, narrow } = setting;
  lines.forEach((line, i) => {
    const far = align === 'left' && fromRight(line);
    stage.write(line, far ? x + w : x, y + baseline(setting, i), size, look, { align: far ? 'right' : align, narrow, cut: cut + i });
  });
};

/** Cuts the letters of something that will be said later, so that nothing has to be cut while it moves. */
export const ahead = (stage: Stage, text: string, narrow = true): void => {
  for (const cut of [0, 1, 2]) stage.write(text, 0, 0, 1, { a: 0 }, { narrow, cut });
};

/** Prints it on a canvas, in whatever colour that is about to use. Letter by letter, because not every browser can be told how far apart the words are. */
export const print = (c: CanvasRenderingContext2D, setting: Setting, x: number, y: number): void => {
  const { lines, size, narrow } = setting;
  const k = size / EM;
  c.save();
  c.translate(x, y);
  // Some fonts are not the same in every size, so it is written in the size that was measured.
  c.scale(k, k);
  c.font = headline(narrow);
  lines.forEach((line, i) => {
    const { pieces: all, wide: whole } = laid(line, narrow);
    all.forEach(({ text, pen: at }, n) => {
      direct(c, text);
      c.fillText(variant(text, n + i), at - whole / 2, baseline(setting, i) / k);
    });
  });
  c.restore();
};

/** Pixels to a unit in a picture of words. */
const SHARP = 3;

/** Words that have been fitted already, in the middle of a picture for `paper.print`. */
export const placard = (stage: Stage, words: Setting, w: number, h: number, ink: InkName): WebGLTexture =>
  stage.picture(Math.round(w * SHARP), Math.round(h * SHARP), (c) => {
    c.scale(SHARP, SHARP);
    c.fillStyle = HEX[ink];
    print(c, words, w / 2, h / 2);
  });
