import { type Outline, nudge, toPath } from '../../cut.js';
import { HEX, type InkName } from '../../ink.js';
import { EM, direct, excerpt, fromRight, headline, laid, metrics, pieces, remembered, variant, wide as widthOf, words as wordsIn } from '../../lettering.js';
import { type Point, clamp, hash } from '../../math.js';

/** Headline type for posters. It takes any line in any script, breaks it well and sets it as large as it will go. */

export type Pen = CanvasRenderingContext2D;

/** Letters the scissor fonts have. */
const OURS = /^[ -~\u00a0-\u017f\u01a0\u01a1\u01af\u01b0\u0218-\u021b\u1e80-\u1ef9\u2010-\u2026\u20ac]+$/;
/** Scripts that nearly every machine has in a black weight. All others are fattened with a stroke this wide. */
const HEAVY = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const FATTEN = 46;
/** What the reader's own machine brings along has no narrow cut, so it is squeezed. */
const SQUEEZE = 0.8;

const canvas = document.createElement('canvas');
const found = canvas.getContext('2d', { willReadFrequently: true });

const measuring = (): Pen => {
  if (!found) throw new Error('No 2D canvas');
  return found;
};

// ---------------------------------------------------------------- Scissors for letters nobody has cut yet

/** Texels to an em while a letter is traced, and how far a straight cut may stray from it. */
const FINE = 200;
const STRAY = 1.7;

/** Follows the edge between inside and outside, one step to a texel. */
const edges = (inside: (x: number, y: number) => boolean, w: number, h: number): Point[][] => {
  const next = new Map<number, number[]>();
  const id = (x: number, y: number): number => y * (w + 1) + x;
  const add = (from: number, to: number): void => {
    const all = next.get(from);
    if (all) all.push(to);
    else next.set(from, [to]);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) add(id(x, y), id(x + 1, y));
      if (!inside(x + 1, y)) add(id(x + 1, y), id(x + 1, y + 1));
      if (!inside(x, y + 1)) add(id(x + 1, y + 1), id(x, y + 1));
      if (!inside(x - 1, y)) add(id(x, y + 1), id(x, y));
    }
  const loops: Point[][] = [];
  for (const start of next.keys()) {
    const loop: Point[] = [];
    let at = start;
    for (let to = next.get(at)?.pop(); to !== undefined; to = next.get(at)?.pop()) {
      loop.push([at % (w + 1), Math.floor(at / (w + 1))]);
      at = to;
    }
    if (loop.length > 3) loops.push(loop);
  }
  return loops;
};

/** Leaves out every point that a straight cut would pass close enough to anyway. */
const straightened = (line: readonly Point[], stray: number): Point[] => {
  const [a, b] = [line[0], line.at(-1)];
  if (!a || !b || line.length < 3) return [...line];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy) || 1;
  let far = 0;
  let worst = stray;
  line.forEach(([x, y], i) => {
    const d = Math.abs(dx * (y - a[1]) - dy * (x - a[0])) / l;
    if (d > worst) [far, worst] = [i, d];
  });
  return far ? [...straightened(line.slice(0, far + 1), stray).slice(0, -1), ...straightened(line.slice(far), stray)] : [a, b];
};

const cutLoop = (loop: readonly Point[], stray: number): Outline => {
  const [x0, y0] = loop[0] ?? [0, 0];
  const half = loop.reduce((best, [x, y], i) => {
    const [bx, by] = loop[best] ?? [x0, y0];
    return Math.hypot(x - x0, y - y0) > Math.hypot(bx - x0, by - y0) ? i : best;
  }, 0);
  return [...straightened(loop.slice(0, half + 1), stray).slice(0, -1), ...straightened([...loop.slice(half), [x0, y0]], stray).slice(0, -1)];
};

const snipped = new Map<string, Path2D>();

