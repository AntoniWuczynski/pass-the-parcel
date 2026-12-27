import { type Outline, along, cut, disc, move, pts, star } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { type RGB, TAU, clamp, hash, lerp, mix3, rng, smooth } from '../../math.js';
import type { Look } from '../../paper.js';
import type { Shape } from '../../sdf.js';
import type { Pointer, Stage } from '../../types.js';
import type { Weather } from './schema.js';

/** Snow, leaves, blossom or stars: what is in the air, and the colours of everything it falls on. */

export interface Season {
  /** Behind everything while the box is there. */
  readonly air: InkName;
  readonly title: InkName;
  readonly text: InkName;
  /** The bank behind the box, and the one in front of its feet. */
  readonly banks: readonly [RGB, RGB];
  /** What comes down, or hangs up there. */
  readonly bits: readonly InkName[];
  /** Behind the town by day. */
  readonly sky: InkName;
  /** The hills in front of the town by day, from the far one to the near one. */
  readonly hills: readonly [InkName, InkName, InkName];
  /** What the hills are mixed with after dark. */
  readonly dark: InkName;
  /** In turn, and the first is on the red house as well. None is the colour of the walls below it, or of the night. */
  readonly roofs: readonly InkName[];
  readonly crowns: readonly InkName[];
  /** Lines on the ground: a box to tick, and what the feather leaves behind. */
  readonly pen: InkName;
  readonly tick: InkName;
  /** For the sun or the moon behind a thing. It gets the first one that it stands out from well enough. */
  readonly discs: readonly InkName[];
  /** Paper to write on, and the inside of a box that is waiting for a tick. */
  readonly card: InkName;
  readonly blank: RGB;
}

const after = (ink: InkName, much: number): RGB => mix3(INK.night, INK[ink], much);

export const SEASONS: Readonly<Record<Weather, Season>> = {
  snow: {
    air: 'snow', title: 'poppy', text: 'aubergine', banks: [INK.white, INK.white], bits: ['white', 'cornflower', 'white', 'sky', 'cornflower'],
    sky: 'sky', hills: ['sky', 'snow', 'white'], dark: 'cornflower', roofs: ['white'], crowns: ['bottle'], pen: 'cornflower', tick: 'poppy', discs: ['straw', 'sky', 'pink'], card: 'straw', blank: INK.white,
  },
  leaves: {
    air: 'straw', title: 'beetroot', text: 'aubergine', banks: [INK.marigold, mix3(INK.straw, INK.marigold, 0.45)], bits: ['poppy', 'beetroot', 'marigold', 'raspberry', 'bottle'],
    sky: 'sky', hills: ['leaf', 'marigold', 'straw'], dark: 'beetroot', roofs: ['beetroot', 'petrol', 'poppy', 'raspberry'], crowns: ['poppy', 'marigold', 'beetroot', 'poppy'], pen: 'beetroot', tick: 'poppy', discs: ['white', 'sky', 'lilac'], card: 'white', blank: INK.white,
  },
  blossom: {
    air: 'sky', title: 'raspberry', text: 'aubergine', banks: [INK.leaf, INK.mint], bits: ['pink', 'white', 'tissue', 'pink', 'raspberry'],
    sky: 'sky', hills: ['mint', 'leaf', 'mint'], dark: 'petrol', roofs: ['petrol', 'bottle', 'beetroot', 'raspberry'], crowns: ['pink', 'white', 'tissue', 'pink'], pen: 'bottle', tick: 'raspberry', discs: ['white', 'straw', 'lilac'], card: 'white', blank: INK.white,
  },
  stars: {
    air: 'night', title: 'straw', text: 'white', banks: [after('cornflower', 0.3), after('cornflower', 0.46)], bits: ['straw', 'white', 'straw'],
    sky: 'night', hills: ['night', 'night', 'night'], dark: 'cornflower', roofs: ['beetroot', 'petrol', 'raspberry', 'cornflower'], crowns: ['bottle', 'petrol'], pen: 'straw', tick: 'poppy', discs: ['lilac', 'straw', 'cornflower'], card: 'white', blank: after('cornflower', 0.46),
  },
};

