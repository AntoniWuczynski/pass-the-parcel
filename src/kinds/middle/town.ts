import { type Outline, along, box, cut, disc, nudge, pts, star } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { type RGB, TAU, hash, lerp, mix3, smooth } from '../../math.js';
import type { Look } from '../../paper.js';
import { fill } from '../../say.js';
import type { Shape } from '../../sdf.js';
import type { Frame, Stage } from '../../types.js';
import { HEART } from './box.js';
import type { Weather } from './schema.js';
import { SEASONS, type Season, quiet } from './weather.js';

/** A small town with a red house at the end of it, and hills in front. */

/** Where the town stands on the page. */
export interface Street {
  readonly x: number;
  readonly w: number;
  readonly horizon: number;
  /** How large everything is. */
  readonly k: number;
  /** Runs up as the set is raised. */
  readonly up: number;
  /** 0 in the afternoon, 1 at night. */
  readonly dusk: number;
}

interface House {
  readonly wall: Shape;
  readonly roof: Shape;
  readonly w: number;
  readonly h: number;
  /** The middle of each window, from the ground up. */
  readonly panes: readonly (readonly [number, number])[];
}

/** Across the room from its middle, which house, how large, and the colour of the wall. */
const PLACES = [[-0.45, 1, 0.8, 'cornflower'], [-0.31, 2, 0.86, 'raspberry'], [-0.17, 0, 0.95, 'petrol'], [-0.035, 3, 0.98, 'marigold'], [0.11, 4, 1, 'lilac'], [0.24, 1, 0.9, 'beetroot'], [0.54, 0, 0.94, 'cornflower'], [0.68, 3, 0.86, 'bottle']] as const;
const TOWER = -0.385;
/** The red house: across the room from its middle, below the horizon, and how large. */
const HOME = { x: 0.31, y: 64, s: 1.05 } as const;
const HOME_PANES = [[-38, -158], [-66, -62], [66, -62], [38, -158]] as const;
/** Firs in the snow, round trees in any other weather: across, down, how large. */
const TREES = [[-0.8, 44, 1.2], [-0.67, 34, 0.9], [-0.53, 30, 0.86], [-0.44, 38, 1.12], [0.485, 40, 0.92], [0.6, 46, 1.25], [0.75, 38, 1]] as const;
/** The one that has lost its leaves when it snows. */
const BARE = -0.27;

const arc = (x: number, y: number, r: number, from: number, to: number, n: number): Outline =>
  Array.from({ length: n }, (_, i) => {
    const a = lerp(from, to, i / (n - 1));
    return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const;
  });

export class Town {
  private readonly season: Season;
  private readonly houses: readonly House[];
  private readonly hills: readonly Shape[];
  private readonly home: Readonly<Record<'wall' | 'roof' | 'chimney' | 'door' | 'heart' | 'path', Shape>>;
  private readonly bits: Readonly<Record<'fir' | 'cap' | 'bare' | 'trunk' | 'crown' | 'tuft' | 'sun' | 'moon' | 'tower' | 'spire' | 'face' | 'foot' | 'star', Shape>>;
  /** What a tap has done to the windows of a house: all on or all off, one after the other. */
  private readonly taps = new Map<number, { readonly lit: boolean; readonly before: boolean | null; since: number }>();

