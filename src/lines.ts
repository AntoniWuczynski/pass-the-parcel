import { words } from './lettering.js';
import { clamp } from './math.js';

/** Breaks a headline into lines the way somebody would who sets it by hand. */

export interface Word {
  /** As the parcel has it, with its stars and the space after it. */
  readonly text: string;
  /** In ems, the space in front of it and the word itself. */
  readonly gap: number;
  readonly wide: number;
}

export interface Room {
  /** In pixels, for all the lines together. */
  readonly wide: number;
  readonly high: number;
  /** The largest and the smallest the letters may be. */
  readonly most: number;
  readonly least: number;
  /** The size of the text below it. */
  readonly text: number;
  /** From one line to the next, in ems. */
  readonly lead: number;
  /** What a whole window full of headline would cost. */
  readonly thrift: number;
}

export interface Composed {
  readonly size: number;
  /** The words that begin a line. */
  readonly starts: ReadonlySet<number>;
  readonly cost: number;
}

/** Letters as wide as they are high. */
const BROAD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}]/u;
/** About how long a text is, counted in Latin letters. */
export const long = (text: string): number => Array.from(text).reduce((sum, char) => sum + (BROAD.test(char) ? 2 : 1), 0);

/** A comma, a full stop or a dash, whatever may close behind it. */
const PAUSE = /(?:[^\P{Po}"'*%&]|\p{Pd})[\p{Pe}\p{Pf}"'*]*$/u;

const NUMBER = /[\p{N}〇一二三四五六七八九十百千万]$/u;

/** The words of a title, each with the space after it and with the stars that are on it. Joined up again it is the same title. */
export const starred = (title: string): readonly string[] => {
  let at = 0;
  let open = false;
  return words(title.replace(/\*/g, '')).map((word, i, all) => {
    const from = at;
    for (let left = word.length; left > 0 || (open && title[at] === '*'); at++) {
      if (title[at] === '*') open = !open;
      else left--;
    }
    return title.slice(from, i < all.length - 1 ? at : undefined);
  });
};

/* Every fault is worth as much as setting the whole headline that much smaller, as a logarithm. */
/** A word that has a line to itself and does not fill it, or two or three tiny ones. */
const LONE = 0.3;
/** A line that ends in “a”, in “of” or in a number, so that the eye has to go on for the rest. */
const HANGING = 0.16;
/** Emphasis that goes on in the next line, or a line that begins or ends a few letters away from a comma. */
const TORN = 0.3;
/** Any break that is not after a comma or a full stop, or where the emphasis begins or ends. */
const UNPAUSED = 0.1;
/** A line that is hardly begun. */
const RAGGED = 0.3;
/** Letters no larger than the text below them. */
const SMALL = 0.6;

interface Way {
  readonly cost: number;
  readonly starts: readonly number[];
  readonly widest: number;
}

/** What it costs to begin a line with each word. */
const breaks = (all: readonly Word[]): readonly number[] => {
  const bare = all.map(({ text }) => text.replace(/\*/g, ''));
  const pauses = bare.map((text, i) => i < all.length - 1 && PAUSE.test(text.trimEnd()));
  /** From 0 to 1, how much words between a break and a comma look left behind. One alone always does. */
  const stump = (from: number, to: number): number => (to - from === 1 ? 1 : clamp((10 - long(bare.slice(from, to).join('').trim())) / 3));
  let stars = 0;
  return all.map(({ text, gap }, i) => {
    const last = all[i - 1];
    if (!last) return 0;
    stars += last.text.split('*').length - 1;
    const torn = stars % 2 ? TORN : 0;
    if (pauses[i - 1]) return torn;
    const before = pauses.lastIndexOf(true, i - 1) + 1;
    const after = pauses.indexOf(true, i) + 1;
    const end = bare[i - 1]?.trim() ?? '';
    const short = NUMBER.test(end) ? 2.4 : gap ? Math.max(0, 2.2 - long(end) ** 2 * 0.13) : 0;
    const edge = last.text.trimEnd().endsWith('*') || text.startsWith('*');
    return (edge ? 0 : UNPAUSED) + short * HANGING + torn + TORN * Math.max(before && stump(before, i), after && stump(i, after));
  });
};

/** The headline as large as it can be in the room there is, unless a little less makes better lines. */
export const compose = (all: readonly Word[], { wide, high, most, least, text, lead, thrift }: Room): Composed | null => {
  const costs = breaks(all);
  let best: Composed | null = null;
  for (let room = Math.max(...all.map((w) => w.wide)); room <= wide / least; room *= 1.04) {
    // The best way to set the words so far, for each number of words.
    let ways: (Way | undefined)[] = [{ cost: 0, starts: [], widest: 0 }];
    for (let n = 1; n <= all.length && n * lead * least <= high; n++) {
      const next: (Way | undefined)[] = [];
      ways.forEach((way, from) => {
        if (!way) return;
        let line = -(all[from]?.gap ?? 0);
        let letters = 0;
        for (let to = from; to < all.length; to++) {
          const word = all[to];
          if (!word || (to > from && all[to - 1]?.text.endsWith('\n'))) break;
          line += word.gap + word.wide;
          if (line > room) break;
          letters += long(word.text.trim());
          const few = to === from ? 1 : clamp((7 - letters) / 3);
          const lone = PAUSE.test(all[from - 1]?.text.trimEnd() ?? '') ? 0 : LONE * few * clamp(((from === 0 && all.length > 2 ? 0.9 : 0.75) - line / room) / 0.3);
          const cost = way.cost + (costs[from] ?? 0) + lone + RAGGED * (1 - line / room) ** 2;
          if (cost < (next[to + 1]?.cost ?? Infinity)) next[to + 1] = { cost, starts: [...way.starts, from], widest: Math.max(way.widest, line) };
        }
      });
      const whole = next[all.length];
      if (whole) {
        const size = Math.min(most, wide / whole.widest, high / (n * lead));
        const cost = whole.cost + Math.log(most / size) + SMALL * (text / size) ** 2 + thrift * n * lead * size;
        if (!best || cost < best.cost) best = { size, starts: new Set(whole.starts.slice(1)), cost };
      }
      ways = next;
    }
  }
  return best;
};
