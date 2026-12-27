import { box as square, cut, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { clamp, hash, leave, lerp, settle, smooth } from '../../math.js';
import type { Look } from '../../paper.js';
import { fill } from '../../say.js';
import type { Env } from '../../env.js';
import { fromRight } from '../../lettering.js';
import type { Frame, Rect, Stage } from '../../types.js';
import type { Stand } from './box.js';
import type { Season } from './weather.js';

/** A box for every one of something that was never finished. They can be ticked, but it does not hold. */

/** More of them than this and one box has to stand for several. */
const MOST = 4000;
/** From here on they lie around the music box, below it they hang in rows above it. */
const AROUND = 90;
/** The size a box was cut for. */
const CELL = 24;
/** The largest a box may get, in scene units. */
const LARGE = 128;
/** Not ticked, and not about to be. */
const NEVER = -99;

interface Told {
  readonly n: number;
  readonly label?: string | undefined;
}

/** Reused for every box, every frame. */
const look: { -readonly [K in keyof Look]: Look[K] } = {};

export class Grid {
  private readonly count: number;
  private readonly worth: number;
  private readonly rings: readonly ReturnType<typeof cut>[];
  private readonly ticks: readonly ReturnType<typeof cut>[];
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  /** 0 in the middle of all of them, 1 at the edge. */
  private readonly far: Float32Array;
  private readonly h1: Float32Array;
  private readonly h2: Float32Array;
  /** Seconds since each was ticked, less than 0 while it is waiting for that. */
  private readonly since: Float32Array;
  /** How long each tick is going to hold. */
  private readonly holds: Float32Array;
  private cell = CELL;
  private laid = '';
  private hush = 0;
  /** Seconds since somebody tried to tick them all. */
  private tried = Number.POSITIVE_INFINITY;
  private music: Stand = { x: 0, y: 0, size: 1, sunk: 0 };
  /** The strip of paper that says what they are: its middle, its size and the size of the letters. */
  private key = { x: 0, y: 0, w: 1, h: 1, size: 29 };
  private readonly lines: readonly string[];

  constructor(stage: Stage, private readonly env: Env, private readonly season: Season, { n, label }: Told) {
    this.worth = Math.max(1, Math.ceil(n / MOST));
    this.count = Math.ceil(n / this.worth);
    const { count } = this;
    const res = count < AROUND ? 110 : 46;
    this.rings = [3, 5, 8].slice(0, count < AROUND ? 3 : 1).map((seed) => cut(stage.atlas, [square(20, 20, 0.8, seed), square(14, 14, 0.6, seed + 1)], res));
    this.ticks = [0, 0.9].slice(0, count < AROUND ? 2 : 1).map((by, i) => cut(stage.atlas, [pts('-9,-1 -5,-5 -1,1 9,-13 13,-10 0,10', by, i + 2)], res));
    this.x = new Float32Array(count);
    this.y = new Float32Array(count);
    this.far = new Float32Array(count);
    this.holds = new Float32Array(count);
    this.since = new Float32Array(count).fill(NEVER);
    this.h1 = Float32Array.from({ length: count }, (_, i) => hash(i, 1));
    this.h2 = Float32Array.from({ length: count }, (_, i) => hash(i, 2));
    this.lines = [`${env.number(n)}${label ? ` ${label}` : ''}`, ...(this.worth > 1 ? [fill(env.say.middleEach, { n: env.number(this.worth) })] : [])];
  }

  private get around(): boolean {
    return this.count >= AROUND;
  }

  /** Finds the places again when the window or the words have moved. */
  private lay(stage: Stage): void {
    const { safe, hh } = stage;
    const at = [safe.x, safe.y, safe.w, safe.h].map(Math.round).join(' ');
    if (at === this.laid) return;
    this.laid = at;
    const least = 15 / stage.view.k;
    const letters = clamp(safe.h * 0.075, least, Math.max(36, least * 1.25));
    const wide = Math.max(...this.lines.map((l) => stage.write(l, 0, 0, letters, { a: 0 }, { narrow: true })));
    // Room for the letters, for the little box in front of them and for some paper around it all.
    const size = letters * Math.min(1, safe.w / (wide + letters * 2.6));
    const [w, h] = [(wide / letters + 2.4) * size, (0.7 + this.lines.length * 1.15) * size];
    const room: Rect = { ...safe, h: safe.h - h - size * 0.3 };
    this.key = { x: safe.x + safe.w / 2, y: safe.y + safe.h - h / 2 - 4, w, h, size };
    if (this.around) {
      const hole = Math.min(Math.sqrt(room.w * room.h) * 0.185, room.w * 0.36, room.h * 0.36);
      this.ring(room, hole);
      this.music = { x: room.x + room.w / 2, y: room.y + room.h / 2 + hole * 0.36, size: hole, sunk: hh * 1.4 };
      return;
    }
    // The music box keeps its bit of ground. It is as large as it can be without taking room that the others could use.
    const above = (small: number): Rect => ({ ...room, h: room.h - small * 1.16 });
    const most = Math.min(room.w * 0.34, 210);
    const usual = Math.min(room.h * 0.24, most);
    let small = most;
    while (small > usual && this.largest(above(small)) < this.largest(above(usual)) * 0.95) small = Math.max(usual, small * 0.95);
    this.rows(above(small));
    this.music = { x: room.x + room.w * 0.5, y: room.y + room.h - small * 0.06, size: small, sunk: 0 };
  }

  /** All around a round hole. */
  private ring({ x, y, w, h }: Rect, hole: number): void {
    const { count } = this;
    for (let cell = Math.sqrt((w * h - hole * hole * Math.PI) / count) * 1.02; ; cell *= 0.992) {
      const [columns, rows] = [Math.floor(w / cell), Math.floor(h / cell)];
      let n = 0;
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < columns && n < count; i++) {
          const [dx, dy] = [(i - (columns - 1) / 2) * cell, (j - (rows - 1) / 2) * cell];
          if (Math.hypot(dx, dy) < hole + cell * 0.4) continue;
          this.x[n] = x + w / 2 + dx;
          this.y[n] = y + h / 2 + dy;
          this.far[n] = Math.hypot(dx, dy) / Math.hypot(w / 2, h / 2);
          n++;
        }
      if (n < count) continue;
      this.cell = cell;
      return;
    }
  }

  /** How large each of them can be in so many columns. */
  private size({ w, h }: Rect, columns: number): number {
    return Math.min(w / columns, h / Math.ceil(this.count / columns), LARGE);
  }

  private largest(room: Rect): number {
    return Math.max(...Array.from({ length: this.count }, (_, i) => this.size(room, i + 1)));
  }

  /** Few enough to be counted: as large as they can be, in rows that are nearly even. */
  private rows(room: Rect): void {
    const { count } = this;
    const { x, y, w, h } = room;
    const many = Array.from({ length: count }, (_, i) => i + 1);
    const best = this.largest(room);
    // Of all that are nearly as large as can be, the one shaped most like the room, with full rows if there is a choice.
    const odd = (columns: number): number => {
      const high = Math.ceil(count / columns);
      return Math.abs(Math.log((columns / high) * (h / w))) + (high * columns > count ? 0.5 : 0);
    };
    const columns = many.filter((n) => this.size(room, n) > best * 0.9).reduce((a, b) => (odd(b) < odd(a) ? b : a));
    const rows = Math.ceil(count / columns);
    const cell = this.size(room, columns);
    this.cell = cell;
    for (let i = 0, row = 0; row < rows; row++) {
      const across = Math.floor((count * (row + 1)) / rows) - Math.floor((count * row) / rows);
      for (let k = 0; k < across; k++, i++) {
        const [dx, dy] = [(k - (across - 1) / 2) * cell, (row - (rows - 1) / 2) * cell];
        const loose = cell * 0.05;
        this.x[i] = x + w / 2 + dx + (hash(i, 21) - 0.5) * loose;
        this.y[i] = y + h / 2 + dy + (hash(i, 22) - 0.5) * loose;
        this.far[i] = Math.hypot(dx, dy) / Math.hypot(w / 2, h / 2);
      }
    }
  }

  /** Where the music box goes meanwhile. While another page is up, the room beside the words is not the one it will have. */
  stand(stage: Stage, up: boolean): Stand {
    if (up || !this.laid) this.lay(stage);
    return this.music;
  }

  holding({ safe }: Stage, x: number, y: number): boolean {
    return x > safe.x && x < safe.x + safe.w && y > safe.y && y < this.key.y - this.key.h / 2;
  }

  /** From the middle outwards. They come off all at the same time. */
  all({ sound }: Stage): void {
    for (let i = 0; i < this.count; i++) {
      const wait = 0.05 + (this.far[i] ?? 0) * 0.9 + (this.h2[i] ?? 0) * 0.08;
      this.since[i] = -wait;
      this.holds[i] = 2 - wait + (this.h1[i] ?? 0) * 0.35;
    }
    this.tried = 0;
    sound.hit('stamp', 0.4);
  }

  /** `here` runs up as the page arrives, `gone` as it leaves. */
  draw(stage: Stage, f: Frame, up: boolean, here: number, gone: number): void {
    if (here <= 0 || gone >= 1) return;
    const { paper, hh, still, sound } = stage;
    const { pointer } = f;
    const { count, cell, x: xs, y: ys } = this;
    const s = cell / CELL;
    const reach = Math.max(34, cell * 0.5);
    const big = !this.around;
    const [ring, tick] = [INK[this.season.pen], INK[this.season.tick]];
    let fresh = false;
    for (let i = 0; i < count; i++) {
      const d = this.far[i] ?? 0;
      const [h1, h2] = [this.h1[i] ?? 0, this.h2[i] ?? 0];
      const p = settle(clamp(here * 1.9 - h1 * 0.55 - (1 - d) * 0.35));
      const q = leave(clamp(gone * 1.8 - h2 * 0.5 - d * 0.3));
      if (q >= 1 || p <= 0) continue;
      const [x0, y0] = [xs[i] ?? 0, ys[i] ?? 0];
      const x = x0 + (1 - p) * (h2 - 0.5) * 240 + q * (x0 - this.music.x) * 1.4;
      const y = y0 - (1 - p) * (hh * 1.3 + h1 * 300) + q * (300 * h1 - 520);
      look.c = ring;
      look.c2 = ring;
      look.s = s * 0.98;
      look.r = (1 - p) * (h1 - 0.5) * 9 + q * (h2 - 0.5) * 11 + (h1 - 0.5) * 0.13;
      look.z = 1.2 + (big ? 3 : 0) + (1 - p) * 120 + q * 160;
      look.on = 0;
      look.a = 1 - smooth(q, 0.6, 1);
      look.shade = p < 1 || q > 0 ? 0.7 : big ? 0.8 : 0.35;
      look.seed = i % 11;
      if (big) {
        look.c = this.season.blank;
        paper.rect(x, y, 17.5 * look.s, 17.5 * look.s, { ...look, s: 1 });
        look.c = ring;
        look.z += 1;
        look.on = look.z - 1;
      }
      const shape = this.rings[i % this.rings.length];
      if (shape) paper.put(shape, x, y, look);

      let t = this.since[i] ?? NEVER;
      if (up && p > 0.98 && pointer.here && (t === NEVER || t > 0.3) && Math.abs(pointer.x - x) < reach && Math.abs(pointer.y - y) < reach && (big || Math.hypot(pointer.x - x, pointer.y - y) < reach)) {
        t = t > 0.3 ? 0.3 : 0;
        this.holds[i] = 1 + h1 * 0.8;
      }
      if (t === NEVER) continue;
      fresh ||= t <= 0 && t + f.dt > 0;
      t += f.dt;
      const off = t - (this.holds[i] ?? 0);
      this.since[i] = off > 1.1 || (still && off > 0) ? NEVER : t;
      if (t <= 0) continue;
      const on = clamp(t * 5.5);
      const drop = Math.max(0, off);
      look.c = tick;
      look.c2 = tick;
      look.s = s * lerp(2.1, 1.05, settle(on));
      look.r += (1 - on) * 0.5 + drop * (h2 - 0.5) * 9;
      look.on = look.z;
      look.z += 1.6 + (1 - on) * 26 + drop * 60;
      look.a *= clamp(on * 4) * (1 - smooth(drop, 0.55, 1.1));
      look.shade = 0.6;
      const mark = this.ticks[i % this.ticks.length];
      if (mark) paper.put(mark, x + s * 1.5 + drop * (h1 - 0.5) * 130, y - s * 1.5 + drop * drop * 760, look);
    }
    this.hush -= f.dt;
    if (fresh && this.hush <= 0) {
      this.hush = 0.055 + hash(Math.round(f.bt * 60)) * 0.04;
      sound.hit('tap', 0.2);
    }
    if (this.tried < 2.1 && this.tried + f.dt >= 2.1) sound.hit('flutter');
    this.tried += f.dt;
  }

  /** What they are and how many, and the way to be rid of them. */
  tell(stage: Stage, up: boolean, here: number, gone: number): void {
    const { say } = this.env;
    const { x, y, w, h, size } = this.key;
    const a = smooth(here, 0.6, 1) * (1 - smooth(gone, 0, 0.3));
    if (a <= 0) return;
    const { paper } = stage;
    const { pen, blank } = this.season;
    const mark = this.rings[0];
    const way = fromRight(this.lines[0] ?? '') ? -1 : 1;
    paper.push(x, y, -0.012);
    paper.rect(0, 0, w, h, { c: INK.white, z: 6, on: 1, a, off: 3, seed: 5 });
    const [mx, my] = [way * (size * 1.1 - w / 2), size * 0.92 - h / 2];
    paper.rect(mx, my, size * 0.72, size * 0.72, { c: blank, z: 6.6, on: 6, a, off: 0.4 });
    if (mark) paper.put(mark, mx, my, { c: INK[pen], s: (size * 0.86) / 20, a, z: 7.2, on: 6 });
    this.lines.forEach((line, i) => stage.write(line, mx + way * size * 0.78, my + size * (0.34 + i * 1.15), size, { c: INK.aubergine, a, z: 6.8, on: 6 }, { narrow: true, align: way < 0 ? 'right' : 'left' }));
    paper.pop();
    if (!up || here < 0.9) return;
    const box = this.music;
    const hot = stage.spot('tick', say.middleTick, box.x, box.y - box.size * 0.3, box.size * 1.1, box.size * 0.8, () => this.all(stage));
    const held = this.tried > 2.4 && this.tried < 6;
    if (held || (hot && this.tried > 2.4)) stage.slip(held ? say.middleNice : say.middleTick, box.x + box.size * 0.02, box.y - box.size * 0.96, { width: 240, side: 'right' });
  }
}