  constructor(private readonly stage: Stage, private readonly env: Env, private readonly weather: Weather) {
    const { atlas } = stage;
    this.season = SEASONS[weather];
    const house = (w: number, h: number, gable: Outline, seed: number): House => {
      const [columns, floors] = [Math.floor(w / 28), Math.floor((h - 40) / 37)];
      return {
        w, h,
        wall: cut(atlas, [nudge([[-w / 2, 0], [-w / 2, -h], ...gable.map(([x, y]) => [x * w, -h - y] as const), [w / 2, -h], [w / 2, 0]], 1.4, seed)], 210),
        roof: cut(atlas, [nudge([[-w / 2 - 5, -h + 3], ...gable.map(([x, y]) => [x * w * 1.05, -h - y - 9] as const), [w / 2 + 5, -h + 3], ...[...gable].reverse().map(([x, y]) => [x * w * 0.92, -h - y + 3] as const)], 1, seed + 4)], 150),
        panes: Array.from({ length: columns * floors }, (_, n) => [((n % columns) - (columns - 1) / 2) * 27, -h + 24 + (floors - 1 - Math.floor(n / columns)) * 37] as const),
      };
    };
    this.houses = [
      house(104, 178, pts('-0.5,8 -0.3,10 -0.3,34 -0.14,36 -0.14,58 0.14,58 0.14,36 0.3,34 0.3,10 0.5,8'), 1),
      house(92, 214, pts('-0.5,6 -0.02,64 0.5,6'), 2),
      house(120, 158, pts('-0.5,6 -0.34,44 0.34,46 0.5,6'), 3),
      house(84, 232, pts('-0.5,6 -0.36,8 -0.2,40 0,54 0.2,40 0.36,8 0.5,6'), 4),
      house(116, 184, pts('-0.5,13 0.5,15'), 5),
    ];
    const hill = (d: string, seed: number): Shape => cut(atlas, along(d, 46, 2.5, seed), 520);
    this.hills = [
      hill('M -1000 24 C -760 -26 -520 6 -260 -8 C 40 -28 300 26 560 -6 C 760 -26 900 -4 1000 6 L 1000 1500 L -1000 1500 Z', 2),
      hill('M -1000 -2 C -700 34 -440 58 -120 26 C 180 -6 460 -16 720 22 C 860 40 940 26 1000 18 L 1000 1500 L -1000 1500 Z', 5),
      hill('M -1000 62 C -760 20 -520 14 -240 44 C 120 82 420 60 700 28 C 840 12 940 24 1000 34 L 1000 1500 L -1000 1500 Z', 8),
    ];
    const piece = (outline: Outline, res: number): Shape => cut(atlas, [outline], res);
    this.home = {
      wall: piece(pts('-100,0 -97,-168 -2,-254 97,-170 101,0'), 260),
      roof: piece(pts('-125,-145 -1,-273 125,-148 112,-131 -1,-243 -112,-130'), 260),
      chimney: piece(pts('45,-190 45,-274 41,-275 41,-286 78,-287 78,-276 74,-275 74,-190'), 100),
      door: piece(pts('0,0 0,-108 51,-107 52,0'), 110),
      heart: cut(atlas, along(HEART, 8, 0.4, 5), 70),
      path: piece(pts('-27,1 27,1 22,20 4,44 -40,74 -78,120 -290,120 -214,82 -130,56 -62,30 -34,14'), 190),
    };
    this.bits = {
      fir: piece(pts('-7,6 -7,-14 -52,-12 -24,-52 -40,-50 -16,-90 -28,-88 0,-142 28,-88 16,-90 40,-50 24,-52 52,-12 7,-14 7,6'), 150),
      cap: piece(pts('0,-146 20,-100 8,-108 -2,-98 -10,-106 -21,-100'), 60),
      bare: piece(pts('-9,4 -6,-60 -34,-104 -30,-107 -8,-78 -10,-128 -40,-172 -36,-175 -8,-142 -4,-206 0,-207 2,-150 26,-184 30,-181 4,-134 6,-96 38,-138 42,-135 8,-78 9,4'), 180),
      trunk: piece(pts('-7,6 -5,-62 -24,-96 -19,-100 1,-74 17,-104 22,-101 6,-60 8,6'), 100),
      crown: piece(disc(52, 11, 0.13, 4, 1.06), 110),
      tuft: piece(disc(28, 8, 0.16, 7, 0.92), 60),
      sun: piece(disc(66, 15, 0.04, 3), 110),
      moon: piece([...arc(0, 0, 60, 0.68, 4.87, 15), ...arc(26, -10, 52, 4.39, 1.16, 11)], 110),
      tower: piece(box(58, 270, 1.4, 5), 170),
      spire: piece(pts('-40,3 -34,-10 0,-112 34,-11 41,2'), 120),
      face: piece(disc(23, 14, 0.03, 4), 54),
      foot: piece(disc(8, 7, 0.1, 6, 0.42), 26),
      star: piece(star(5, 10, 4.2, 0.08, 4), 34),
    };
  }

  /** The doorstep of the red house, and how high its door is. */
  doorstep({ x, w, horizon, k }: Street): { readonly x: number; readonly y: number; readonly h: number } {
    return { x: x + w * (0.5 + HOME.x), y: horizon + HOME.y * k, h: 108 * k * HOME.s };
  }