/** The outline of anything the reader's own fonts can write, cut again with straight scissors so that it goes with the rest. */
const snip = (text: string): Path2D => {
  const known = snipped.get(text);
  if (known) return known;
  const pen = measuring();
  const font = headline(true, FINE);
  const m = metrics(text, font);
  const fat = HEAVY.test(text) ? 0 : (FATTEN * FINE) / EM;
  const edge = 3 + Math.ceil(fat);
  const [left, up] = [Math.ceil(m.actualBoundingBoxLeft) + edge, Math.ceil(m.actualBoundingBoxAscent) + edge];
  const [w, h] = [Math.ceil(m.actualBoundingBoxRight) + left + edge, Math.ceil(m.actualBoundingBoxDescent) + up + edge];
  if (canvas.width < w || canvas.height < h) [canvas.width, canvas.height] = [Math.max(canvas.width, w), Math.max(canvas.height, h)];
  pen.clearRect(0, 0, w, h);
  pen.font = font;
  direct(pen, text);
  pen.fillStyle = pen.strokeStyle = '#000';
  pen.fillText(text, left, up);
  if (fat) {
    pen.lineWidth = fat;
    pen.lineJoin = 'round';
    pen.strokeText(text, left, up);
  }
  const { data } = pen.getImageData(0, 0, w, h);
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && (data[(y * w + x) * 4 + 3] ?? 0) > 127;
  const k = EM / FINE;
  const outlines = edges(inside, w, h).map((loop, i) => nudge(cutLoop(loop, STRAY).map(([x, y]): Point => [(x - left) * k, (y - up) * k]), 3, i + 1)).filter((o) => o.length > 2);
  const path = toPath(outlines);
  snipped.set(text, path);
  return path;
};

// ---------------------------------------------------------------- Rows

interface Piece {
  readonly text: string;
  readonly middle: number;
  readonly wide: number;
  /** One of ours, in three cuts. Everything else is traced. */
  readonly own: boolean;
}

/** One row of a headline. */
export interface Row {
  readonly text: string;
  readonly narrow: boolean;
  readonly pieces: readonly Piece[];
  readonly wide: number;
  /** How far the ink really goes above and below the baseline. */
  readonly up: number;
  readonly down: number;
}

export const rowOf = remembered((text, narrow): Row => {
  const { pieces: all, wide } = laid(text, narrow);
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = metrics(text, headline(narrow));
  const cut: Piece[] = [];
  let at = 0;
  [...all].sort((a, b) => a.pen - b.pen).forEach(({ text: piece, pen }, i, row) => {
    const own = OURS.test(piece);
    const w = ((row[i + 1]?.pen ?? wide) - pen) * (narrow && !own ? SQUEEZE : 1);
    if (piece.trim()) cut.push({ text: piece, middle: at + w / 2, wide: w, own });
    at += w;
  });
  return { text, narrow, pieces: cut, wide: at, up, down };
});

interface Setting {
  readonly ink: InkName;
  readonly turn?: number;
  /** How far single letters lean and hop. */
  readonly loose?: number;
  /** Stretches the row to exactly this width. */
  readonly wide?: number;
  /** Stretches the letters upwards, one number or a different one along the row. */
  readonly tall?: number | ((along: number) => number);
  readonly align?: 'left' | 'middle' | 'right';
  /** Which cuts to begin with, so that two rows never look alike. */
  readonly cut?: number;
  /** A rim of another paper round every letter. */
  readonly rim?: readonly [InkName, number];
}

/** Sets a row letter by letter, by hand. `y` is the baseline. */
export const set = (c: Pen, { pieces: all, wide: natural, narrow }: Row, x: number, y: number, size: number, { ink, turn = 0, loose = 0.05, wide, tall = 1, align = 'left', cut = 0, rim }: Setting): void => {
  const k = size / EM;
  const sx = wide ? wide / (natural * k) : 1;
  const left = align === 'left' ? 0 : -natural * k * sx * (align === 'right' ? 1 : 0.5);
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.font = headline(narrow);
  c.textAlign = 'left';
  const each = (way: 'fill' | 'stroke'): void =>
    all.forEach(({ text, middle, wide: w, own }, i) => {
      const hop = own || all.length > 1 ? loose : 0;
      c.save();
      c.translate(left + middle * k * sx, (hash(i, cut + 3) - 0.5) * hop * size * 0.5);
      c.rotate((hash(i, cut + 1) - 0.5) * 2 * hop);
      c.scale(k * sx, k * (typeof tall === 'number' ? tall : tall(clamp(middle / natural))));
      if (own) c[way === 'fill' ? 'fillText' : 'strokeText'](variant(text, cut + i), -w / 2, 0);
      else {
        if (narrow) c.scale(SQUEEZE, 1);
        c.translate(-w / 2 / (narrow ? SQUEEZE : 1), 0);
        if (way === 'fill') c.fill(snip(text), 'evenodd');
        else c.stroke(snip(text));
      }
      c.restore();
    });
  if (rim) {
    c.strokeStyle = HEX[rim[0]];
    c.lineWidth = rim[1] / k;
    c.lineJoin = 'bevel';
    each('stroke');
  }
  c.fillStyle = HEX[ink];
  each('fill');
  c.restore();
};

// ---------------------------------------------------------------- Words, and where a line breaks

export interface Word {
  readonly text: string;
  /** Stands right against the one before, without a space. */
  readonly tight: boolean;
  /** Cut off in the middle of a word. If a row ends here it needs a hyphen. */
  readonly halved?: boolean;
}

