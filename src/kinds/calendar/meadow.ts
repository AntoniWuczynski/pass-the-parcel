import { type Outline, cut, disc, nudge } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { wide } from '../../lettering.js';
import { clamp, follow, hash, mix3, settle, smooth } from '../../math.js';
import { fill } from '../../say.js';
import type { Shape } from '../../sdf.js';
import type { Frame, Rect, Stage } from '../../types.js';
import type { Days, Mark } from './days.js';

const DIM = mix3(INK.straw, INK.aubergine, 0.62);
/** Between the baseline of the strip and the edge of the picture. */
const NAMES = 40;
/** The widest a day may be when there are only a few. */
const WIDEST = 46;
/** From one flag up to the next, in sizes of their letters. */
const ROW = 1.74;
/** Below this width a blade is a straight cut, and nobody could see a point on it. */
const THIN = 5;

/** The widest a blade may be. */
const BROAD = 11;

/** A blade of this width for a height of 100. It leans, as grass does. */
const blade = (w: number, seed: number): Outline => nudge([[-w / 2, 0], [-w * 0.42 + 0.6, -34], [-w * 0.2 + 3, -72], [w * 0.1 + 6, -100], [w * 0.28 + 3.6, -66], [w * 0.44 + 1, -30], [w / 2, 0]], Math.min(1, w * 0.04), seed);

interface Flag extends Mark {
  /** What it says to somebody who cannot see it. */
  readonly says: string;
  readonly cloth: Shape;
  /** Width of the label at size 1. */
  readonly wide: number;
  up: number;
}

interface Place {
  readonly x: number;
  /** Left end of the cloth, and its width. */
  readonly left: number;
  readonly wide: number;
  readonly row: number;
  readonly mirror: boolean;
  /** Without room for its label it is a small bare flag, and says it when it is touched. */
  readonly bare: boolean;
}

/** What stands along the foot of the picture: one blade of grass for each day that was counted. If nobody counted it is a painted border, and says nothing. */
export class Meadow {
  private readonly from: number;
  private readonly many: number;
  private readonly off: readonly boolean[];
  /** Where each month and each year begins. */
  private readonly months: readonly number[];
  private readonly years: readonly number[];
  private readonly blades: readonly { readonly w: number; readonly shape: Shape }[];
  private readonly scallop: Shape;
  private readonly pennant: Shape;
  private readonly flags: readonly Flag[];
  private places: readonly Place[] = [];
  private names: readonly { readonly text: string; readonly x: number }[] = [];
  private made = '';
  private size = 1;
  private rows = 0;
  private reading = -1;
  private words = '';
  private left = 0;

  /** `visit` is told when a flag is tapped. */
  constructor(private readonly stage: Stage, private readonly env: Env, private readonly days: Days, private readonly visit: (d: number, label?: string) => void) {
    const { atlas } = stage;
    const { counts, marks } = days;
    const ends = [...marks.map((m) => m.d), ...(counts.length ? [days.from, days.from + counts.length - 1] : [0, days.last])];
    this.from = Math.min(...ends);
    this.many = Math.max(...ends) - this.from + 1;
    this.off = Array.from({ length: this.many }, (_, i) => days.isOff(this.from + i));
    const dates = this.off.map((_, i) => days.date(this.from + i));
    const starts = (size: number): readonly number[] => dates.flatMap((date, i) => (dates[i - 1]?.slice(0, size) === date.slice(0, size) ? [] : [i]));
    this.months = starts(7);
    this.years = starts(4);
    // Every blade is cut at about its own proportions, and set to its exact height when it is drawn.
    this.blades = counts.length ? Array.from({ length: 15 }, (_, i) => 5 * 1.42 ** i).map((w, i) => ({ w, shape: cut(atlas, [blade(w, i + 1)], 110) })) : [];
    this.scallop = cut(atlas, [disc(20, 11, 0.05, 3)], 44);
    this.pennant = cut(atlas, [[[0, -0.62], [1.7, -0.04], [0, 0.6]]], 50);
    this.flags = marks.map((m, i) => {
      const long = wide(m.label);
      const w = long + 1.5;
      return { ...m, says: `${env.when(days.date(m.d))}. ${m.label}`, wide: long, up: 0, cloth: cut(atlas, [nudge([[0, -0.8], [w, -0.76], [w - 0.46, 0.02], [w, 0.8], [0, 0.78]], 0.03, i + 2)], 220) };
    });
  }