  private shade(c: RGB, dusk: number): RGB {
    return mix3(c, INK.night, dusk * 0.3);
  }

  private hill(n: 0 | 1 | 2, dusk: number): RGB {
    return mix3(INK[this.season.hills[n]], mix3(INK.night, INK[this.season.dark], 0.2 + n * 0.09), dusk);
  }

  /** `full` is whether all of its windows were lit before anybody touched it. */
  private toggle(i: number, full: boolean): void {
    const before = this.taps.get(i)?.lit ?? null;
    this.taps.set(i, { before, lit: !(before ?? full), since: this.stage.still ? 9 : 0 });
    this.stage.sound.hit('click');
  }

  /** `own` is what a window does when nobody has touched the house. */
  private lit(i: number, n: number, own: boolean): boolean {
    const tap = this.taps.get(i);
    return (tap && (tap.since > n * 0.07 ? tap.lit : tap.before)) ?? own;
  }

  /** Everything that is further away than the houses. */
  sky({ x, w, horizon, k, up, dusk }: Street): void {
    const { paper, hw, hh, tall, safe } = this.stage;
    const drop = (1 - up) * hh * 2.2;
    paper.rect(0, horizon / 2 - hh / 2 - drop, hw * 2 + 60, hh + horizon + 60, { c: mix3(INK[this.season.sky], INK.night, dusk), z: 1, off: 6 });
    if (this.weather !== 'stars')
      for (let i = 0; i < 70 && dusk > 0.3; i++) {
        const [sx, sy] = [(hash(i, 31) * 2 - 1) * hw, lerp(-hh, horizon - 190 * k, hash(i, 32))];
        const a = smooth(dusk, 0.35 + hash(i, 35) * 0.4, 0.8 + hash(i, 35) * 0.2) * (1 - quiet(this.stage, sx, sy));
        if (a > 0) paper.put(this.bits.star, sx, sy, { c: INK.straw, z: 3, on: 1, s: 0.45 + hash(i, 33) * 0.7, r: hash(i, 34) * 6, a });
      }
    const high = Math.max(horizon - 330 * k, tall ? safe.y + 62 * k : -hh);
    if (dusk < 1) paper.put(this.bits.sun, x + w * 0.62, high + 60 * k + dusk * 460 * k - drop * 0.6, { c: mix3(INK.straw, INK.poppy, 0.35), z: 3, on: 1, s: k });
    if (dusk > 0) paper.put(this.bits.moon, x + w * 0.6, high + (1 - dusk) * 420 * k - drop * 0.6, { c: INK.straw, z: 5, on: 1, s: k * 0.92, r: -0.25 });
  }

  /** From the houses down to the hill in front. `homecoming` lights up the red house, `ajar` is how far its door is open. */
  land(f: Frame, street: Street, homecoming: number, ajar: number): void {
    const { stage: { paper, hw, still }, season } = this;
    const { x, w, horizon, k, up, dusk } = street;
    const mid = x + w / 2;
    for (const tap of this.taps.values()) tap.since += f.dt;
    const rise = (order: number): number => (still ? 0 : (1 - smooth(up, 0.25 + order * 0.05, 0.6 + order * 0.05)) * 420);
    const roof = (n: number): RGB => mix3(INK[season.roofs[n % season.roofs.length] ?? 'white'], this.weather === 'snow' ? INK.lilac : INK.night, dusk * (this.weather === 'snow' ? 0.5 : 0.25));
    const light = { on: mix3(INK.straw, INK.marigold, dusk * 0.4), off: mix3(INK.night, INK.aubergine, dusk) };
    this.clock(mid + TOWER * w, horizon + 14 + rise(3), k * 0.94, light.on, dusk, up);
    PLACES.forEach(([dx, kind, s, wall], i) => {
      const h = this.houses[kind];
      if (!h) return;
      const [hx, hy, hs] = [mid + dx * w, horizon + 16 + rise(i), s * k];
      const z = 6 + (i % 2) * 3;
      paper.push(hx, hy, 0, hs);
      paper.put(h.wall, 0, 0, { c: this.shade(INK[wall], dusk), z, on: 2 });
      paper.put(h.roof, 0, 0, { c: roof(i), z: z + 2, on: z });
      h.panes.forEach(([px, py], n) => {
        const own = hash(i * 40 + n, 8) < 0.42 + dusk * 0.2;
        paper.rect(px, py, 13, 21, { c: this.lit(i, n, own) ? light.on : light.off, z: z + 0.9, on: z, off: 0.8, seed: n + i });
      });
      paper.pop();
      if (up >= 1 && Math.abs(hx) < hw - 30) this.stage.spot(`house-${i}`, this.env.say.middleHouse, hx, hy - (h.h * hs) / 2, h.w * hs, h.h * hs, () => this.toggle(i, false));
    });
    const wide = Math.max(1, hw / 960);
    ([0, 1, 2] as const).forEach((n) => {
      const hill = this.hills[n];
      if (n === 1) this.trees(street, rise(2));
      if (n === 2) this.red(street, rise(6), roof(0), light, homecoming, ajar);
      if (hill) paper.put(hill, 0, horizon + (12 + n * 46) * (n === 2 ? Math.max(k, 0.8) : 1) + (still ? 0 : (1 - smooth(up, 0.1 * n, 0.5 + 0.12 * n)) * 700), { c: this.hill(n, dusk), z: 12 + n * 7, on: 4 + n * 6, s: wide, seed: n });
    });
  }

