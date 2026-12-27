import { type Outline, along, box, cut, disc, mirror, move, pts, star, strip, together } from '../../cut.js';
import { INK } from '../../ink.js';
import { type Point, TAU, clamp, hash } from '../../math.js';
import { FOCAL, type Look, type Paper, type RectLook } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';

/** What the house is made of. The doorway is 400 wide and 730 high, and (0, 0) is the foot of the hinge. */
export const DOOR = { w: 400, h: 730 } as const;

/** A band of paper along a line, a little uneven, the way scissors leave it. */
const band = (line: Outline, width: number): Outline => strip(line.map(([x, y], i) => [x, y, width * (0.86 + hash(i, 4) * 0.28)]));

const both = (outline: Outline): readonly Outline[] => [outline, mirror(outline)];

const HEART = 'M 0 -26 C 10 -52 52 -52 50 -14 C 48 14 22 32 0 52 C -22 32 -48 14 -50 -14 C -52 -52 -10 -52 0 -26 Z';
/** A signature nobody can read, and nobody's: a few loops of the pen and a tail. `high` is the size of each loop. */
const scribble = (high: readonly number[], tail: Outline): readonly Outline[] => {
  const line: Point[] = [];
  const step = 92 / high.length;
  high.forEach((h, i) => {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU;
      line.push([-58 + (i + k / 9) * step - Math.sin(a) * 11, 10 - (h / 2) * (1 + Math.cos(a))]);
    }
  });
  line.push(...tail);
  return line.slice(1).map((to, i) => strip([line[i] ?? to, to].map(([x, y]) => [x, y, 5 + hash(i, 2) * 2])));
};

export const cutParts = (atlas: Atlas) => {
  const poly = (list: string, res: number, by = 0): Shape => cut(atlas, [pts(list, by)], res);
  const curve = (d: string, res: number, step = 10, seed = 1): Shape => cut(atlas, along(d, step, 0.6, seed), res);
  return {
    beam: cut(atlas, [[[-7, 0], [7, 0], [148, 480], [128, 522], [76, 552], [4, 562], [-70, 550], [-124, 520], [-146, 478]]], 440),
    rays: cut(atlas, [star(13, 640, 190, 0.05, 6)], 320),
    key: cut(atlas, [
      ...along('M -14 116 C -70 112 -84 52 -62 18 C -34 -16 34 -16 62 18 C 84 52 70 112 16 116 L 15 312 L 74 308 L 76 336 L 46 340 L 48 356 L 76 354 L 74 388 L -14 390 Z', 11, 0.4, 5),
      pts('0,18 15,42 0,60 -15,42'), ...both(pts('26,30 20,56 46,60 50,40')), ...both(pts('10,72 14,98 44,90 42,72')),
    ], 300),
    arch: poly('-72,150 -72,-104 -46,-140 0,-158 46,-140 72,-104 72,150', 180, 1.5),
    skirt: poly('10,-172 -52,-150 -108,-136 -176,-150 -166,-112 -132,-72 -78,-44 -20,-30 20,-34', 190),
    // A gable cut from a folded sheet.
    crest: cut(atlas, [
      pts('-262,0 -270,-26 -214,-34 -196,-60 -160,-52 -132,-86 -92,-74 -66,-112 -34,-98 0,-142 34,-98 66,-112 92,-74 132,-86 160,-52 196,-60 214,-34 270,-26 262,0'),
      pts('0,-116 18,-84 0,-58 -18,-84'), pts('-14,-46 0,-30 14,-46 34,-22 -34,-22'),
      ...both(pts('36,-78 60,-88 72,-64 48,-54')), ...both(pts('56,-42 104,-58 128,-22 60,-18')), ...both(pts('112,-60 138,-66 160,-34 142,-26')), ...both(pts('178,-40 196,-42 206,-20 178,-18')),
    ], 320),
    hem: cut(atlas, [band([[-172, -152], [-166, -114], [-132, -74], [-78, -46], [-20, -34], [16, -36]], 20)], 170),
    wheel: cut(atlas, [disc(64, 13, 0.025, 4)], 120),
    lockBody: poly('-58,-40 -48,-50 50,-48 58,-38 54,46 42,54 -44,52 -56,42', 120),
    heart: curve(HEART, 120, 9),
    shackle: cut(atlas, [band([[-28, 30], [-30, -14], [-20, -38], [0, -46], [20, -38], [30, -14], [28, 30]], 15)], 110),
    cat: cut(atlas, [move(box(112, 122, 2.5, 7), 0, 61)], 100),
    dial: cut(atlas, [disc(49, 12, 0.03, 6)], 100),
    ring: cut(atlas, [disc(38, 11, 0.03, 3), disc(25, 11, 0.05, 5)], 90),
    pen: poly('-8,-58 8,-60 7,40 0,62 -7,40', 90),
    torch: poly('-13,-40 13,-40 14,6 28,34 -28,34 -14,6', 90),
    plug: poly('-60,-38 28,-46 54,-30 56,30 30,46 -60,40 -78,16 -78,-14', 130),
    shade: poly('-26,-42 24,-44 66,22 -68,24', 110),
    smallKey: cut(atlas, [disc(17, 8, 0.05, 4), disc(8, 6, 0.05, 6), pts('-4,15 4,15 4,48 16,48 16,60 -4,60')], 70),
    flame: curve('M 0 -44 C 16 -22 20 -8 10 6 C 4 12 -6 12 -11 5 C -20 -10 -8 -20 0 -44 Z', 70, 7),
    spill: poly('0,0 400,0 520,150 -120,156', 180),
    keyhole: poly('-9,-20 0,-25 10,-20 13,-9 6,0 13,26 -13,26 -6,0 -13,-9', 60),
    hub: cut(atlas, [disc(21, 8, 0.05, 9)], 50),
    link: cut(atlas, [pts('-17,-7 -11,-12 11,-12 17,-6 17,6 11,12 -11,12 -17,7'), pts('-9,-4 9,-4 9,4 -9,4')], 60),
    mat: cut(atlas, [pts('-190,-30 -180,-38 176,-40 190,-28 206,26 196,36 -198,38 -210,24')], 220),
    flap: cut(atlas, [move(box(178, 50, 1.5, 4), 0, 25)], 120),
    scribbles: [
      scribble([44, 24, 30, 16, 12], pts('44,8 68,2')),
      scribble([20, 46, 16, 22, 10], pts('46,2 68,-8')),
      scribble([30, 14, 40, 12], pts('50,6 66,12 10,22 -44,19')),
    ].map((s) => together(atlas, s, 140)),
    hook: cut(atlas, [band([[0, 0], [-60, -3], [-122, 1], [-148, 4], [-156, 18], [-146, 30], [-134, 24]], 13)], 130),
    smile: cut(atlas, [band([[-66, -8], [-44, 12], [-16, 22], [16, 22], [44, 12], [66, -8]], 13)], 120),
  };
};
export type Parts = ReturnType<typeof cutParts>;

