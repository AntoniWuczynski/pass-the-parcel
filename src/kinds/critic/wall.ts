import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { DROP, wide } from '../../lettering.js';
import { type RGB, clamp, hash, settle } from '../../math.js';
import type { RectLook } from '../../paper.js';
import { fill } from '../../say.js';
import type { Rect, Stage } from '../../types.js';
import type { Props } from './judge.js';

interface Judged {
  readonly n: number;
  readonly broken: number;
  readonly good?: string | undefined;
  readonly bad?: string | undefined;
}

/** More than this many tiles and one of them has to stand for several. */
const MOST = 400;
/** However few there are, a tile is never larger than this, gap included. */
const LARGEST = 168;
/** In pixels. Numbers any smaller than this are not worth printing. */
const LEGIBLE = 14;
/** How long the judge looks at a piece of tape. */
const TAPED = 2.8;

/** One tile stands for `each`, and however rare something was, it has to be seen. */
export const tiles = (of: number, each: number): number => (of ? Math.max(1, Math.round(of / each)) : 0);

/** Which of `count` tiles in so many columns are torn. Which ones they really were is not known, so they are strewn evenly, by a sequence that never bunches up. */
export const strewn = (bad: number, count: number, columns: number): ReadonlySet<number> => {
  const rows = Math.ceil(count / columns);
  const few = Math.min(bad, count - bad);
  const picked = new Set<number>();
  for (let i = 1; picked.size < few && i < count * 50; i++) {
    const at = Math.floor(((i * 0.56984029 + 0.5) % 1) * rows) * columns + Math.floor(((i * 0.75487767 + 0.5) % 1) * columns);
    if (at < count) picked.add(at);
  }
  for (let at = 0; picked.size < few; at++) picked.add(at);
  return few === bad ? picked : new Set(Array.from({ length: count }, (_, i) => i).filter((i) => !picked.has(i)));
};

/** Used again for every tile in every frame. */
type Draft = { -readonly [K in keyof RectLook]: RectLook[K] };
const flat: Draft = {};
const over: Draft = {};

/** Hundreds of tiles that ought to have a tick. */
export class Wall {
  readonly each: number;
  readonly count: number;
  private readonly failed: number;
  private readonly bad: number;
  /** The torn tiles from the top, and which of them each tile is. */
  private order: readonly number[] = [];
  private torn: ReadonlyMap<number, number> = new Map();
  /** When each of them was stuck together. */
  private readonly mended: number[] = [];
  private grid = { x: 0, y: 0, step: 1, columns: 0, rows: 0 };
  private clock = 0;
  private last = -99;

  constructor(private readonly stage: Stage, private readonly bits: Props, private readonly env: Env, private readonly told: Judged) {
    const { n, broken } = told;
    this.failed = Math.min(broken, n);
    this.each = Math.ceil(n / MOST);
    this.bad = tiles(this.failed, this.each);
    this.count = this.bad + tiles(n - this.failed, this.each);
  }

  /** True for a while after something was stuck together. */
  get taped(): boolean {
    return this.clock - this.last < TAPED;
  }

  /** The number of columns that gives the largest tiles wins. */
  lay(room: Rect): void {
    const fits = (columns: number): number => Math.min(room.w / columns, room.h / Math.ceil(this.count / columns), LARGEST);
    let columns = 1;
    for (let c = 2; c <= this.count; c++) if (fits(c) > fits(columns) * 1.001) columns = c;
    const step = Math.max(1, fits(columns));
    const rows = Math.ceil(this.count / columns);
    if (columns !== this.grid.columns) {
      this.order = [...strewn(this.bad, this.count, columns)].sort((a, b) => a - b);
      this.torn = new Map(this.order.map((tile, i) => [tile, i]));
    }
    this.grid = { x: room.x + (room.w - columns * step) / 2, y: room.y + (room.h - rows * step) / 2, step, columns, rows };
  }

  /** The tile at a point, or -1. */
  private at(px: number, py: number): number {
    const { x, y, step, columns, rows } = this.grid;
    const [column, row] = [Math.floor((px - x) / step), Math.floor((py - y) / step)];
    const i = row * columns + column;
    return column >= 0 && column < columns && row >= 0 && row < rows && i < this.count ? i : -1;
  }

  private mend(which: number): void {
    this.mended[which] = this.clock;
    this.last = this.clock;
    this.stage.sound.hit('tap');
  }

  /** Returns true if there was a tile there. */
  tap(px: number, py: number): boolean {
    const i = this.at(px, py);
    const which = this.torn.get(i);
    if (which !== undefined && this.mended[which] === undefined) this.mend(which);
    return i >= 0;
  }

  /** `here` and `gone` run from 0 to 1 while the page comes and goes. */
  draw(dt: number, here: number, gone: number, live: boolean): void {
    this.clock += dt;
    if (here <= 0 || gone >= 1) return;
    const { stage, pointer, grid: { x: left, y: top, step, columns }, clock, torn, mended } = this;
    const { paper } = stage;
    const under = live && pointer ? this.at(pointer[0], pointer[1]) : -1;
    const next = live && here > 0.6 ? this.order.find((_, which) => mended[which] === undefined) : undefined;
    const size = step * 0.8;
    for (let i = 0; i < this.count; i++) {
      const column = i % columns;
      const row = Math.floor(i / columns);
      const across = (row * 0.7) / Math.max(1, this.grid.rows - 1) + (column * 0.3) / Math.max(1, columns - 1);
      const t = settle((here * 1.5 - across * 0.62) / 0.8);
      if (t <= 0) continue;
      const fly = 1 - t;
      const drop = clamp(gone * (1.3 + hash(i, 4) * 0.7)) ** 2;
      const x = left + (column + 0.5) * step;
      const y = top + (row + 0.5) * step;
      const which = torn.get(i);
      let up = i === under ? 1 : 0;
      if (which !== undefined && i === next && stage.spot('tile', this.env.say.criticMend, x, y, step, step, () => this.mend(which))) up = 1;
      paper.push(x, y - fly * 60 + drop * stage.hh * 2.2, (hash(i, 2) - 0.5) * 0.05 + (fly * 2 + drop * 3) * (hash(i, 6) - 0.5), size / 100);
      const at = which === undefined ? undefined : mended[which];
      this.tile(which !== undefined, at === undefined ? 0 : stage.still ? 1 : settle((clock - at) / 0.6), 3 + fly * 90 + up * 9, clamp(t * 4), i);
      paper.pop();
    }
  }

