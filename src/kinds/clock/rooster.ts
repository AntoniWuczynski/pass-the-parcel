import { type Outline, along, cut, disc, star } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { type Point, clamp, lerp, mix3, wobble } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';

/** A painted rooster: pinned pieces, smaller paper on larger, feet at (0, 0), facing right, 420 units to the tip of the tail. */

const twos = (t: number): number => Math.floor(t * 12) / 12;

/** What a bird is cut from. The tail runs from the feather nearest the neck to the lowest one. */
export interface Plumage {
  readonly body: InkName;
  readonly breast: InkName;
  readonly hackle: readonly [InkName, InkName, InkName];
  readonly wing: readonly [InkName, InkName, InkName];
  readonly tail: readonly (readonly [InkName, InkName, InkName])[];
  readonly face: InkName;
}

/** One for each bird on a full fence. */
export const PLUMAGES: readonly [Plumage, ...Plumage[]] = [
  {
    body: 'poppy', breast: 'beetroot', face: 'white', hackle: ['marigold', 'raspberry', 'straw'], wing: ['cornflower', 'straw', 'poppy'],
    tail: [['bottle', 'leaf', 'straw'], ['raspberry', 'pink', 'aubergine'], ['cornflower', 'white', 'poppy'], ['marigold', 'beetroot', 'white'], ['leaf', 'mint', 'raspberry'], ['aubergine', 'lilac', 'marigold'], ['poppy', 'straw', 'bottle']],
  },
  {
    body: 'white', breast: 'straw', face: 'pink', hackle: ['bottle', 'leaf', 'white'], wing: ['raspberry', 'straw', 'bottle'],
    tail: [['raspberry', 'pink', 'white'], ['bottle', 'mint', 'poppy'], ['poppy', 'straw', 'bottle'], ['leaf', 'white', 'raspberry'], ['marigold', 'poppy', 'white'], ['cornflower', 'sky', 'straw'], ['raspberry', 'white', 'bottle']],
  },
  {
    body: 'marigold', breast: 'poppy', face: 'white', hackle: ['cornflower', 'sky', 'marigold'], wing: ['leaf', 'white', 'raspberry'],
    tail: [['cornflower', 'sky', 'marigold'], ['leaf', 'straw', 'raspberry'], ['raspberry', 'white', 'cornflower'], ['aubergine', 'marigold', 'pink'], ['cornflower', 'straw', 'poppy'], ['poppy', 'pink', 'white'], ['bottle', 'mint', 'marigold']],
  },
  {
    body: 'leaf', breast: 'bottle', face: 'white', hackle: ['straw', 'bottle', 'mint'], wing: ['bottle', 'mint', 'marigold'],
    tail: [['bottle', 'mint', 'straw'], ['marigold', 'white', 'leaf'], ['leaf', 'straw', 'bottle'], ['petrol', 'mint', 'marigold'], ['straw', 'leaf', 'white'], ['bottle', 'sky', 'straw'], ['leaf', 'mint', 'petrol']],
  },
  {
    body: 'cornflower', breast: 'petrol', face: 'white', hackle: ['lilac', 'white', 'sky'], wing: ['petrol', 'sky', 'pink'],
    tail: [['petrol', 'sky', 'pink'], ['lilac', 'white', 'cornflower'], ['cornflower', 'pink', 'petrol'], ['leaf', 'mint', 'cornflower'], ['petrol', 'lilac', 'white'], ['pink', 'raspberry', 'white'], ['cornflower', 'sky', 'petrol']],
  },
  {
    body: 'pink', breast: 'raspberry', face: 'white', hackle: ['poppy', 'tissue', 'marigold'], wing: ['beetroot', 'marigold', 'white'],
    tail: [['beetroot', 'pink', 'marigold'], ['poppy', 'tissue', 'beetroot'], ['raspberry', 'marigold', 'white'], ['lilac', 'white', 'raspberry'], ['poppy', 'straw', 'beetroot'], ['beetroot', 'poppy', 'pink'], ['marigold', 'raspberry', 'white']],
  },
  {
    body: 'raspberry', breast: 'beetroot', face: 'pink', hackle: ['marigold', 'poppy', 'straw'], wing: ['cornflower', 'straw', 'poppy'],
    tail: [['bottle', 'leaf', 'straw'], ['poppy', 'straw', 'beetroot'], ['cornflower', 'sky', 'poppy'], ['marigold', 'beetroot', 'white'], ['leaf', 'mint', 'raspberry'], ['lilac', 'aubergine', 'marigold'], ['poppy', 'pink', 'bottle']],
  },
  {
    body: 'cornflower', breast: 'aubergine', face: 'lilac', hackle: ['petrol', 'lilac', 'cornflower'], wing: ['lilac', 'petrol', 'straw'],
    tail: [['petrol', 'cornflower', 'lilac'], ['lilac', 'aubergine', 'straw'], ['cornflower', 'sky', 'petrol'], ['beetroot', 'lilac', 'straw'], ['petrol', 'mint', 'aubergine'], ['lilac', 'cornflower', 'white'], ['cornflower', 'petrol', 'lilac']],
  },
];

