import { type Outline, toPath } from '../cut.js';
import { HEX, type InkName, type PatternName } from '../ink.js';
import { TAU } from '../math.js';
import { edge as edgeOn } from './grounds.js';
import { type Thing, Things } from './things.js';

/** Things as a printer does them, on an ordinary 2D canvas. */

type Pen = CanvasRenderingContext2D;

const TILE = 64;
type Print = (c: Pen) => void;
const bars = (...all: readonly (readonly [number, number, number, number])[]): Print => (c) => { for (const b of all) c.fillRect(...b); };
const shapes = (...all: readonly Outline[]): Print => (c) => c.fill(toPath(all));
const spots = (...at: readonly (readonly [number, number])[]): Print => shapes(...at.map(([x, y]) => Array.from({ length: 9 }, (_, i) => [x + Math.cos((i / 9) * TAU) * 16, y + Math.sin((i / 9) * TAU) * 16] as const)));
/** One repeat of each pattern, 64 by 64. The paper shader draws the same ones on real paper. */
const PRINTS: Readonly<Record<Exclude<PatternName, 'plain'>, Print>> = {
  stripes: shapes([[0, 0], [16, 0], [0, 16]], [[48, 0], [64, 0], [64, 16], [16, 64], [0, 64], [0, 48]], [[64, 48], [64, 64], [48, 64]]),
  dots: spots([32, 32]),
  gingham: (c) => { c.globalAlpha = 0.5; bars([0, 0, 32, 64], [0, 0, 64, 32])(c); },
  ruled: bars([0, 29, 64, 6]),
  squared: bars([0, 29, 64, 5], [29, 0, 5, 64]),
  zigzag: shapes([[0, 0], [32, 29], [64, 0], [64, 32], [32, 61], [0, 32]]),
  scales: (c) => { c.lineWidth = 6; for (const [x, y] of [[32, 0], [0, 32], [64, 32], [32, 64]] as const) { c.beginPath(); c.arc(x, y, 30, 0, TAU / 2); c.stroke(); } },
  wood: bars([0, 8, 40, 3], [22, 24, 42, 3], [0, 40, 24, 3], [34, 54, 30, 3]),
  halftone: spots([16, 16], [48, 48]),
  bricks: bars([0, 0, 64, 6], [0, 32, 64, 6], [10, 0, 6, 32], [42, 32, 6, 32]),
};

export const printed = (c: Pen, name: Exclude<PatternName, 'plain'>, ink: InkName, repeat: number): CanvasPattern | null => {
  const tile = document.createElement('canvas');
  [tile.width, tile.height] = [TILE, TILE];
  const t = tile.getContext('2d');
  if (!t) return null;
  t.fillStyle = t.strokeStyle = HEX[ink];
  PRINTS[name](t);
  const pattern = c.createPattern(tile, 'repeat');
  pattern?.setTransform(new DOMMatrix().scale(repeat / TILE));
  return pattern;
};

interface Fit {
  readonly k: number;
  /** Size as it will be drawn. */
  readonly w: number;
  readonly h: number;
}

/** How large a thing can be in a box, going by what is really drawn of it. */
export const fitted = (thing: Thing, w: number, h: number): Fit => {
  const b = Things.box(thing);
  const k = Math.min(w / b.w, h / b.h);
  return { k, w: b.w * k, h: b.h * k };
};

interface Edged {
  /** The paper round it, for a thing that was cut out a little too large. */
  readonly edge?: InkName | undefined;
}

/** Makes a rubber stamp. What it prints stands on (0, 0) with its middle over it, whatever its box looks like. */
export const stamp = (thing: Thing, { edge }: Edged): Print => {
  const { x, y, w, h } = Things.box(thing);
  const paths = Things.outlines(thing).map(toPath);
  const { parts } = Things.drawing(thing);
  let made: readonly (CanvasPattern | null)[] | undefined;
  return (c) => {
    const patterns = (made ??= parts.map(({ pattern = 'plain', ink, ink2 = ink, repeat = 20 }) => (pattern === 'plain' ? null : printed(c, pattern, ink2, repeat))));
    c.save();
    c.translate(-x - w / 2, -y - h);
    if (edge) {
      [c.strokeStyle, c.lineWidth, c.lineJoin] = [HEX[edge], 15, 'round'];
      for (const path of paths) c.stroke(path);
    }
    paths.forEach((path, i) => {
      for (const paper of [HEX[parts[i]?.ink ?? 'white'], patterns[i]]) {
        if (!paper) continue;
        c.fillStyle = paper;
        c.fill(path, 'evenodd');
      }
    });
    c.restore();
  };
};

interface Picturing extends Edged {
  readonly flip?: boolean;
  readonly turn?: number;
  /** What it lies on. If the thing would get lost there it is given an edge of another paper. */
  readonly on?: InkName | readonly [InkName, ...InkName[]];
}

/** Prints a thing once, standing on (x, y). */
export const print = (c: Pen, thing: Thing, x: number, y: number, k: number, { flip = false, turn = 0, on, edge }: Picturing = {}): void => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(flip ? -k : k, k);
  stamp(thing, { edge: edge ?? (on && (typeof on === 'string' ? edgeOn(thing, on) : edgeOn(thing, ...on))) })(c);
  c.restore();
};

/** The goose, as she is printed. She stands in when there is nothing else to show. */
export const GOOSE: Thing = { parts: [
  { d: 'M-2 -32 L4 -32 L5 -2 L12 0 L-14 2 L-24 -1 L-2 -9 Z M20 -32 L26 -32 L25 -2 L32 0 L6 2 L-4 -1 L20 -9 Z', ink: 'marigold' },
  { d: 'M-55 -188 L-90 -175 L-54 -168 Z', ink: 'marigold' },
  { d: 'M-57 -180 C-60 -194 -44 -201 -32 -194 C-21 -188 -21 -173 -25 -160 C-30 -141 -27 -124 -14 -110 C4 -105 30 -105 52 -99 C68 -95 80 -106 95 -115 C95 -93 86 -67 65 -48 C45 -31 5 -28 -20 -40 C-44 -51 -56 -73 -51 -99 C-48 -120 -40 -138 -42 -154 C-44 -165 -55 -168 -57 -180 Z', ink: 'white' },
  { d: 'M-8 -92 C18 -102 54 -94 84 -80 C66 -56 34 -46 10 -52 C-6 -57 -16 -76 -8 -92 Z', ink: 'snow' },
  { d: 'M-43 -186 L-37 -188 L-35 -182 L-40 -179 Z', ink: 'aubergine' },
  { d: 'M-36 -127 L-55 -138 L-58 -115 L-36 -121 L-42 -100 L-34 -103 L-32 -119 L-26 -99 L-19 -105 L-29 -121 L-10 -113 L-12 -137 L-30 -128 Z', ink: 'raspberry' },
] };