  /** How much of the picture it wants, so that nothing is behind the calendar: neither the flags nor the goose. */
  get height(): number {
    this.layout();
    return Math.max(this.tallest + 30 + this.rows * this.size * ROW, this.bird + 40);
  }

  /** The tallest blade. */
  private get tallest(): number {
    return clamp(this.stage.art.h * 0.17, 56, 98);
  }

  /** The goose. She fits under the flags. */
  private get bird(): number {
    return Math.max(76, this.tallest + 6);
  }

  private get strip(): Rect {
    const { art, safe } = this.stage;
    const w = this.days.counts.length ? Math.min(safe.w - 12, this.many * WIDEST) : safe.w - 12;
    const x = clamp(art.x + art.w / 2 - w / 2, safe.x + 6, safe.x + safe.w - 6 - w);
    return { x, y: safe.y + safe.h - NAMES, w, h: this.tallest };
  }

  /** The middle of a day. */
  private at(d: number): number {
    const { x, w } = this.strip;
    return x + ((clamp(d, this.from, this.from + this.many - 1) - this.from + 0.5) * w) / this.many;
  }

  /** Which day is under a finger, if any is. */
  under(px: number, py: number): number | undefined {
    const { x, y, w, h } = this.strip;
    if (py < y - h - 8 || py > y + 32 || px < x - 30 || px > x + w + 30) return undefined;
    return this.nearest(px);
  }

  nearest(px: number): number {
    const { x, w } = this.strip;
    return this.from + clamp(Math.floor(((px - x) / w) * this.many), 0, this.many - 1);
  }

  /** Reads a day out for a while, and the label of its flag if that had no room. */
  read(d: number, label?: string): void {
    if (label) this.words = `${this.told(d)}. ${label}`;
    else if (d !== this.reading) this.words = this.told(d);
    this.reading = d;
    this.left = 2.6;
  }

  private layout(): void {
    const { stage, flags, from, many } = this;
    const { safe, art, view } = stage;
    const key = [safe.x, safe.y, safe.w, safe.h, art.x, art.w, view.k].map((n) => n.toFixed(1)).join();
    if (key === this.made) return;
    this.made = key;
    this.size = Math.max(23, 12.5 / view.k);
    const { x: x0, w } = this.strip;

    // Each flag takes the lowest row with room for it, on whichever side of its pole that is. The calendar needs its share as well.
    const taken: Place[] = [];
    const lo = safe.x;
    const hi = safe.x + safe.w;
    const most = Math.max(1, Math.floor((art.h * 0.5 - this.tallest - 30) / (this.size * ROW)));
    const place = (x: number, wide: number, bare: boolean): Place | undefined => {
      const sides = [x, x - wide].filter((l) => l >= lo - 1 && l + wide <= hi + 1);
      if (!sides.length) sides.push(clamp(x - wide / 2, lo, hi - wide));
      for (let row = 0; row < most; row++)
        for (const left of sides)
          if (!taken.some((t) => t.row === row && left < t.left + t.wide + 8 && left + wide > t.left - 8)) return { x, left, wide, row, mirror: left < x - 1, bare };
      return undefined;
    };
    for (const flag of flags) {
      const x = this.at(flag.d);
      const small = 1.7 * this.size;
      // The last resort is on top of them all, where a few small ones can share the wind.
      taken.push(place(x, (flag.wide + 1.5) * this.size, false) ?? place(x, small, true) ?? { x, left: x, wide: small, row: most, mirror: false, bare: true });
    }
    this.places = taken;
    this.rows = Math.max(0, ...this.places.map((p) => p.row + 1));

    // The names of the months, as long as there is room for. Then the years. The first and the last may hang over the end a little.
    const step = w / many;
    const spare = 14 / view.k;
    for (const [starts, how] of [[this.months, { month: 'long' }], [this.months, { month: 'short' }], [this.months, { month: 'narrow' }], [this.months, { month: 'numeric' }], [this.years, { year: 'numeric' }]] as const) {
      const spans = starts.map((i, n) => ({ i, long: ((starts[n + 1] ?? many) - i) * step }));
      const widest = Math.max(...spans.map((s) => s.long));
      const all = spans.map(({ i, long }, n) => {
        const name = this.env.when(this.days.date(from + i), how);
        // Some languages put a word behind the number of a month.
        const text = 'month' in how && how.month === 'numeric' ? name.replace(/[^\p{N}]/gu, '') : name;
        const half = (wide(text) * this.size + 3) / 2;
        const over = Math.max(0, half - long / 2) * (n ? 1 : -1);
        const x = x0 + i * step + long / 2 + over;
        return { text, x, long, fits: !over || (n % (spans.length - 1) === 0 && x - half > lo - spare && x + half < hi + spare) };
      });
      this.names = all.filter((n) => n.fits);
      if (all.every((n) => n.fits || n.long < widest * 0.7)) break;
    }
  }