const LONGEST = 16;

/** A word too long for any poster is cut where somebody with scissors would cut it. */
const chopped = (word: string, tight: boolean): readonly Word[] =>
  (word.length > LONGEST ? word.split(/(?<=[-/_.@])(?=.{3})/) : [word]).flatMap((part, n) => {
    const letters = pieces(part);
    const many = letters.length > LONGEST ? Math.ceil(letters.length / 11) : 1;
    const at = (i: number): number => Math.round((i / many) * letters.length);
    return Array.from({ length: many }, (_, i) => ({ text: letters.slice(at(i), at(i + 1)).join(''), tight: tight || n + i > 0, halved: i < many - 1 }));
  });

export const wordsOf = (line: string): readonly Word[] =>
  wordsIn(line.normalize('NFC').trim()).flatMap((word, i, all) => chopped(word.trim(), i > 0 && !/\s$/.test(all[i - 1] ?? '')));

const spoken = (words: readonly Word[]): string => `${words.reduce((all, { text, tight }) => `${all}${all && !tight ? ' ' : ''}${text}`, '')}${words.at(-1)?.halved ? '-' : ''}`;

/** Letters in it, counting a joined word by its characters. */
export const length = (words: readonly Word[]): number => words.reduce((n, w) => n + [...w.text].length, 0);

/** The most even way to break the words into so many rows. `share` is how wide each row should be compared to the others. */
export const broken = (words: readonly Word[], many: number, narrow: boolean, share: (row: number) => number = () => 1): readonly Row[] => {
  const n = words.length;
  const count = Math.min(many, n);
  const space = widthOf(' ', narrow) * EM;
  const ends = [0];
  words.forEach((w, i) => ends.push((ends[i] ?? 0) + (i && !w.tight ? space : 0) + rowOf(spoken([w]), narrow).wide));
  const wide = (from: number, to: number): number => (ends[to] ?? 0) - (ends[from] ?? 0) - (from && !words[from]?.tight ? space : 0);
  const shares = Array.from({ length: count }, (_, i) => share(i));
  const mean = wide(0, n) / shares.reduce((a, b) => a + b, 0);
  const best: number[][] = [[0, ...new Array<number>(n).fill(Infinity)]];
  const from: number[][] = [[]];
  for (let r = 1; r <= count; r++) {
    const line = new Array<number>(n + 1).fill(Infinity);
    const back = new Array<number>(n + 1).fill(0);
    for (let to = r; to <= n; to++)
      for (let i = r - 1; i < to; i++) {
        const cost = (best[r - 1]?.[i] ?? Infinity) + (wide(i, to) / (shares[r - 1] ?? 1) / mean - 1) ** 2;
        if (cost < (line[to] ?? Infinity)) [line[to], back[to]] = [cost, i];
      }
    best.push(line);
    from.push(back);
  }
  const out: Row[] = [];
  for (let r = count, to = n; r > 0; r--) {
    const i = from[r]?.[to] ?? 0;
    out.unshift(rowOf(excerpt(spoken(words), spoken(words.slice(0, i)), spoken(words.slice(i, to))), narrow));
    to = i;
  }
  return out;
};

/** A row with its place in the box it was fitted to, whose top left corner is (0, 0). */
interface Placed {
  readonly row: Row;
  /** Baseline. */
  readonly y: number;
  readonly size: number;
  /** Set only if it has to be stretched. */
  readonly wide?: number;
  readonly tall: number;
}

interface Fitted {
  readonly rows: readonly Placed[];
  /** How much of the box it takes up. */
  readonly h: number;
  readonly w: number;
}

const NOTHING: Fitted = { rows: [], w: 0, h: 0 };
const ROWS = 9;

interface Fitting {
  readonly narrow?: boolean;
  /** The largest size worth having. */
  readonly most?: number;
  /** Air between the ink of two rows, in ems. */
  readonly air?: number;
}

/** Every row the same size, and that as large as the box allows. */
export const even = (words: readonly Word[], w: number, h: number, { narrow = true, most = 400, air = 0.07 }: Fitting = {}): Fitted => {
  let best = NOTHING;
  let largest = 0;
  for (let many = 1; many <= Math.min(ROWS, words.length); many++) {
    const all = broken(words, many, narrow);
    const step = all.slice(1).reduce((s, row, i) => Math.max(s, (all[i]?.down ?? 0) + row.up), 0) / EM + air;
    const up = (all[0]?.up ?? 0) / EM;
    const high = up + step * (all.length - 1) + (all.at(-1)?.down ?? 0) / EM;
    const wide = Math.max(...all.map((row) => row.wide)) / EM;
    const size = Math.min(most, w / wide, h / high);
    if (size <= largest * 1.02) continue;
    largest = size;
    best = { rows: all.map((row, i) => ({ row, y: (up + step * i) * size, size, tall: 1 })), h: high * size, w: wide * size };
  }
  return best;
};

