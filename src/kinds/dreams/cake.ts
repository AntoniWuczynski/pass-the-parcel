import { type Outline, along, cut, pts } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { type Point, clamp, hash, lerp, rng, span, wobble } from '../../math.js';
import type { Look } from '../../paper.js';
import type { Bounds, Shape } from '../../sdf.js';
import { edge } from '../../things/grounds.js';
import { type Thing, Things } from '../../things/things.js';
import type { Stage } from '../../types.js';
import { twos } from './common.js';

/** The cake. It stands on (0, 0), its plate 430 units wide, with anything from no candles to sixty. */

interface Candle {
  readonly x: number;
  /** The foot, which is hidden behind the icing. */
  readonly y: number;
}

/** Somewhere to put candles: half as wide, empty in the middle, and the foot of those in front. */
interface Ledge {
  readonly half: number;
  readonly gap: number;
  readonly y: number;
}
const LOW: Ledge = { half: 154, gap: 0, y: -142 };
const TOP: Ledge = { half: 96, gap: 0, y: -240 };
/** Round whatever stands on top, `half` as wide as that is. */
const around = (half: number): Ledge => ({ half: 104, gap: clamp(half + 10, 44, 84), y: -240 });
/** Halfway between those two. */
const CROWN = -200;
/** How large that is, next to how it was drawn. */
const SIZE = 0.73;

interface Row {
  /** How much room each candle has. */
  readonly apart: number;
  readonly candles: readonly Candle[];
}

/** Puts `n` candles on a ledge. In a crowd every other one steps back, so that all of them can still be counted. */
const spread = ({ half, gap, y }: Ledge, n: number): Row => {
  const side = gap ? Math.ceil(n / 2) : n;
  const pitch = Math.min(56, (gap ? half - gap : 2 * half) / Math.max(side - 1, 1));
  const crowded = pitch < 24;
  const candles = Array.from({ length: n }, (_, i): Candle => {
    const k = gap ? Math.floor(i / 2) : i;
    return { x: gap ? (i % 2 ? 1 : -1) * (gap + k * pitch) : (k - (n - 1) / 2) * pitch, y: crowded && k % 2 ? y - 16 : y };
  });
  return { apart: crowded ? pitch * 1.5 : pitch, candles };
};

/** A few stand on top, or in front of whatever does. Only a crowd needs both ledges. */
const arrange = (n: number, on: Bounds | undefined): Row => {
  const [first, second, few] = on ? [LOW, around((on.w / 2) * SIZE), 26] : [TOP, LOW, 6];
  const long = ({ half, gap }: Ledge): number => half - gap;
  const rest = n > few ? Math.round((n * long(second)) / (long(first) + long(second))) : 0;
  const rows = [spread(first, n - rest), spread(second, rest)].filter((row) => row.candles.length);
  // From behind to the front, which is also from the top down.
  return { apart: Math.min(44, ...rows.map((row) => row.apart)), candles: rows.flatMap((row) => row.candles).sort((a, b) => a.y - b.y || a.x - b.x) };
};

const drip = (w: number, seed: number): Outline => {
  const random = rng(seed);
  const out: Point[] = [[-w / 2, -16], [w / 2, -20], [w / 2 + 6, 8]];
  const n = Math.round(w / 44);
  for (let i = n; i > 0; i--) {
    const x = -w / 2 + (i * w) / n;
    const d = 16 + random() * 34;
    out.push([x - 5, d], [x - 13, d + 9], [x - 24, d + 7], [x - 31, d - 4], [x - 34, 8], [x - 40, 5]);
  }
  out.push([-w / 2 - 7, 6]);
  return out;
};

export class Cake {
  readonly candles: readonly Candle[];
  /** How much of its full size each candle has. */
  private readonly tall: number;
  private readonly wide: number;
  private readonly fire: number;
  private readonly low: Shape;
  private readonly high: Shape;
  private readonly lowIcing: Shape;
  private readonly highIcing: Shape;
  private readonly plate: Shape;
  private readonly rose: Shape;
  private readonly flame: Shape;
  private readonly core: Shape;
  private readonly smoke: Shape;

  /** Puts the thing on top. */
  private readonly topping: (z: number, on: number, a: number) => void;