  /** `on` goes from 0 to 1 while it grows. `reached` is how far the year has come. */
  draw(f: Frame, on: number, today: number, reached: number, here: boolean): void {
    this.layout();
    const { stage, size } = this;
    const { paper } = stage;
    const { y } = this.strip;

    this.flags.forEach((flag, i) => {
      const place = this.places[i];
      if (!place) return;
      flag.up = stage.still ? 1 : follow(flag.up, reached >= flag.d && on > 0.5 ? 1 : 0, 9, f.dt);
      const high = this.above(place, flag.up);
      paper.rect(place.x, (high - size * 1.05 + y) / 2, 4, y - high + size * 1.05, { c: INK.white, z: 1.5, a: flag.up * on, off: 0.6, seed: i });
    });
    this.flags.forEach((flag, i) => {
      const place = this.places[i];
      const a = flag.up * on;
      if (!place || a < 0.01) return;
      const { left, wide, mirror, bare } = place;
      const cy = this.above(place, flag.up);
      const hot = stage.spot(`flag${i}`, flag.says, left + wide / 2, cy, wide, size * 1.8, () => this.visit(flag.d, bare ? flag.label : undefined));
      paper.put(bare ? this.pennant : flag.cloth, mirror ? left + wide : left, cy, { c: INK.raspberry, s: size, mirror, z: hot ? 9 : 5, a, seed: i });
      if (!bare) stage.write(flag.label, left + wide / 2 + (mirror ? 0.2 : -0.2) * size, cy + size * 0.35, size, { c: INK.white, z: hot ? 10 : 6, on: hot ? 9 : 5, a, shade: 0.5 }, { align: 'middle', narrow: true });
      else if (hot && here) stage.slip(flag.label, place.x, cy - size, { width: 240 });
    });

    if (this.days.counts.length) this.grass(on, today);
    else this.border(on);
    for (const n of this.names) stage.write(n.text, n.x, y + size + 3, size, { c: INK.straw, z: 1, a: smooth(on, 0.4, 0.9) }, { align: 'middle', narrow: true });
  }