/** Six-fold, folded and snipped. */
export const snowflake = (r: number, seed: number): Outline[] => {
  const random = rng(seed * 17);
  const [a = 0, b = 0, c = 0, d = 0, e = 0] = [0.2, 0.34, 0.62, 0.9, 1].map((k) => k * (0.92 + random() * 0.16));
  const half: readonly (readonly [number, number])[] = [[0, r * e], [0.1, r * d * 0.92], [0.34, r * c * 1.16], [0.16, r * c * 0.86], [0.36, r * b * 1.22], [0.5236, r * a]];
  const out: [number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const turn = (k / 6) * TAU;
    for (const [da, far] of half) out.push([Math.sin(turn + da) * far, -Math.cos(turn + da) * far]);
    for (const [da, far] of [...half].reverse().slice(1, -1)) out.push([Math.sin(turn + TAU / 6 - da) * far, -Math.cos(turn + TAU / 6 - da) * far]);
  }
  return [out, star(6, r * 0.13, r * 0.07, 0.02, seed)];
};

const LEAVES: readonly Outline[] = [
  pts('0,16 -1,9 -8,5 -11,-2 -7,-10 0,-16 7,-10 11,-2 8,5 1,9'),
  pts('0,16 -1,8 -7,9 -6,6 -14,2 -11,-1 -12,-8 -7,-6 -5,-8 0,-16 5,-8 7,-6 12,-8 11,-1 14,2 6,6 7,9 1,8'),
  pts('0,15 -1,3 -12,-2 -15,-9 -7,-14 -1,-11 0,-6 1,-11 7,-14 15,-9 12,-2 1,3'),
];
export const leaf = (r: number, seed: number): Outline[] => [move(LEAVES[seed % LEAVES.length] ?? [], 0, 0, r / 16)];

/** Five petals, each with a nick in it, and a hole where the middle was. */
export const blossom = (r: number, seed: number): Outline[] => {
  const random = rng(seed * 13);
  const petal: readonly (readonly [number, number])[] = [[-0.6, 0.36], [-0.42, 0.8], [-0.2, 1], [0, 0.82], [0.2, 1], [0.42, 0.8]];
  const out = Array.from({ length: 5 }, (_, k) => petal.map(([a, far]) => {
    const turn = (k / 5) * TAU + a;
    const long = far * r * (0.94 + random() * 0.12);
    return [Math.sin(turn) * long, -Math.cos(turn) * long] as const;
  })).flat();
  return [out, star(5, r * 0.2, r * 0.1, 0.05, seed)];
};

/** One of whatever is in the air, `r` from the middle to the tip. */
export const motif: Readonly<Record<Weather, (r: number, seed: number) => Outline[]>> = {
  snow: snowflake,
  leaves: leaf,
  blossom,
  stars: (r, seed) => [star(seed % 3 ? 5 : 4, r, r * (seed % 3 ? 0.42 : 0.3), 0.06, seed)],
};

interface Fall {
  /** How many for a window of ordinary size. */
  readonly many: number;
  /** Units a second, far away and close up. */
  readonly fall: readonly [number, number];
  readonly sway: readonly [number, number];
  readonly wind: number;
  readonly size: readonly [number, number];
}

const FALLS: Readonly<Record<Exclude<Weather, 'stars'>, Fall>> = {
  snow: { many: 1, fall: [26, 62], sway: [14, 26], wind: 0, size: [0.42, 0.62] },
  leaves: { many: 0.24, fall: [32, 48], sway: [46, 60], wind: 0, size: [0.62, 0.62] },
  blossom: { many: 0.5, fall: [20, 36], sway: [22, 30], wind: 26, size: [0.55, 0.6] },
};

/** Reused for every piece, every frame. */
const look: { -readonly [K in keyof Look]: Look[K] } = {};

/** Where the crest of the front bank runs, measured from the feet of the box. */
const CREST: readonly (readonly [number, number])[] = [[-1300, 130], [-900, 108], [-600, 97], [-260, 62], [-140, 27], [-60, 3], [60, 3], [130, 14], [230, 44], [400, 70], [700, 78], [1100, 104]];
export const crest = (x: number): number => {
  const i = clamp(CREST.findIndex(([at]) => at > x), 1, CREST.length - 1);
  const [[x0, y0], [x1, y1]] = [CREST[i - 1] ?? [0, 0], CREST[i] ?? [1, 0]];
  return lerp(y0, y1, clamp((x - x0) / (x1 - x0)));
};