  /** Where the finger or the mouse is, or nothing. */
  pointer: readonly [number, number] | null = null;

  /** One tile, 100 units wide. `tape` runs from 0 to 1 once somebody has tried to save it. */
  private tile(torn: boolean, tape: number, z: number, a: number, seed: number): void {
    const { bits, stage: { paper } } = this;
    const put = (c: RGB, height: number, on: number): Draft => {
      flat.c = c;
      flat.z = z + height;
      flat.on = on;
      flat.a = a;
      flat.seed = seed;
      flat.off = 3;
      flat.r = 0;
      return flat;
    };
    over.c = INK.white;
    over.a = a;
    over.r = 0;
    if (!torn) {
      paper.rect(0, 0, 100, 100, put(INK.leaf, 0, 0));
      over.z = z + 1;
      over.on = z;
      over.r = (hash(seed, 5) - 0.5) * 0.3;
      paper.put(bits.tick, 0, 0, over);
      return;
    }
    const open = 1 - tape * 0.86;
    const way = hash(seed, 9) > 0.5 ? 1 : -1;
    const [x, y, r] = [open * way * 12, open * 13, open * way * (0.3 + hash(seed, 8) * 0.2)];
    const look = put(INK.poppy, open * 2, 0);
    look.r = r;
    over.z = z + open * 2 + 0.8;
    over.on = z + open * 2;
    over.r = r;
    paper.put(bits.lower, x, y, look);
    paper.put(bits.crossLower, x, y, over);
    look.z = z;
    over.r = look.r = open * way * -0.1;
    over.z = z + 0.8;
    over.on = z;
    paper.put(bits.upper, 0, 0, look);
    paper.put(bits.crossUpper, 0, 0, over);
    if (tape > 0) {
      over.c = INK.straw;
      over.z = z + 2 + (1 - tape) * 60;
      over.on = z;
      over.a = a * clamp(tape * 3) * 0.94;
      over.seed = seed;
      over.off = 2;
      over.r = way * 0.5;
      paper.rect(way * 20, 4, 26, 74, over);
    }
  }

  /** How many of each there were, in a strip under the first tile, or further left if there is no room for it there. `spare` is the room beyond that, for when it would get too small to read. */
  key(room: Rect, spare: number, away: number): void {
    const { stage, env, told: { n, good, bad }, failed } = this;
    const said = (of: number, what: string | undefined): string => `${env.number(of)}${what ? ` ${what}` : ''}`;
    const items = [
      { torn: false, text: said(n - failed, good) },
      { torn: true, text: said(failed, bad) },
      ...(this.each > 1 ? [{ torn: null, text: fill(env.say.criticTile, { n: env.number(this.each) }) }] : []),
    ];
    const long = ({ torn, text }: (typeof items)[number]): number => wide(text) + (torn === null ? 0 : 1.42);
    const GAP = 1.1;
    const rows = [items.length, 2, 1].map((per) => Array.from({ length: Math.ceil(items.length / per) }, (_, i) => items.slice(i * per, (i + 1) * per)));
    const across = (way: (typeof rows)[number]): number => Math.max(...way.map((row) => row.reduce((sum, item) => sum + long(item) + GAP, -GAP)));
    const legible = LEGIBLE / stage.view.k;
    const size = (way: (typeof rows)[number]): number => {
      const [w, high] = [across(way), Math.min(46, room.h / (way.length * 1.3))];
      return Math.min(high, Math.max(room.w / w, Math.min(legible, (room.w + spare) / w)));
    };
    const best = rows.reduce((x, y) => (size(y) > size(x) * 1.08 ? y : x));
    const [first, end, w, full] = [this.grid.x + this.grid.step * 0.1, room.x + room.w, across(best), size(best)];
    // A little smaller is better than out of line with the tiles.
    const inLine = (end - first) / w;
    const em = inLine > full * 0.85 ? Math.min(full, inLine) : full;
    const from = Math.min(first, end - w * em) + away;
    best.forEach((row, i) => {
      let x = from;
      const y = room.y + room.h / 2 + (i - (best.length - 1) / 2) * em * 1.3;
      for (const item of row) {
        if (item.torn !== null) {
          stage.paper.push(x + em * 0.5, y, item.torn ? 0.03 : -0.04, em / 100);
          this.tile(item.torn, 0, 10, 1, 3);
          stage.paper.pop();
        }
        stage.write(item.text, x + (item.torn === null ? 0 : em * 1.42), y + DROP * em, em, { c: INK.white, z: 9, on: 7.6 }, { narrow: true });
        x += (long(item) + GAP) * em;
      }
    });
  }

  /** What the judge says to a piece of tape. */
  remark(x: number, y: number): void {
    if (this.taped) this.stage.slip(this.env.say.criticTape, x, y, { width: 200 });
  }
}
