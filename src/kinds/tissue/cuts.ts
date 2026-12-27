import { type Outline, boundsOf, toPath } from '../../cut.js';
import type { GooseHow } from '../../goose.js';
import type { InkName } from '../../ink.js';
import type { Atlas, Bounds, Shape } from '../../sdf.js';
import type { Style } from './people.js';

/** Every picture is drawn this big, and every cut is measured on it from the top left corner. */
export const WIDE = 800;
export const HIGH = 1000;
/** How much white there is around a bit that shares its sheet with another one behind it. */
const APART = 7;
const FINE = 0.56;

/** One move of the scissors: outlines that join the piece, or outlines that are cut out of it. */
export interface Snip {
  readonly add?: readonly Outline[];
  /** Clears this much around what is added, so that it stands out from what is behind it. */
  readonly gap?: number;
  readonly out?: readonly Outline[];
  /** Clears this much more around what is cut out. */
  readonly wide?: number;
  /** The outlines make one shape, and where they overlap there is a hole. */
  readonly even?: boolean;
}

export interface Lie {
  /** Folded double, so it comes out darker. */
  readonly twice?: boolean;
  readonly s?: number;
  readonly r?: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly a?: number;
  readonly flip?: boolean;
}

/** What a moving piece is told in every frame. */
export interface Live {
  /** Seconds since the picture became whole, and 0 before that. */
  readonly t: number;
  /** Seconds since somebody last touched the picture. */
  readonly touched: number;
  /** Puts a loose piece on the picture. */
  readonly put: (shape: Shape, x: number, y: number, how?: Lie) => void;
  /** Nothing shows below this height until it is called again without one. */
  readonly under: (y?: number) => void;
}

/** Part of a picture. A picture lists them back to front. */
export interface Bit {
  /** 0 always has a sheet to itself, 7 only when there are eight. */
  readonly rank: number;
  /** The rank it moves in with when it has no sheet. Without one it stays away, and is not missed. */
  readonly into?: number;
  readonly once?: readonly Snip[];
  /** Laid over it where the tissue is folded double. */
  readonly twice?: readonly Snip[];
  /** Texels for each unit. */
  readonly fine?: number;
  readonly live?: (frame: Live) => void;
  /** Lies on top of the goose, who then shows through it. */
  readonly over?: boolean;
}

interface Pool {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly ink: InkName;
  readonly a: number;
}

interface Bird {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly how: GooseHow;
  /** She only shows between these two sides. */
  readonly within?: readonly [number, number];
}

export interface Picture {
  readonly bits: readonly Bit[];
  /** Where she is once the picture is whole. Nothing while she is somewhere else. */
  readonly goose: (t: number) => Bird | null;
  /** Light that falls through it. */
  readonly light: (t: number) => readonly Pool[];
}

export interface Drawn {
  /** The colour of each sheet, by rank. */
  readonly inks: readonly InkName[];
  readonly draw: (atlas: Atlas, style: Style) => Picture;
}

/** What is on one sheet. */
export interface Share {
  readonly once: Shape | null;
  readonly twice: Shape | null;
  readonly live: readonly ((frame: Live) => void)[];
  readonly over: boolean;
}

/** One path for each outline, or a single one for all of them if they make one shape. */
const paths = (outlines: readonly Outline[], even = false): readonly Path2D[] => (even ? [toPath(outlines)] : outlines.map((o) => toPath([o])));

const wipe = (c: CanvasRenderingContext2D, shapes: readonly Path2D[], gap: number): void => {
  c.globalCompositeOperation = 'destination-out';
  c.lineJoin = 'round';
  c.lineWidth = gap * 2;
  c.strokeStyle = '#000';
  for (const path of shapes) {
    c.fill(path, 'evenodd');
    if (gap) c.stroke(path);
  }
  c.globalCompositeOperation = 'source-over';
};

const snipped = (c: CanvasRenderingContext2D, snips: readonly Snip[]): void => {
  for (const { add = [], gap = 0, out = [], wide = 0, even } of snips) {
    const more = paths(add, even);
    if (gap) wipe(c, more, gap);
    for (const path of more) c.fill(path, 'evenodd');
    wipe(c, paths(out, even), wide);
  }
};

const added = (snips: readonly Snip[] = []): readonly Outline[] => snips.flatMap((s) => s.add ?? []);

const onSheet = (b: Bounds): Bounds => {
  const x = Math.max(b.x, 0);
  const y = Math.max(b.y, 0);
  return { x, y, w: Math.min(b.x + b.w, WIDE) - x, h: Math.min(b.y + b.h, HIGH) - y };
};

/** Cuts several bits as one sheet. The nearer ones clear a gap around themselves. Nothing leaves the sheet, and (0, 0) is its middle. */
const together = (atlas: Atlas, bits: readonly Bit[], side: 'once' | 'twice'): Shape | null => {
  const all = bits.flatMap((b) => added(b[side]));
  if (!all.length) return null;
  const { x, y, w, h } = onSheet(boundsOf(all));
  const fine = Math.max(...bits.map((b) => b.fine ?? FINE));
  return atlas.draw((c) => {
    c.save();
    c.translate(-WIDE / 2, -HIGH / 2);
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    bits.forEach((bit, i) => {
      if (i) wipe(c, paths(added(bit.once)), APART);
      snipped(c, bit[side] ?? []);
    });
    c.restore();
  }, { x: x - WIDE / 2, y: y - HIGH / 2, w, h }, Math.max(24, Math.max(w, h) * fine));
};

/** A small piece that moves, measured from its own (0, 0). `res` is its longest side in texels. */
export const loose = (atlas: Atlas, snips: readonly Snip[], res: number): Shape => atlas.draw((c) => snipped(c, snips), boundsOf(added(snips)), res);

/** Deals a picture out over some sheets. The first sheet gets the bit that matters most. */
export const dealt = (atlas: Atlas, bits: readonly Bit[], sheets: number): readonly Share[] => {
  const host = (bit: Bit): number => {
    let at: Bit | undefined = bit;
    while (at && at.rank >= sheets) at = bits.find((b) => b.rank === at?.into);
    return at?.rank ?? -1;
  };
  return Array.from({ length: sheets }, (_, rank) => {
    const mine = bits.filter((b) => host(b) === rank);
    return {
      once: together(atlas, mine, 'once'),
      twice: together(atlas, mine, 'twice'),
      live: mine.flatMap((b) => b.live ?? []),
      over: mine.some((b) => b.over),
    };
  });
};