interface RoosterPose {
  /** 0 stands, 1 crows with everything it has. */
  readonly crow?: number;
  /** 0 awake, 1 asleep on its feet. */
  readonly sleep?: number;
  /** 1 has thought better of it: one foot up, one eye on us. */
  readonly doubt?: number;
  /** 1 hangs over the fence like washing. */
  readonly spent?: number;
  readonly z?: number;
  /** How far the colours sink into the night. */
  readonly dusk?: number;
  readonly seed?: number;
}

interface Quill {
  readonly length: number;
  readonly width: number;
  /** Radians from straight up, growing towards the back. */
  readonly lean: number;
  readonly curl: number;
}

const QUILLS: readonly Quill[] = [
  { length: 250, width: 56, lean: -0.42, curl: 1.9 },
  { length: 330, width: 66, lean: -0.24, curl: 2.15 },
  { length: 362, width: 72, lean: 0, curl: 2.2 },
  { length: 330, width: 70, lean: 0.3, curl: 2.05 },
  { length: 276, width: 64, lean: 0.62, curl: 1.8 },
  { length: 216, width: 56, lean: 0.98, curl: 1.5 },
  { length: 150, width: 46, lean: 1.36, curl: 1.15 },
];

/** A curved feather, or a narrower stretch of the same feather to lay on top of it. `teeth` snips the outer edge. */
const plume = ({ length, width, lean, curl }: Quill, from = 0, to = 1, slim = 1, teeth = 0): Outline => {
  const steps = teeth || 11;
  const fine = 60;
  const spine: Point[] = [];
  let [x, y] = [0, 0];
  for (let i = 0; i <= fine; i++) {
    spine.push([x, y]);
    const a = lean + curl * (i / fine) ** 1.25;
    x -= (Math.sin(a) * length) / fine;
    y -= (Math.cos(a) * length) / fine;
  }
  const outer: Point[] = [];
  const inner: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = lerp(from, to, u);
    const [px, py] = spine[Math.round(t * fine)] ?? [0, 0];
    const a = lean + curl * t ** 1.25;
    const half = (width / 2) * slim * (from > 0 ? Math.sin(Math.PI * clamp(u * 0.92 + 0.04)) ** 0.7 : (0.16 + 0.95 * t ** 0.9) * (1 - t ** 7) ** 0.6);
    const snip = teeth && i % 2 ? 0.45 : 1;
    outer.push([px + Math.cos(a) * half * snip, py - Math.sin(a) * half * snip]);
    if (!teeth || i % 2 === 0) inner.push([px - Math.cos(a) * half * 0.9, py + Math.sin(a) * half * 0.9]);
  }
  return [...outer, ...inner.reverse()];
};

/** A cape of long points, for the neck. */
const cape = (top: number, bottom: number, high: number, low: number, points: number, deep: number): Outline => {
  const out: Point[] = [[24 + top, high], [30 + top * 1.2, high * 0.6], [bottom * 0.9 + 6, high * 0.24], [bottom, low - deep]];
  for (let i = 0; i < points; i++) {
    const x = lerp(bottom, -bottom, (i + 0.5) / points);
    const sag = Math.cos((x / bottom) * 1.3) * 26;
    out.push([x - 3, low + sag], [lerp(bottom, -bottom, (i + 1) / points), low - deep + Math.cos((lerp(bottom, -bottom, (i + 1) / points) / bottom) * 1.3) * 26]);
  }
  out.push([-bottom * 0.86, high * 0.3], [12 - top * 1.4, high * 0.68], [22 - top, high]);
  return out;
};