  /** It is right. */
  private clock(x: number, y: number, k: number, light: RGB, dusk: number, up: number): void {
    const { stage, bits, env } = this;
    const { paper } = stage;
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    paper.push(x, y, 0, k);
    paper.put(bits.tower, 0, -135, { c: mix3(INK.pink, INK.lilac, dusk * 0.6), z: 4, on: 1 });
    paper.put(bits.spire, 0, -268, { c: mix3(INK.bottle, INK.night, dusk * 0.2), z: 6, on: 1 });
    paper.put(bits.face, 0, -228, { c: mix3(INK.white, light, dusk), z: 5, on: 4 });
    for (const [turn, long, broad] of [[(minutes / 720) * TAU, 11, 4.4], [((minutes % 60) / 60) * TAU, 17, 3]] as const) {
      paper.push(0, -228, turn);
      paper.rect(0, -long / 2 + 1.5, broad, long + 3, { c: INK.aubergine, z: 6, on: 5, off: 0.3 });
      paper.pop();
    }
    paper.pop();
    if (up < 1) return;
    const text = fill(env.say.middleClock, { time: new Intl.DateTimeFormat(env.language, { hour: 'numeric', minute: '2-digit' }).format(now) });
    if (stage.spot('clock', text, x, y - 235 * k, 76 * k, 130 * k, () => stage.sound.hit('bell', 0.5))) stage.slip(text, x, y - 270 * k, { width: 200 });
  }

  private trees({ x, w, horizon, k, dusk }: Street, rise: number): void {
    const { stage: { paper, art, tall }, season, bits, weather } = this;
    const mid = x + w / 2;
    const y = horizon + rise;
    // None behind the words.
    const trees = TREES.filter(([dx]) => tall || mid + dx * w > art.x + 60 * k);
    const put = (shape: Shape, dx: number, dy: number, s: number, look: Look): void => paper.put(shape, mid + dx * w, y + dy * k, { s: s * k, z: 14, on: 8, ...look });
    if (weather === 'snow') {
      for (const [dx, dy, s] of trees) {
        put(bits.fir, dx, dy, s, { c: this.shade(INK.bottle, dusk) });
        put(bits.cap, dx, dy, s, { c: mix3(INK.white, INK.lilac, dusk * 0.5), z: 15.5, on: 14 });
      }
      put(bits.bare, BARE, 48, 0.92, { c: INK.aubergine });
      return;
    }
    const { crowns } = season;
    const speckled: Look = weather === 'blossom' ? { pattern: 'dots', repeat: 17 } : {};
    [...trees, [BARE, 46, 1.05] as const].forEach(([dx, dy, s], i) => {
      const [tx, ty] = [mid + dx * w, y + dy * k];
      const [one, two] = [INK[crowns[i % crowns.length] ?? 'bottle'], INK[crowns[(i + 1) % crowns.length] ?? 'bottle']].map((c) => this.shade(c, dusk));
      put(bits.trunk, dx, dy, s, { c: this.shade(INK.beetroot, dusk) });
      paper.push(tx, ty, 0, s * k);
      paper.put(bits.crown, 0, -116, { c: one ?? INK.bottle, c2: two ?? INK.white, ...speckled, z: 16, on: 12, seed: i, r: i });
      paper.put(bits.tuft, 21, -96, { c: two ?? INK.bottle, z: 19, on: 16, r: i * 2 });
      paper.put(bits.tuft, -18, -132, { c: two ?? INK.bottle, z: 19, on: 16, s: 0.8, r: i * 3 });
      paper.pop();
    });
  }