/** 1 where the words are, 0 where the picture is. On a wide screen they are beside it or at the top left, on a tall one below it, with only the name of the layer above. */
export const quiet = ({ art, safe, tall }: Stage, x: number, y: number): number => {
  if (tall) return Math.max(smooth(y, art.y + art.h - 120, art.y + art.h + 10), smooth(-y, -safe.y - 30, 10 - safe.y) * smooth(-x, -110, -10));
  return Math.max(smooth(-x, -art.x - 200, 10 - art.x), smooth(-y, -art.y - 110, 10 - art.y) * smooth(-x, -160, 60));
};

export class Air {
  private readonly small: readonly Shape[];
  private readonly large: readonly Shape[];
  private readonly colours: readonly RGB[];

  constructor(stage: Stage, private readonly weather: Weather) {
    const { atlas } = stage;
    this.colours = SEASONS[weather].bits.map((ink) => INK[ink]);
    if (weather === 'snow') {
      this.small = [1, 2, 3].map((seed) => cut(atlas, [disc(10, 5 + seed, 0.26, seed * 5)], 34));
      this.large = [2, 3].map((seed) => cut(atlas, snowflake(24, seed), 80));
    } else if (weather === 'leaves') {
      this.small = [0, 1, 2].map((seed) => cut(atlas, leaf(19, seed), 64));
      this.large = this.small;
    } else if (weather === 'blossom') {
      this.small = [1, 2].map((seed) => cut(atlas, along('M 0 10 C -9 4 -8 -8 -2 -10 L 0 -6 L 3 -10 C 8 -8 9 4 0 10 Z', 4, 0.5, seed), 40));
      this.large = [1, 2].map((seed) => cut(atlas, blossom(20, seed), 80));
    } else {
      this.small = [star(5, 10, 4.2, 0.08, 4), star(4, 11, 3.4, 0.06, 2)].map((outline) => cut(atlas, [outline], 38));
      this.large = this.small;
    }
  }

  private shape(i: number): Shape | undefined {
    const from = i % 11 === 0 ? this.large : this.small;
    return from[i % from.length];
  }

  /** Stars do not fall. They hang behind everything, down to `floor`. */
  hang(stage: Stage, clock: number, pointer: Pointer, floor: number, a: number): void {
    if (this.weather !== 'stars' || a <= 0) return;
    const { hw, hh, paper } = stage;
    const n = Math.round(Math.min(240, hw * hh * 0.0004 + 60));
    for (let i = 0; i < n; i++) {
      const shape = this.small[i % 2];
      let x = (hash(i, 1) * 2 - 1) * hw;
      let y = (hash(i, 2) * 2 - 1) * hh;
      if (!shape || y > floor) continue;
      const hush = quiet(stage, x, y);
      if (pointer.here) {
        const [dx, dy] = [x - pointer.x, y - pointer.y];
        const d = Math.hypot(dx, dy);
        const away = d < 130 ? ((1 - d / 130) ** 2 * 40) / (d + 6) : 0;
        x += dx * away;
        y += dy * away;
      }
      // Each has a moment of its own, on twos.
      const wink = Math.max(0, Math.sin(Math.floor(clock * 8) / 8 * (0.7 + hash(i, 5)) + i)) ** 8;
      look.c = this.colours[i % this.colours.length] ?? INK.straw;
      look.c2 = look.c;
      look.s = (0.42 + hash(i, 3) ** 2 * 1.1) * (1 + wink * 0.5);
      look.r = hash(i, 4) * TAU + wink * 0.6;
      look.rx = look.ry = 0;
      look.z = 3;
      look.shade = 0.7 * (1 - hush);
      look.a = a * (1 - hush * 0.88);
      look.seed = i % 9;
      paper.put(shape, x, y, look);
    }
    this.shooting(stage, clock, floor, a);
  }

