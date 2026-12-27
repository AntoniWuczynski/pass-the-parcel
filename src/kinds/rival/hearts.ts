import { INK } from '../../ink.js';
import { type RGB, clamp, hash, lerp, smooth } from '../../math.js';

/** Works out where the hearts land: in heaps with a label each, round one number up to its ankles, or in a drift that nobody counted. */

export type Times = number | readonly { readonly label: string; readonly n: number }[];

interface Heart {
  readonly x: number;
  /** Above the floor, so it is negative. */
  readonly y: number;
  readonly r: number;
  readonly s: number;
  readonly c: RGB;
  /** Seconds until it leaves the hole. */
  readonly late: number;
  /** Which heap it is in. */
  readonly heap: number;
}

/** Lettering. `y` is its baseline, measured from the floor. */
export interface Sign {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly narrow: boolean;
}

/** What has to be said about a heap, and where its middle is. */
export interface Turn {
  readonly x: number;
  readonly figure: string;
  readonly label: string;
}

export interface Hearts {
  readonly hearts: readonly Heart[];
  readonly signs: readonly Sign[];
  /** If there is no room for all the lettering, one heap after the other has its turn on the line below. */
  readonly turns: readonly Turn[];
  /** The lettering stands behind the hearts. */
  readonly sunk: boolean;
  /** How far the labels hang below the floor. */
  readonly below: number;
  /** How many times one heart stands for. */
  readonly worth: number;
}

export interface Room {
  readonly x: number;
  readonly w: number;
  /** For everything, from the number on top to the label at the bottom. */
  readonly h: number;
  /** Lettering should be at least this large, and if there is no room for that, not smaller than `tiny`. */
  readonly least: number;
  readonly tiny: number;
  /** More hearts than this would only be a blur, so one has to stand for several. */
  readonly most: number;
}

export interface Pen {
  /** How wide a text is at size 1. */
  readonly wide: (text: string, narrow: boolean) => number;
  readonly number: (n: number) => string;
}

/** Seconds until the last of them is on its way. */
export const SPREAD = 2.1;
/** How high a figure is, in ems, and how much of it the hearts may hide. */
const FIGURE = 0.72;
const ANKLES = 0.09;

const sum = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0);
const mixed = (i: number): RGB => (hash(i, 5) < 0.55 ? INK.raspberry : INK.white);

/** Heaps with straight sides, steeper ones if there is little room, and mounds with round shoulders: how much shorter each row is than the lowest one. */
const HEAP = (row: number): number => row;
const STEEP = (row: number): number => Math.floor(row / 3);
const MOUND = (row: number): number => Math.floor((row * row) / 4);

/** The rows of one from the floor up, the lowest at least `base` wide. */
const rows = (count: number, shorter: typeof HEAP, base = 1): readonly number[] => {
  for (let wide = base; ; wide++) {
    const out: number[] = [];
    let left = count;
    for (let row = 0; left > 0 && wide > shorter(row); row++) {
      out.push(Math.min(left, wide - shorter(row)));
      left -= wide - shorter(row);
    }
    if (left <= 0) return out;
  }
};

/** How the hearts of a heap lie, for hearts of size 1. */
interface Pitch {
  readonly dx: number;
  readonly dy: number;
  /** The middle of the lowest row above the floor. */
  readonly lift: number;
  readonly loose: number;
}

/** A few lie side by side and can be counted. Many lie on top of each other. */
const pitch = (most: number): Pitch => {
  const loose = 1 - smooth(most, 7, 60);
  return { dx: lerp(16.6, 38, loose), dy: lerp(17, 29, loose), lift: lerp(14, 23, loose), loose };
};
const height = (all: readonly number[], { dy, lift }: Pitch): number => (all.length ? lift + (all.length - 1) * dy + 18 : 0);
/** Six make a higher heap than seven, so it is not always the largest one. */
const highest = (heaps: readonly (readonly number[])[], p: Pitch): number => Math.max(1, ...heaps.map((all) => height(all, p)));

const heaped = (all: readonly number[], x: number, u: number, { dx, dy, lift, loose }: Pitch, from: number, colour: (i: number) => RGB, heap = 0): Heart[] =>
  all.flatMap((wide, row) => Array.from({ length: wide }, (_, n): Heart => {
    const i = from + sum(all.slice(0, row)) + n;
    return {
      x: x + ((n - (wide - 1) / 2) * dx + (hash(i, 1) - 0.5) * lerp(13, 7, loose) + Math.sin(row * 0.8 + from) * lerp(4, 0, loose)) * u,
      y: (-lift - row * dy + (hash(i, 2) - 0.5) * lerp(10, 5, loose)) * u,
      r: (hash(i, 3) - 0.5) * lerp(1.5, 0.75, loose),
      s: (0.82 + hash(i, 4) * 0.28) * u,
      c: colour(i),
      late: clamp(row / 16 + hash(i, 6) * 0.35) * SPREAD * 0.75 + hash(i, 7) * 0.3,
      heap,
    };
  }));