/** Thin paper: far from the middle of the window a tall stack of it would come apart. */
const FLAT = 0.5;

const COMB = [[-25, -22, -0.62, 0.72], [-13, -30, -0.28, 0.98], [2, -33, 0.05, 1.12], [17, -29, 0.36, 0.92], [28, -20, 0.72, 0.62]] as const;

export class Rooster {
  private readonly tail: readonly (readonly [Shape, Shape, Shape])[];
  private readonly blades: readonly (readonly [Shape, Shape])[];
  private readonly body: Shape;
  private readonly breast: Shape;
  private readonly thigh: Shape;
  private readonly shank: Shape;
  private readonly foot: Shape;
  private readonly toes: Shape;
  private readonly hackle: readonly [Shape, Shape, Shape];
  private readonly shoulder: Shape;
  private readonly flower: readonly [Shape, Shape, Shape];
  private readonly head: Shape;
  private readonly cheek: Shape;
  private readonly finger: Shape;
  private readonly upper: Shape;
  private readonly lower: Shape;
  private readonly wattle: Shape;
  private readonly white: Shape;
  private readonly pupil: Shape;
  private readonly slit: Shape;

  constructor(atlas: Atlas) {
    const curve = (d: string, seed: number, res = 150, step = 14): Shape => cut(atlas, along(d, step, 0.8, seed), res);
    const poly = (points: Outline, res = 80): Shape => cut(atlas, [points], res);
    this.tail = QUILLS.map((q) => [poly(plume(q), 250), poly(plume(q, 0.3, 0.93, 0.62, 18), 190), poly(plume(q, 0.62, 0.9, 0.34), 80)]);
    this.blades = [
      { length: 150, width: 50, lean: 1.5, curl: 0.6 },
      { length: 142, width: 48, lean: 1.72, curl: 0.55 },
      { length: 122, width: 44, lean: 1.96, curl: 0.5 },
    ].map((q) => [poly(plume(q), 140), poly(plume(q, 0.4, 0.92, 0.5), 80)]);
    this.body = curve('M 84 -258 C 124 -226 126 -164 86 -124 C 52 -92 0 -86 -42 -106 C -88 -128 -122 -176 -130 -246 C -100 -216 -64 -206 -28 -212 C 14 -220 46 -240 84 -258 Z', 1, 240);
    this.breast = curve('M 96 -214 C 112 -176 98 -140 72 -122 C 44 -104 6 -102 -26 -112 C 8 -118 36 -128 54 -150 C 70 -170 76 -196 96 -214 Z', 2, 150, 11);
    this.thigh = curve('M -30 -14 C -26 -44 30 -44 34 -8 C 32 18 16 42 8 62 L -8 62 C -14 38 -28 16 -30 -14 Z', 3, 110, 11);
    this.shank = poly([[-7, -4], [8, -4], [6, 58], [-5, 58]], 60);
    this.toes = poly([[-7, -8], [8, -8], [9, 8], [22, 30], [14, 34], [4, 18], [6, 44], [-3, 44], [-4, 18], [-15, 34], [-21, 28], [-9, 8]], 60);
    this.foot = poly([[-6, -12], [5, -12], [12, -5], [40, -4], [41, 2], [16, 4], [30, 13], [25, 18], [4, 6], [-10, 5], [-26, 9], [-27, 3], [-10, -4], [-22, -12], [-19, -16]], 70);
    this.hackle = [poly(cape(20, 74, -128, 14, 7, 34), 180), poly(cape(18, 56, -128, -16, 6, 30), 150), poly(cape(17, 40, -126, -48, 5, 24), 120)];
    this.shoulder = curve('M 34 -10 C 40 22 10 44 -24 40 C -56 36 -76 18 -92 2 C -70 -8 -56 -30 -24 -36 C 6 -42 28 -34 34 -10 Z', 5, 130, 11);
    this.flower = [poly(star(8, 33, 21, 0.05, 3), 70), poly(star(8, 22, 12, 0.05, 5), 50), poly(disc(8, 7, 0.06, 6), 26)];
    this.head = curve('M -34 6 C -38 -22 -18 -38 6 -38 C 30 -38 42 -22 38 -2 C 34 18 20 34 0 34 C -20 34 -32 24 -34 6 Z', 7, 100, 11);
    this.cheek = curve('M -8 -22 C 16 -30 36 -18 36 0 C 32 18 14 24 0 16 C -14 8 -18 -12 -8 -22 Z', 8, 70, 9);
    this.finger = curve('M -13 8 C -18 -14 -10 -36 4 -54 C 14 -34 18 -12 13 8 Z', 9, 80, 9);
    this.upper = poly([[-8, -16], [22, -15], [42, -4], [53, 14], [31, 7], [-8, 8]], 60);
    this.lower = poly([[-8, -4], [28, 2], [37, 6], [20, 13], [-8, 13]], 50);
    this.wattle = curve('M -5 -6 C 4 -8 10 2 12 18 C 14 34 4 44 -4 42 C -14 38 -14 22 -10 8 Z', 12, 60, 8);
    this.white = poly(disc(11, 9, 0.05, 7), 44);
    this.pupil = poly(disc(5.6, 7, 0.06, 8), 28);
    this.slit = poly([[-13, -1], [0, 4], [13, -2], [12, 2], [0, 9], [-12, 3]], 40);
  }