/** The same inside a round shape: `wide` says how much room there is at a height from 0 to 1. Rows go on the middle. */
export const inside = (words: readonly Word[], h: number, wide: (u: number) => number, { narrow = true, most = 400, air = 0.07 }: Fitting = {}): Fitted => {
  let best = NOTHING;
  let largest = 0;
  for (let many = 1; many <= Math.min(ROWS, words.length); many++) {
    // A row needs its room at its upper and its lower edge.
    const room = (i: number): number => Math.min(wide((i + 0.12) / many), wide((i + 0.88) / many));
    const all = broken(words, many, narrow, room);
    const step = all.slice(1).reduce((s, row, i) => Math.max(s, (all[i]?.down ?? 0) + row.up), 0) / EM + air;
    const up = (all[0]?.up ?? 0) / EM;
    const high = up + step * (all.length - 1) + (all.at(-1)?.down ?? 0) / EM;
    const size = Math.min(most, h / high, ...all.map((row, i) => (room(i) / row.wide) * EM));
    if (size <= largest * 1.02) continue;
    largest = size;
    best = { rows: all.map((row, i) => ({ row, y: (h - high * size) / 2 + (up + step * i) * size, size, tall: 1 })), h, w: wide(0.5) };
  }
  return best;
};

/** Every row stretched to the full width and the whole of it to the full height, like wood type locked into a frame. */
export const block = (words: readonly Word[], w: number, h: number, { narrow = true, air = 0.055, most = 400 }: Fitting = {}, stretch: readonly [number, number] = [0.82, 1.7]): Fitted => {
  if (!words.length) return NOTHING;
  const ideal = Math.sqrt(stretch[0] * stretch[1]);
  const tries = Array.from({ length: Math.min(ROWS, words.length) }, (_, i) => {
    const all = broken(words, i + 1, narrow);
    const sizes = all.map((row) => Math.min(most, (w / row.wide) * EM));
    const gap = air * (sizes.reduce((a, b) => a + b, 0) / sizes.length);
    const ink = all.reduce((sum, row, k) => sum + ((row.up + row.down) / EM) * (sizes[k] ?? 0), 0);
    return { all, sizes, gap, tall: (h - gap * (all.length - 1)) / ink };
  });
  const off = (tall: number): number => Math.abs(Math.log(Math.max(tall, 0.01) / ideal));
  const { all, sizes, gap, tall: wanted } = tries.reduce((a, b) => (off(b.tall) < off(a.tall) ? b : a));
  const tall = clamp(wanted, stretch[0], stretch[1]);
  let y = 0;
  const placed = all.map((row, i): Placed => {
    const size = sizes[i] ?? 0;
    y += (row.up / EM) * size * tall;
    const at = y;
    y += (row.down / EM) * size * tall + gap;
    return { row, y: at, size, wide: Math.min(w, (row.wide / EM) * size), tall };
  });
  // Too much for the box even when squashed: the whole of it steps back, letters and all.
  const high = y - gap;
  const k = Math.min(1, h / high);
  return { rows: placed.map((p) => ({ ...p, y: p.y * k, size: p.size * k, wide: (p.wide ?? w) * k })), w: w * k, h: high * k };
};

type Dressing = Omit<Setting, 'wide' | 'tall'> & { readonly envelope?: (along: number) => number };

/** Sets everything that was fitted into a box. `x` is its left edge, its middle or its right edge, whichever the rows line up on. */
export const compose = (c: Pen, { rows: all }: Fitted, x: number, y: number, how: Dressing | ((row: number) => Dressing)): void =>
  all.forEach(({ row, y: at, size, wide, tall }, i) => {
    const { envelope, cut = 0, ...rest } = typeof how === 'function' ? how(i) : how;
    set(c, row, x, y + at, size, { ...rest, cut: cut + i * 5, ...(wide ? { wide } : {}), tall: envelope ? (along) => tall * envelope(along) : tall });
  });

export const leftward = (words: readonly Word[]): boolean => fromRight(spoken(words));

/** Splits off the end of a line, which is where people put what they are really asking about. */
export const parted = (words: readonly Word[], least = 4): readonly [lead: readonly Word[], end: readonly Word[]] => {
  let from = Math.max(0, words.length - 1);
  while (from > 0 && (length(words.slice(from)) < least || words[from - 1]?.halved)) from--;
  return [words.slice(0, from), words.slice(from)];
};