  /** The house at the end of the street. It has the same heart on it as the box in the middle of the parcel. */
  private red(street: Street, rise: number, roof: RGB, light: { readonly on: RGB; readonly off: RGB }, homecoming: number, ajar: number): void {
    const { stage, home, weather, env } = this;
    const { paper } = stage;
    const { up, dusk, k } = street;
    const { x, y } = this.doorstep(street);
    const s = k * HOME.s;
    const i = PLACES.length;
    const wall = this.shade(INK.poppy, dusk);
    const white = mix3(INK.white, INK.lilac, dusk * 0.4);
    paper.push(x, y + rise, 0, s);
    const ground = this.hill(1, dusk);
    paper.put(home.path, 0, 0, { c: weather === 'snow' ? mix3(ground, INK.cornflower, 0.16) : mix3(ground, INK.white, dusk > 0.5 ? 0.22 : 0.55), z: 0.6, shade: 0.4 });
    if (ajar > 0) paper.put(home.path, 0, 0, { c: light.on, z: 0.8, shade: 0, a: ajar * 0.6 });
    paper.put(home.chimney, 0, 0, { c: this.shade(INK.beetroot, dusk), z: 13, on: 8 });
    paper.put(home.wall, 0, 0, { c: wall, z: 14, on: 6 });
    paper.put(home.roof, 0, 0, { c: roof, z: 19, on: 14 });
    paper.put(home.heart, 0, -204, { c: white, z: 15, on: 14, s: 0.62 });
    HOME_PANES.forEach(([px, py], n) => {
      const [w, h] = n % 3 ? [36, 46] : [30, 38];
      // Somebody left one of them on.
      const on = this.lit(i, n, n === 0 || homecoming * HOME_PANES.length > n);
      paper.rect(px, py, w + 9, h + 9, { c: white, z: 15, on: 14, off: 1, seed: n });
      paper.rect(px, py, w, h, { c: on ? light.on : light.off, z: 15.4, on: 15, off: 0.8, seed: n + 4 });
      for (const [bw, bh] of [[w, 3.4], [3.4, h]] as const) paper.rect(px, py, bw, bh, { c: white, z: 16, on: 15.4, off: 0.3 });
    });
    paper.rect(0, -57, 66, 116, { c: white, z: 15, on: 14, off: 1 });
    paper.rect(0, -54, 52, 108, { c: ajar > 0 ? light.on : light.off, z: 15.4, on: 15, off: 0.4 });
    paper.push(-26, 0);
    paper.put(home.door, 0, 0, { c: this.shade(INK.petrol, dusk), z: 16.5, on: 15.4, ry: -1.25 * ajar });
    if (ajar < 0.3) paper.rect(43, -52, 5, 8, { c: INK.straw, z: 18, on: 16.5, off: 0.6 });
    paper.pop();
    paper.rect(0, 2, 84, 9, { c: white, z: 16, on: 13, off: 1 });
    for (const [from, many] of [[-142, 4], [58, 5]] as const) {
      paper.rect(from + (many - 1) * 9, -14, many * 18 + 6, 5, { c: white, z: 21, on: 13, off: 0.6 });
      for (let n = 0; n < many; n++) paper.rect(from + n * 18, -11, 7, 32, { c: white, z: 21.6, on: 13, off: 1, seed: n });
    }
    paper.pop();
    if (up >= 1) stage.spot('house-red', env.say.middleHouse, x, y - 110 * s, 200 * s, 220 * s, () => this.toggle(i, homecoming >= 1));
  }

  /** One footprint in the snow. */
  print(x: number, y: number, s: number, dusk: number): void {
    this.stage.paper.put(this.bits.foot, x, y, { c: mix3(INK.lilac, INK.night, 0.15 + dusk * 0.6), s, z: 0.4, shade: 0, a: 0.6 });
  }
}