  /** One every nine seconds, for whoever is still looking. */
  private shooting({ hw, hh, art, paper }: Stage, clock: number, floor: number, a: number): void {
    const n = Math.floor(clock / 9);
    const t = (clock - n * 9 - 6.5) / 0.9;
    const shape = this.small[0];
    if (t < 0 || t > 1 || !shape) return;
    const from = lerp(art.x + art.w * 0.3, Math.min(hw, art.x + art.w), hash(n, 6));
    const x = from - t * 360;
    const y = Math.min(floor - 60, lerp(-hh * 0.92, -hh * 0.4, hash(n, 7)) + t * 150);
    const fade = a * smooth(t, 0, 0.15) * (1 - smooth(t, 0.7, 1));
    paper.rect(x + 74, y - 31, 150, 3.4, { c: INK.straw, r: -0.395, z: 4, a: fade * 0.85, shade: 0, off: 1 });
    paper.put(shape, x, y, { c: INK.straw, s: 1.7, r: t * 5, z: 6, a: fade });
  }

  /** `clock` is the weather's own time, `many` how thick it comes down. */
  fall(stage: Stage, clock: number, many: number, pointer: Pointer, dusk: number, calm: number): void {
    if (this.weather === 'stars') return;
    const { hw, hh, paper } = stage;
    const { many: thick, fall, sway, wind, size } = FALLS[this.weather];
    const n = Math.round(Math.min(620, hw * hh * 0.00115 + 120) * thick);
    const high = hh * 2 + 120;
    const wide = hw * 2 + 80;
    const leaves = this.weather === 'leaves';
    const tones = this.colours.map((c) => mix3(c, INK.lilac, dusk * 0.3));
    for (let i = 0; i < n; i++) {
      const shape = this.shape(i);
      const shown = smooth(many * n - i, 0, 40);
      if (!shape || shown <= 0) break;
      const h1 = hash(i, 1);
      const h2 = hash(i, 2);
      const close = hash(i, 3);
      const near = close ** 2;
      const swing = Math.sin(clock * (0.3 + h2 * 0.5) + h1 * 40);
      let x = h1 * wide - ((clock * wind * (0.5 + near)) % wide);
      x = (x < 0 ? x + wide : x) - hw - 40 + swing * (sway[0] + near * sway[1]);
      const y = ((h2 * high + clock * (fall[0] + near * fall[1])) % high) - hh - 60;
      if (pointer.here) {
        const dx = x - pointer.x;
        const d = Math.hypot(dx, y - pointer.y);
        if (d < 120) x += (dx / (d + 6)) * (1 - d / 120) ** 2 * 46;
      }
      // It keeps out of the way of the words.
      const hush = Math.max(calm, quiet(stage, x, y));
      const turn = clock * (h1 - 0.5) * 1.6 + h2 * TAU;
      look.c = tones[i % tones.length] ?? INK.white;
      look.c2 = look.c;
      look.s = (i % 11 === 0 && !leaves ? 0.5 : size[0]) + near * size[1];
      look.r = leaves ? h2 * TAU + swing * 1.1 : turn;
      look.rx = i % 11 === 0 && !leaves ? 0 : Math.sin(turn * 1.7) * 0.9;
      look.ry = leaves ? Math.sin(clock * (0.8 + h2) + h1 * 9) * 1.15 : 0;
      look.z = 14 + near * 90;
      look.a = shown * (1 - hush * 0.86);
      look.shade = lerp(0.55, 0.15, close) * (1 - hush);
      look.seed = i % 9;
      paper.put(shape, x, y, look);
    }
  }

  /** What has come down already and lies on the ground. `at` says how high the ground is, `lift` how far something has just been kicked up. */
  lie(stage: Stage, n: number, dusk: number, place: (i: number) => readonly [x: number, y: number, lift: number]): void {
    if (this.weather !== 'leaves' && this.weather !== 'blossom') return;
    const tones = this.colours.map((c) => mix3(c, INK.night, dusk * 0.5));
    for (let i = 0; i < n; i++) {
      const [x, y, lift] = place(i);
      const shape = this.shape(i + 1);
      const hush = quiet(stage, x, y);
      if (!shape || hush > 0.9) continue;
      look.c = tones[i % tones.length] ?? INK.white;
      look.c2 = look.c;
      look.s = 0.6 + hash(i, 13) * 0.5;
      look.r = hash(i, 14) * TAU + lift * 0.05;
      look.rx = lift ? 0.4 : 0.95;
      look.ry = 0;
      look.z = 1 + lift;
      look.a = 1 - hush;
      look.shade = 0.8;
      look.seed = i % 9;
      stage.paper.put(shape, x, y - lift, look);
    }
  }
}