  draw(paper: Paper, x: number, y: number, size: number, time: number, p: Plumage, { crow = 0, sleep = 0, doubt = 0, spent = 0, z = 6, dusk = 0, seed = 0 }: RoosterPose = {}): void {
    const t = twos(time);
    const put = (shape: Shape, px: number, py: number, c: InkName, up: number, on: number, turn = 0, s = 1): void => {
      look.c = dusk > 0 ? mix3(INK[c], INK.night, dusk) : INK[c];
      look.z = z + up * FLAT;
      look.on = on < 0 ? 0 : z + on * FLAT;
      look.r = turn;
      look.s = s;
      paper.put(shape, px, py, look);
    };
    const breath = wobble(time * 1.1, seed) * (1 - crow);
    // The last few twos of a crow shake.
    const shake = crow > 0.8 ? Math.sin(t * 40) * 0.035 : 0;
    paper.push(x, y, 0, size);

    const leg = (lx: number, ly: number, up: number, near: boolean): void => {
      const lift = up * 34;
      const bend = up * 0.75;
      const c = near ? p.breast : p.body;
      const dangle = spent * wobble(time * 1.3, near ? 1 : 2) * 0.05;
      paper.push(lx, ly - lift * 0.6 + spent * 92, dangle - bend);
      paper.push(0, 58 - spent * 14, bend * 2.1);
      put(this.shank, 0, 0, 'marigold', near ? 1 : -3, -1);
      put(up > 0.4 || spent > 0.5 ? this.toes : this.foot, 0, 60, 'marigold', near ? 1.5 : -2.5, -1, up * 0.3 + spent * 0.25);
      paper.pop();
      put(this.thigh, 0, 0, c, near ? 2 : -2, near ? 0 : -1);
      paper.pop();
    };
    const sink = sleep * 14 + spent * 84;
    leg(-22, -118 + sleep * 2.8, 0, false);

    paper.push(0, -110 + sink, -0.2 * crow + 0.06 * sleep + 0.1 * spent);
    paper.push(0, 110);
    this.tail.forEach(([outer, inner, eye], i) => {
      const [a, b, c] = p.tail[i % p.tail.length] ?? ['poppy', 'marigold', 'white'];
      const fan = (i - 2) * 0.05 * crow;
      const droop = (sleep + spent * 0.5) * (0.62 - i * 0.075);
      const sway = wobble(time * 0.9 + i * 0.5, seed) * 0.022;
      const turn = -(fan + droop + sway) + shake * 0.6;
      put(outer, -92 + i * 2, -206 + i * 8, a, -1 + i * 0.2, -1, turn);
      put(inner, -92 + i * 2, -206 + i * 8, b, 0.4 + i * 0.2, -1 + i * 0.2 + 0.01, turn);
      put(eye, -92 + i * 2, -206 + i * 8, c, 1.4 + i * 0.2, 0.4 + i * 0.2, turn);
    });
    put(this.body, 0, 0, p.body, 3, 0);
    put(this.breast, 0, 0, p.breast, 4, 3);

    const beatWing = crow * (0.16 + shake * 2);
    const [w0, w1, w2] = p.wing;
    paper.push(6, -192, beatWing - sleep * 0.16 - spent * 0.62 + breath * 0.012);
    this.blades.forEach(([outer, inner], i) => {
      const spread = -i * 0.14 * (crow + spent);
      put(outer, -14, 4 + i * 6, i % 2 ? w1 : w0, 7 - i, 3, spread);
      put(inner, -14, 4 + i * 6, i % 2 ? w0 : w2, 7.8 - i, 7 - i, spread);
    });
    put(this.shoulder, 0, 0, w0, 9, 5);
    put(this.flower[0], -10, 0, w2, 10, 9, 0.1);
    put(this.flower[1], -10, 0, w1, 11, 10, 0.4);
    put(this.flower[2], -10, 0, 'white', 12, 11);
    paper.pop();
    paper.pop();
    paper.pop();

    leg(26, -122 + sleep * 2.8, doubt, true);

    paper.push(0, -110 + spent * 84, -0.2 * crow + 0.1 * spent);
    paper.push(0, 110);
    const nx = 54 + sleep * 8 - crow * 2;
    const ny = -214 + sleep * 46 - crow * 30 + breath * 1.6 + spent * 10;
    paper.push(nx, ny, lerp(0, 0.3, sleep) + 0.1 * crow + doubt * -0.06 + spent * (2.62 + wobble(time * 0.8, seed) * 0.03), 1 - 0.16 * spent);
    const [h0, h1, h2] = p.hackle;
    put(this.hackle[0], 0, crow * 10, h0, 12, 4, 0.1 * crow);
    put(this.hackle[1], 0, crow * 5, h1, 13.5, 12, 0.05 * crow);
    put(this.hackle[2], 0, 0, h2, 15, 13.5);
    paper.push(25, -132, lerp(0, 0.72, sleep) - 0.78 * crow + shake + wobble(t * 0.8, seed + 2) * 0.03 * (1 - sleep) - spent * 0.5);
    COMB.forEach(([cx, cy, turn, s], i) => {
      const flop = sleep * (0.55 + i * 0.16) + spent * 0.5;
      put(this.finger, cx, cy + sleep * 3, 'poppy', 14 + i * 0.3, 0, turn * (1 + 0.16 * crow) + flop + shake * 2, s);
    });
    put(this.wattle, 14, 24, 'raspberry', 15, 13, 0.5 * crow - 0.7 * sleep + shake * 3 - 0.16 - spent);
    put(this.lower, 32, 4, 'marigold', 15, 13, 0.7 * crow + 0.3 * spent);
    put(this.upper, 30, -4, 'marigold', 16, 15, -0.24 * crow);
    put(this.head, 0, 0, h2, 17, 14);
    put(this.cheek, 0, 0, p.face, 18, 17);
    put(this.wattle, 24, 22, 'poppy', 19, 16, 0.6 * crow - 0.7 * sleep + shake * 3 - spent * 1.2);
    if (sleep > 0.6 || crow > 0.6 || spent > 0.6) put(this.slit, 12, -8, 'aubergine', 19, 18, crow > 0.6 ? Math.PI : 0, 1.1);
    else {
      const gaze = doubt > 0.5 ? 0 : 3;
      put(this.white, 12, -8, 'white', 19, 18, 0, 1 + doubt * 0.45);
      put(this.pupil, 12 + gaze, -8 - crow * 3, 'aubergine', 20, 19, 0, 1 + doubt * 0.2);
    }
    paper.pop();
    paper.pop();
    paper.pop();
    paper.pop();
    paper.pop();
  }

  /** A tail feather that has come off, quill at (x, y). */
  feather(paper: Paper, i: number, x: number, y: number, size: number, turn: number, p: Plumage, z: number, on: number): void {
    const pieces = this.tail[i % this.tail.length];
    const inks = p.tail[i % p.tail.length];
    pieces?.forEach((shape, n) => paper.put(shape, x, y, { c: INK[inks?.[n] ?? 'poppy'], z: z + n, on: n ? z + n - 1 : on, r: turn, s: size }));
  }
}

/** Reused for every piece of every bird. */
const look: { -readonly [K in keyof Look]: Look[K] } = {};