/** Next to each other, each with the room it needs and its share of what is left over. */
const inARow = (rooms: readonly number[], x: number, w: number): readonly { readonly room: number; readonly middle: number }[] => {
  const spare = Math.max(0, w - sum(rooms)) / rooms.length;
  return rooms.map((r, i) => ({ room: r + spare, middle: x + sum(rooms.slice(0, i)) + i * spare + (r + spare) / 2 }));
};
/** Between two labels, in the size of their letters. */
const GAP = 0.42;
/** How far below the floor the labels of a line stand. */
const hung = (size: number, line: number): number => size * (0.98 + line * 0.94);
/** The labels hang in turns in up to three lines, so each needs only its share of the line. */
const share = (name: number, lines: number): number => (name + GAP) / (lines > 1 ? lines * 0.94 : 1);
/** Every label under its heap, or as far aside as it takes to keep clear of the one before and the one after it on its line. */
const apart = (middles: readonly number[], halves: readonly number[], lines: number, x: number, w: number, gap: number): readonly number[] => {
  const half = (i: number): number => halves[i] ?? 0;
  const out = [...middles];
  out.forEach((middle, i) => {
    const before = out[i - lines];
    out[i] = Math.max(middle, before === undefined ? x + half(i) : before + half(i - lines) + gap + half(i));
  });
  for (let i = out.length - 1; i >= 0; i--) {
    const after = out[i + lines];
    out[i] = Math.min(out[i] ?? x, after === undefined ? x + w - half(i) : after - half(i + lines) - gap - half(i));
  }
  return out;
};
/** How long the fullest line is, in the size of its letters. */
const longest = (names: readonly number[], lines: number): number =>
  Math.max(...[0, 1, 2].map((line) => sum(names.map((name, i) => (i % lines === line ? name + GAP : 0))))) - GAP;

/** How wide a room has to be for all the lettering, in the size of its letters. */
export const lettered = (told: Exclude<Times, number>, pen: Pen): number => {
  const names = told.map((t) => pen.wide(t.label, true));
  const rooms = told.map((t, i) => Math.max(share(names[i] ?? 0, 3), pen.wide(pen.number(t.n), true) * 1.05) + 0.2);
  return Math.max(sum(rooms), longest(names, 3));
};

const several = (told: Exclude<Times, number>, { x, w, h, least, tiny, most: hearty }: Room, pen: Pen): Hearts => {
  const worth = Math.max(1, Math.ceil(sum(told.map((t) => t.n)) / hearty));
  const counts = told.map((t) => Math.ceil(t.n / worth));
  const most = Math.max(...counts);
  const largest = told.filter((t) => told.every((other) => other.n <= t.n));
  /** The largest heap, unless there are two of them. */
  const standsOut = (i: number): boolean => largest.length === 1 && largest[0] === told[i];
  const p = pitch(most);
  const heaps = counts.map((c) => rows(c, HEAP));
  const names = told.map((t) => pen.wide(t.label, true));
  const figures = told.map((t) => pen.number(t.n));
  /** Its number is written larger, if there is room for that. */
  const proud = h > 220 ? 1.9 : 1.15;

  /** What each heap takes up. */
  const fits = (size: number, lines: number, u: number): readonly number[] =>
    heaps.map((all, i) => Math.max((all[0] ?? 0) * p.dx * u + 8, share(names[i] ?? 0, lines) * size, pen.wide(figures[i] ?? '', true) * size * 1.05 + 6));
  const tallest = (size: number, lines: number): number => Math.min(lerp(1.12, 2, p.loose), Math.max(0.1, h - size * proud * FIGURE - 8 - hung(size, lines - 1)) / highest(heaps, p));
  // Large hearts, large letters and few lines, in this order. Tiny letters only if nothing else fits.
  let best = { size: 0, lines: 1, u: 0, good: 0 };
  for (const large of [1.25, 1.12, 1, 0.9, 0.75, 0.6]) {
    if (best.good && large < 0.9) break;
    for (const lines of [1, 2, 3]) {
      const size = Math.max(tiny, least * large);
      let u = tallest(size, lines);
      while (u > 0.12 && sum(fits(size, lines, u)) > w) u *= 0.96;
      const good = u / tallest(least, 1) + large * 0.5 - lines * 0.09;
      if (good > best.good && Math.max(sum(fits(size, lines, u)), longest(names, lines) * size) <= w) best = { size, lines, u, good };
    }
  }

  if (!best.good) {
    // Too much lettering for so little room. The hearts have it to themselves, and there is one line for all of them.
    const below = hung(least * 1.35, 0);
    const { shaped, u, rooms } = [HEAP, STEEP].map((shape) => {
      const all = counts.map((c) => rows(c, shape));
      const bare = (size: number): readonly number[] => all.map((heap) => (heap[0] ?? 0) * p.dx * size + 6);
      let size = Math.min(2, (h - below - 6) / highest(all, p));
      while (size > 0.05 && sum(bare(size)) > w) size *= 0.96;
      return { shaped: all, u: size, rooms: bare(size) };
    }).reduce((a, b) => (b.u > a.u ? b : a));
    const places = inARow(rooms, x, w);
    return {
      hearts: places.flatMap(({ middle }, i) => heaped(shaped[i] ?? [], middle, u, p, i * 90, mixed, i)),
      signs: [], turns: places.map(({ middle }, i) => ({ x: middle, figure: figures[i] ?? '', label: told[i]?.label ?? '' })), sunk: false, below, worth,
    };
  }

  const { size, lines, u } = best;
  const places = inARow(fits(size, lines, u), x, w);
  const labels = apart(places.map((place) => place.middle), names.map((name) => (name * size) / 2), lines, x, w, GAP * size);
  return {
    hearts: places.flatMap(({ middle }, i) => heaped(heaps[i] ?? [], middle, u, p, i * 90, standsOut(i) ? () => INK.beetroot : mixed, i)),
    signs: places.flatMap(({ room, middle }, i): readonly Sign[] => {
      const figure = figures[i] ?? '';
      return [
        { text: told[i]?.label ?? '', x: labels[i] ?? middle, y: hung(size, i % lines), size, narrow: true },
        { text: figure, x: middle, y: -height(heaps[i] ?? [], p) * u - 7, size: Math.min(size * (standsOut(i) ? proud : 1.15), (room - 6) / pen.wide(figure, true)), narrow: true },
      ];
    }),
    turns: [], sunk: false, below: hung(size, lines - 1), worth,
  };
};