/** Pins things to the door, however far it stands open. It opens inwards, away from the eye. */
export class Leaf {
  private turn = 0;
  private c = 1;
  private s = 0;
  private k = 1;
  private readonly boards = new Map<string, Shape>();

  constructor(private readonly paper: Paper, private readonly atlas: Atlas) {}

  /** Real cut-outs, because plain rectangles are trimmed where they lie below the table. */
  private board(w: number, h: number, off: number, seed: number): Shape {
    const key = `${w}|${h}|${off}|${seed}`;
    let shape = this.boards.get(key);
    if (!shape) this.boards.set(key, (shape = cut(this.atlas, [box(w, h, off, seed)], clamp(Math.max(w, h) * 0.8, 50, 320))));
    return shape;
  }

  /** `k` is the size of the house in scene units. */
  open(turn: number, k: number): void {
    this.turn = turn;
    this.c = Math.cos(turn);
    this.s = Math.sin(turn);
    this.k = k;
  }

  private pinned(u: number, look: Look): Look {
    const shut = this.turn < 0.03;
    // Whatever it lies on turns with it, and so does its shadow.
    const sunk = u * this.s * this.k;
    return { ...look, ry: this.turn, z: (shut ? look.z ?? 3 : 1) - sunk, shade: shut ? 1 : 0, on: shut ? (look.on ?? 2) - sunk : 0 };
  }

  put(shape: Shape, u: number, v: number, look: Look): void {
    const how = this.pinned(u, look);
    if (this.turn >= 0.03) this.paper.put(shape, u * this.c + 3, v + 6, { ...how, c: INK.aubergine, c2: INK.aubergine, pattern: 'plain', a: 0.3 });
    this.paper.put(shape, u * this.c, v, how);
  }

  rect(u: number, v: number, w: number, h: number, look: RectLook): void {
    this.put(this.board(w, h, look.off ?? 2, look.seed ?? 1), u, v, look);
  }

  /** Where a point of the door appears in the plane of the wall. `ox`, `oy` is the hinge in scene units, `unit` the CSS pixels to one of them. */
  seen(u: number, v: number, ox: number, oy: number, unit: number): Point {
    const persp = FOCAL / (FOCAL + u * this.s * this.k * unit);
    return [((ox + u * this.c * this.k) * persp - ox) / this.k, ((oy + v * this.k) * persp - oy) / this.k];
  }
}

/** A cable or a chain between two points, laid down piece by piece. */
export const rope = (n: number, from: Point, by: Point, over: Point, to: Point, piece: (x: number, y: number, r: number, length: number, i: number) => void): void => {
  let [x0, y0] = from;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    const x = from[0] * a + by[0] * b + over[0] * c + to[0] * d;
    const y = from[1] * a + by[1] * b + over[1] * c + to[1] * d;
    piece((x + x0) / 2, (y + y0) / 2, Math.atan2(y - y0, x - x0), Math.hypot(x - x0, y - y0), i);
    x0 = x;
    y0 = y;
  }
};