  constructor(private readonly stage: Stage, many: number, thing: Thing | undefined) {
    const { atlas } = stage;
    const box = thing && Things.box(thing);
    const card = thing && edge(thing, 'aubergine');
    this.topping = (z, on, a) => { if (thing && box) stage.thing(thing, -(box.x + box.w / 2) * SIZE, -240, 200 * SIZE, { z, on, a, edge: card }); };
    const { apart, candles } = arrange(many, box);
    this.candles = candles;
    // Nothing may burn in front of whatever stands on top.
    this.tall = thing ? 48 : lerp(46, 82, span(apart, 14, 44));
    this.wide = clamp(apart * 0.5, 7, 22);
    this.fire = clamp((apart * 1.25) / 42, 0.42, thing ? 0.78 : 1);
    this.low = cut(atlas, [pts('-170,-108 168,-114 176,-4 -174,0')], 220);
    this.high = cut(atlas, [pts('-112,-92 114,-86 118,4 -118,2')], 180);
    this.lowIcing = cut(atlas, [drip(346, 4)], 240);
    this.highIcing = cut(atlas, [drip(232, 8)], 190);
    this.plate = cut(atlas, [pts('-216,-12 218,-14 180,12 60,16 -66,16 -184,11')], 160);
    this.rose = cut(atlas, [pts('0,-19 8,-9 20,-10 14,2 19,14 5,12 -3,21 -9,11 -21,10 -14,-1 -18,-13 -6,-10')], 60);
    this.flame = cut(atlas, along('M 0 4 C -20 -2 -22 -24 -8 -40 C -4 -48 -2 -58 2 -68 C 8 -50 22 -36 20 -16 C 18 -2 8 4 0 4 Z', 9, 0.6, 2), 90);
    this.core = cut(atlas, [pts('0,1 -8,-6 -7,-18 1,-32 8,-17 7,-4')], 50);
    // Cut now, and not when the cake comes in.
    this.topping(0, 0, 0);
    this.smoke = cut(atlas, along('M -2 0 C -16 -30 16 -50 4 -84 C -8 -112 14 -126 8 -150 C 22 -128 2 -110 12 -84 C 26 -48 -6 -32 5 0 Z', 9, 0.4, 5), 150);
  }

  /** How high the flames are, on the whole. */
  get level(): number {
    return this.wick(0)[1] - 34 * this.fire;
  }

  /** Where the flame of a candle is. */
  wick(i: number): Point {
    const c = this.candles[i];
    return c ? [c.x + this.lean(i) * -this.tall, c.y - this.tall - 12] : [0, 0];
  }

  private lean(i: number): number {
    return (hash(i, 61) - 0.5) * 0.08;
  }

  /** `lit` is how large each flame is, `puff` runs from 0 to 1 after it goes out, `drawn` how far it leans over to one side. */
  draw(t: number, z: number, lit: (i: number) => number, puff: (i: number) => number, drawn: (i: number) => number): void {
    const { paper } = this.stage;
    const look = (ink: InkName, up: number, on: number): Look => ({ c: INK[ink], z: z + up, on: on ? z + on : 0 });
    const beat = twos(t) * 12;
    const lights = (from: number, to: number, up: number): void => this.candles.forEach(({ x, y }, i) => {
      if (y < from || y > to) return;
      const [fx, fy] = this.wick(i);
      paper.rect((x + fx) / 2, y - this.tall / 2, this.wide, this.tall, { ...look('white', up, up - 7), c2: INK[i % 2 ? 'petrol' : 'raspberry'], pattern: 'stripes', repeat: this.wide * 1.2, off: this.wide / 14, r: this.lean(i), seed: i });
      paper.rect(fx, y - this.tall - 5, 3.4 * Math.max(0.6, this.fire), 13, { ...look('aubergine', up, 0), shade: 0 });
      const p = puff(i);
      if (p > 0 && p < 1)
        for (const [k, mirror] of [false, true].entries()) paper.put(this.smoke, fx - 1 + k * 6, fy - 2 - p * 34 * (1 + k) - k * 74 * this.fire, { ...look('snow', 10, 0), shade: 0.2, mirror, s: (0.5 + p * 0.6) * this.fire, a: (1 - p) * (k ? 0.5 : 0.8), r: wobble(t * 2 + k + i) * 0.12 });
      const size = lit(i) * this.fire;
      if (size < 0.02) return;
      const lick = size * (0.92 + hash(beat, i) * 0.16);
      const r = (hash(beat, i + 90) - 0.5) * 0.16 + drawn(i);
      paper.put(this.flame, fx, fy + 2, { ...look('marigold', up + 1, 0), shade: 0, s: lick, r });
      paper.put(this.core, fx, fy, { ...look('white', up + 1.5, 0), shade: 0, s: lick, r });
    });
    paper.put(this.plate, 0, -16, look('snow', 0, 0));
    paper.put(this.low, 0, -26, look('pink', 2, 0.5));
    for (const x of [-132, -66, 2, 68, 134]) paper.put(this.rose, x, -48 - hash(x) * 6, { ...look('raspberry', 3, 2), r: x });
    paper.put(this.high, -4, -148, look('white', 5, 2));
    paper.rect(-4, -166, 226, 16, { ...look('lilac', 5.6, 5), off: 2.5, r: -0.01 });
    lights(-1e3, -250, 7);
    this.topping(z + 8, z + 5, 1);
    lights(-250, CROWN, 9);
    paper.put(this.highIcing, -4, -238, look('pink', 11, 5));
    lights(CROWN, -150, 12);
    lights(-150, 0, 13);
    paper.put(this.lowIcing, 0, -136, look('white', 15, 2));
  }
}