  /** Reads out the day under the pointer, or the one that was asked for. `goal` is where the calendar is on its way to. */
  tell({ pointer, dt }: Frame, goal: number, here: boolean): void {
    const { stage, days, from, many } = this;
    const { x, y, w, h } = this.strip;
    const over = here && pointer.here && !pointer.down ? this.under(pointer.x, pointer.y) : undefined;
    if (over !== undefined) this.read(over);
    this.left -= dt;
    // Beside the blade, so that neither the flags nor the finger nor the goose are in the way. It goes when the calendar moves on.
    const visited = goal === clamp(this.reading, 0, days.last);
    const i = this.reading - from + 0.5;
    const right = i < many / 2;
    if (here && this.left > 0 && (visited || over !== undefined)) stage.slip(this.words, x + (i * w) / many + (visited ? h * 0.6 : 0) * (right ? 1 : -1), y - h * 0.5, { width: 260, side: right ? 'right' : 'left' });
  }

  /** The height of a flag. It comes up out of the grass. */
  private above({ row }: Place, up: number): number {
    const { y, h } = this.strip;
    return y - h - 8 - (row + 0.5) * this.size * ROW + (1 - up) * 70;
  }

  private told(d: number): string {
    const { env, days } = this;
    const n = days.counts[d - days.from];
    const day = env.when(days.date(d));
    if (n === undefined) return `*${day}*`;
    return n ? fill(env.say.calendarCount, { day, n: env.number(n), total: env.number(days.total), unit: env.counts?.unit ?? '' }) : fill(env.say.calendarSilent, { day });
  }

  private grass(on: number, today: number): void {
    const { stage: { paper }, days, from, many, off, blades } = this;
    const { x, y, w, h: tallest } = this.strip;
    const step = w / many;
    const wide = Math.min(step * 0.76, BROAD);
    for (let i = 0; i < many; i++) {
      const d = from + i;
      const n = days.counts[d - days.from] ?? 0;
      const p = settle(on * 2.2 - (i / many) * 1.2);
      const mine = d === today;
      const c = mine ? INK.poppy : d > today ? DIM : off[i] ? INK.pink : INK.straw;
      const h = (n ? Math.max(6, (n / days.most) * tallest) : 2.5) * p;
      const px = x + (i + 0.5) * step;
      if (h < 0.4) continue;
      const look = { c, z: mine ? 5 : 1.4, seed: i % 7 };
      if (wide < THIN || !n) paper.rect(px, y - h / 2, mine && wide < THIN ? step * 2.4 : wide, mine && wide < THIN ? h + 10 : h, { ...look, off: 0.4 });
      else {
        const want = (wide / h) * 100;
        const fit = blades.find((b) => b.w * 1.19 >= want) ?? blades.at(-1);
        if (fit) paper.put(fit.shape, px, y, { ...look, s: h / 100, mirror: hash(i, 5) > 0.5 });
      }
    }
  }

  private border(on: number): void {
    const { stage: { paper }, scallop } = this;
    const { x, y, w } = this.strip;
    const p = settle(on * 1.4);
    const n = Math.max(3, Math.round(w / 34));
    const step = w / n;
    paper.push(0, (1 - p) * 90);
    for (let i = 0; i < n; i++) {
      const cx = x + (i + 0.5) * step;
      paper.put(scallop, cx, y - 26, { c: INK.poppy, z: 2, a: p, r: i, s: step / 38 });
      paper.put(scallop, cx, y - 30, { c: i % 2 ? INK.white : INK.straw, z: 3.4, on: 2, a: p, r: i * 2, s: 0.2 });
    }
    paper.rect(x + w / 2, y - 13, w + 4, 24, { c: INK.poppy, z: 4, a: p, off: 1 });
    paper.rect(x + w / 2, y - 4, w + 8, 8, { c: INK.marigold, z: 6, on: 4, a: p, off: 1 });
    paper.pop();
  }

  /** Where the goose is on a day, and how tall. If there is room past the last day, that is where she ends up. */
  spot(d: number): readonly [x: number, y: number, size: number] {
    const { stage: { safe }, from, many } = this;
    const { x, y, w } = this.strip;
    const end = Math.min(x + w + 44, safe.x + safe.w - 46);
    return [clamp(d >= from + many - 1 ? end : this.at(d), x + 30, end), y, this.bird];
  }
}