const one = (n: number, { x, w, h: whole, least, most }: Room, pen: Pen): Hearts => {
  const worth = Math.max(1, Math.ceil(n / most));
  const below = worth > 1 ? least : 0;
  const h = whole - below;
  const count = Math.ceil(n / worth);
  const p = pitch(count);
  const widest = (size: number): readonly number[] => rows(count, MOUND, clamp(Math.floor(((w * 0.96) / size - 20) / p.dx), 1, count));
  // As low and wide as it gets, or nobody could read the figure behind it.
  let u = Math.min(lerp(1.05, 2, p.loose), h / 130);
  while (height(widest(u), p) * u > h * (u > lerp(0.9, 1.4, p.loose) ? 0.24 : 0.42)) u *= 0.97;
  const heap = widest(u);
  const text = pen.number(n);
  // It stands in the hearts up to its ankles.
  const high = height(heap, p) * u;
  const size = Math.min((h - high) / (FIGURE - ANKLES), (w * 0.9) / pen.wide(text, false), 330);
  const deep = Math.max(0, high - size * ANKLES);
  const middle = x + w * 0.475;
  return { hearts: heaped(heap, middle, u, p, 0, mixed), signs: [{ text, x: middle, y: -deep, size, narrow: false }], turns: [], sunk: true, below, worth };
};

/** Blown together. No number of anything. */
const drift = ({ x, w, h }: Room): Hearts => {
  const u = clamp(h / 170, 0.5, 1);
  const across = Math.floor(w / (21 * u));
  const hearts = Array.from({ length: across }, (_, column): Heart[] => {
    const at = (column + 0.5) / across;
    const high = 1.4 + 4.4 * Math.sin(at * 7.2 + 0.2) ** 2 * lerp(0.55, 1, at);
    return Array.from({ length: Math.round(high) }, (_, row): Heart => {
      const i = column * 9 + row;
      return { x: x + (at * w) + (hash(i, 1) - 0.5) * 18 * u, y: (-16 - row * 18 - hash(i, 2) * 9) * u, r: (hash(i, 3) - 0.5) * 2.4, s: (0.85 + hash(i, 4) * 0.6) * u, c: hash(i, 5) < 0.3 ? INK.beetroot : mixed(i + 40), late: hash(i, 6) * SPREAD * 0.8, heap: 0 };
    });
  }).flat();
  return { hearts: hearts.sort((a, b) => a.y - b.y), signs: [], turns: [], sunk: false, below: 0, worth: 1 };
};

export const pour = (times: Times | undefined, room: Room, pen: Pen): Hearts =>
  times === undefined ? drift(room) : typeof times === 'number' ? one(times, room, pen) : several(times, room, pen);
