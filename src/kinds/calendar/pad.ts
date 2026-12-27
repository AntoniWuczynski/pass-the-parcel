import { along, cut, disc, fringe, pts, star } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { fitted, wide } from '../../lettering.js';
import { type RGB, clamp, follow, hash, lerp, mix3, smooth } from '../../math.js';
import type { Look } from '../../paper.js';
import type { Shape } from '../../sdf.js';
import type { Frame, Stage } from '../../types.js';
import type { Days, Leaf } from './days.js';

/** One leaf, in calendar units. */
export const W = 430;
export const H = 560;
/** The board, the pad and what they hang from. */
export const TALL = 862;
export const WIDE = 590;

const FLYING = 26;
const AIR = 0.95;
/** Seconds the calendar waits at a flag on its way through the year. */
const REST = 0.34;
const BACK = mix3(INK.aubergine, INK.beetroot, 0.42);

const BIRD = 'M -92 34 C -74 -6 -40 -22 -8 -24 C 4 -58 34 -76 60 -62 L 84 -56 L 62 -46 C 62 -20 48 8 22 26 C -6 44 -48 48 -92 34 Z';
const WING = 'M -36 6 C -30 -26 -2 -34 22 -14 C 14 12 -12 24 -36 6 Z';
const LEAFY = 'M 0 0 C 14 -26 44 -40 78 -36 C 66 -8 34 8 0 0 Z';

export interface Area {
  /** The middle of the pad, and how big a calendar unit is. */
  readonly x: number;
  readonly y: number;
  readonly s: number;
}

interface Flight {
  d: number;
  t: number;
  back: boolean;
}

/** The height of a baseline, and how large the letters on it are. */
type Line = readonly [y: number, size: number];
/** Everything on a leaf, up close and from afar, where the small print is left out and the rest gets its room. */
type Print = readonly { readonly text: string; readonly c: RGB; readonly near: Line; readonly far: Line | null }[];
/** The small print, and how many pixels high it has to be for anybody to read it. */
const NOTE = 40;
const READABLE = 11;

/** The tear-off calendar. It hangs on a painted board, and its leaves come off one by one or a year at a time. */
export class Pad {
  /** Where the calendar is, and where it is going. */
  now: number;
  goal: number;
  /** Days to stop at on the way. */
  private stops: number[] = [];
  private rested = 0;
  private thick = 1;
  private song = 9;
  private next = 0;
  /** From 0 to 1, how far off it is. */
  private far = 0;
  private readonly flights: Flight[] = Array.from({ length: FLYING }, () => ({ d: 0, t: 1, back: false }));
  private readonly prints = new Map<number, Print>();
  private readonly shapes: Readonly<Record<'card' | 'hem' | 'bird' | 'wing' | 'leaf' | 'big' | 'mid' | 'small' | 'halo' | 'corner' | 'nail', Shape>>;

  constructor(private readonly stage: Stage, private readonly env: Env, private readonly days: Days) {
    this.now = this.goal = days.start;
    this.thick = days.leaf(days.start).left;
    const { atlas } = stage;
    this.shapes = {
      card: cut(atlas, [pts('-262,112 -266,-60 -206,-98 -150,-92 -118,-138 -48,-146 0,-186 50,-145 120,-140 148,-92 208,-96 264,-58 262,112')], 320),
      hem: cut(atlas, [fringe(524, 46, 17, 26, true)], 300),
      bird: cut(atlas, along(BIRD, 11, 0.6, 3), 150),
      wing: cut(atlas, along(WING, 9, 0.5, 4), 70),
      leaf: cut(atlas, along(LEAFY, 11, 0.5, 5), 70),
      big: cut(atlas, [star(9, 66, 38, 0.05, 2)], 120),
      mid: cut(atlas, [star(9, 42, 24, 0.05, 6)], 80),
      small: cut(atlas, [disc(17, 9, 0.08, 7)], 40),
      halo: cut(atlas, [disc(100, 15, 0.05, 11)], 160),
      corner: cut(atlas, [pts('0,0 -58,0 -7,-52 0,-54')], 70),
      nail: cut(atlas, [disc(15, 9, 0.08, 9)], 40),
    };
  }

  /** Straight there, as far as the leaves can fly. */
  to(d: number): void {
    this.stops = [];
    this.goal = clamp(d, 0, this.days.last);
  }

  /** Off through the year, with a short rest at each of these days. */
  run(stops: readonly number[]): void {
    this.stops = [...stops];
    this.rested = REST;
  }

  /** There already, without any flying. */
  jump(d: number): void {
    this.to(d);
    this.now = this.goal;
    this.thick = this.days.leaf(this.goal).left;
  }

  get today(): number {
    return Math.round(this.now);
  }

  get rests(): boolean {
    return this.now === this.goal;
  }

  /** Moves by whole days, and lets go of a leaf for some of them. */
  turn(dt: number): void {
    const { stage, days } = this;
    if (stage.still) this.now = this.goal = this.stops.splice(0).at(-1) ?? this.goal;
    if (this.now === this.goal && this.stops.length) {
      this.rested += dt;
      if (this.rested < REST) return;
      this.goal = this.stops.shift() ?? this.goal;
      this.rested = 0;
    }
    const before = this.today;
    const gap = this.goal - this.now;
    // However long the year was, it is over in about four seconds, flags or no flags.
    const [ease, least, whole] = this.stops.length ? [9, 14, 1.8] : [3.2, 5, 3];
    const speed = Math.min(Math.abs(gap) * ease + least, Math.max(10, (days.last - days.start) / whole));
    this.now = Math.abs(gap) <= speed * dt ? this.goal : this.now + Math.sign(gap) * speed * dt;
    this.thick = lerp(this.thick, days.leaf(this.today).left, 1 - Math.exp(-9 * dt));
    const after = this.today;
    if (after === before) return;
    const step = after > before ? 1 : -1;
    const f = this.flights[this.next];
    if (f) [f.d, f.t, f.back] = [step > 0 ? after - 1 : after, 0, step < 0];
    this.next = (this.next + 1) % FLYING;
    if (Math.abs(after - before) < 2 && Math.abs(gap) < 12) stage.sound.hit('flutter', 0.7);
    else if (hash(after) > 0.6) stage.sound.hit('flutter', 0.4);
  }

  private print(d: number): Print {
    let print = this.prints.get(d);
    if (!print) {
      const { month, number, week, note, red }: Leaf = this.days.leaf(d);
      const c = red ? INK.poppy : INK.aubergine;
      const small = fitted(note, W - 44, NOTE * 2, NOTE, { rows: 2, lead: 1 });
      // A second line pushes the others up.
      const up = small.lines.length > 1 ? 14 : 0;
      print = [
        ...([[month, [-160, 62], [-152, 90]], [number, [112, 348], [118, 348]], [week, [176, 54], [206, 84]]] as const).map(([text, [y0, near], [y1, far]]) => {
          const most = (W - 44) / wide(text);
          return { text, c, near: [y0 - up, Math.min(near, most)], far: [y1, Math.min(far, most)] } as const;
        }),
        ...small.lines.map((text, i) => ({ text, c: INK.raspberry, near: [230 - up + i * NOTE, small.size], far: null }) as const),
      ];
      this.prints.set(d, print);
    }
    return print;
  }

  /** A leaf anywhere in space. Whatever is printed on it turns with it. */
  private leaf(d: number, x: number, y: number, z: number, r = 0, rx = 0, ry = 0, on = 0): void {
    const { paper } = this.stage;
    paper.rect(x, y, W, H, { r, rx, ry, c: INK.white, c2: INK.sky, z, on, off: 1.6, seed: d % 13 });
    const [cx, sx, cy, sy, cr, sr] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(r), Math.sin(r)];
    if (cx * cy < 0) return;
    const flat = r === 0 && rx === 0 && ry === 0;
    for (const { text, c, near, far } of this.print(d)) {
      const a = far ? 1 : 1 - this.far;
      if (a < 0.01) continue;
      const ly = lerp(near[0], (far ?? near)[0], this.far);
      const size = lerp(near[1], (far ?? near)[1], this.far);
      if (flat) {
        this.stage.write(text, x, y + ly, size, { c, a, z: z + 0.8, on: z, shade: 0.5 }, { align: 'middle', narrow: true });
        continue;
      }
      // The same turn the shader gives the leaf, so the line stays glued to it.
      const py = ly * cx;
      const pz = ly * sx;
      const qx = pz * sy;
      const qz = pz * cy;
      this.stage.write(text, x + qx * cr - py * sr, y + qx * sr + py * cr, size, { c, a, r, rx, ry, z: z + qz + 2, on: z + qz, shade: 0 }, { align: 'middle', narrow: true });
    }
  }

  /** `gone` is how far it has flown up out of the picture. `told` is whether the meadow says what the small print does. `behind` draws whatever hides behind the pad. */
  draw(f: Frame, { x, y, s }: Area, gone: number, corners: boolean, told: boolean, behind: () => void): void {
    const { stage, shapes, thick: left } = this;
    const { paper } = stage;
    const far = Number(told && NOTE * s * stage.view.k < READABLE);
    this.far = stage.still ? far : follow(this.far, far, 8, f.dt);
    paper.put(shapes.halo, x + 30 * s, y - 90 * s, { c: BACK, z: 0, shade: 0, s: s * 4.7, a: 1 - gone });
    this.song += f.dt;
    paper.push(x, y - gone * (stage.hh * 2.3), gone * -0.12, s);
    const top = -H / 2 - 104;
    paper.rect(0, top - 232, 3, 130, { c: INK.straw, r: 0.5, z: 5 });
    paper.rect(0, top - 232, 3, 130, { c: INK.straw, r: -0.5, z: 5 });
    behind();
    paper.put(shapes.nail, 0, top - 286, { c: INK.snow, z: 9 });
    paper.put(shapes.card, 0, top, { c: INK.poppy, z: 8 });
    this.ornament(top);
    // The pad gets thinner as the year goes.
    const thick = 3 + left * 24;
    for (let i = 4; i >= 0; i--) paper.rect(2.5 * i * left + 1, 3.4 * i * left + 1, W + 2, H, { c: i % 2 ? INK.sky : INK.snow, z: 9 + thick * (1 - i / 5), on: i === 4 ? 0 : 9 + thick * (1 - (i + 1) / 5), off: 1, seed: i });
    const z = 10 + thick;
    this.leaf(this.today, 0, 0, z, 0, 0, 0, z - 2);
    if (corners && gone === 0) this.corners(z);
    paper.put(shapes.hem, 0, top + 114, { c: INK.poppy, z: z + 9, on: z });
    paper.rect(0, top + 95, 528, 15, { c: INK.marigold, z: z + 11, on: z + 9, off: 1.5 });
    paper.pop();
    this.loose(f.dt, x, y - gone * stage.hh * 2.3, s);
  }

  /** Dog-eared corners: one tears a day off, the other puts one back. */
  private corners(z: number): void {
    const { stage, env, days } = this;
    for (const [side, id, label, by] of [[1, 'off', env.say.calendarOff, 1], [-1, 'back', env.say.calendarBack, -1]] as const) {
      const to = this.goal + by;
      if (to < 0 || to > days.last) continue;
      const x = (side * W) / 2;
      const [sx, sy, k] = stage.paper.where(x, H / 2);
      // A finger wants more room than a small corner has. It gets it on the leaf, because the flags are just below.
      const wide = Math.max(76 * k, 44 / stage.view.k);
      const hot = stage.spot(id, label, sx - (side * wide) / 2, sy - wide / 2, wide, wide, () => this.to(to));
      stage.paper.put(this.shapes.corner, x, H / 2, { c: INK.sky, mirror: side < 0, z: z + (hot ? 7 : 3), on: z, s: hot ? 1.25 : 1 });
    }
  }

  private ornament(top: number): void {
    const { shapes, stage, env } = this;
    const at = (shape: Shape, x: number, y: number, look: Look): void => stage.paper.put(shape, x, top + y, { z: 10, on: 8, ...look });
    // They were only painted on until somebody touched one.
    const flap = this.song < 1.2 && !stage.still ? Math.sin(this.song * 26) * (1 - this.song / 1.2) : 0;
    for (const m of [-1, 1]) {
      const how = { mirror: m < 0 };
      for (const [x, y, r, s, c] of [[58, 60, 0.2, 1.25, INK.bottle], [66, 4, -0.75, 1, INK.leaf], [18, -72, -1.15, 0.86, INK.bottle], [196, 60, -0.5, 0.95, INK.leaf]] as const) at(shapes.leaf, x * m, y, { ...how, c, r: r * m, s });
      const up = -Math.abs(flap) * 9;
      at(shapes.bird, 152 * m, 4 + up, { mirror: m > 0, c: INK.white, z: 12 - up, on: 9, r: flap * 0.07 * m });
      at(shapes.wing, 142 * m, 12 + up, { mirror: m > 0, c: INK.cornflower, z: 14 - up, on: 12, s: 1.1, r: flap * 0.7 * m });
      at(shapes.small, 104 * m, -28 + up, { c: INK.aubergine, z: 14 - up, on: 12, s: 0.22 });
      at(shapes.small, 232 * m, 24, { c: INK.straw, s: 0.9 });
      at(shapes.small, 92 * m, -104, { c: INK.straw, s: 0.8 });
      const [sx, sy, k] = stage.paper.where(150 * m, top + 4);
      stage.spot(m < 0 ? 'bird' : 'mate', env.say.calendarBird, sx, sy, 170 * k, 110 * k, () => {
        this.song = 0;
        stage.sound.hit('bell', 0.8);
      });
    }
    at(shapes.big, 0, -2, { c: INK.straw, z: 12 });
    at(shapes.mid, 0, -2, { c: INK.raspberry, z: 15, on: 12, r: 0.3 });
    at(shapes.small, 0, -2, { c: INK.white, z: 17, on: 15 });
    at(shapes.mid, 0, -118, { c: INK.white, z: 12, s: 0.66 });
    at(shapes.small, 0, -118, { c: INK.poppy, z: 14, s: 0.62, on: 12 });
  }

  /** The leaves that are in the air. */
  private loose(dt: number, x: number, y: number, s: number): void {
    const { stage, flights } = this;
    const { paper } = stage;
    for (let i = 0; i < FLYING; i++) {
      const f = flights[(this.next + i) % FLYING];
      if (!f || f.t >= 1) continue;
      f.t = Math.min(1, f.t + dt / AIR);
      const t = f.back ? 1 - f.t : f.t;
      const h1 = hash(f.d, 3) - 0.5;
      const h2 = hash(f.d, 4) - 0.5;
      const e = t ** 1.6;
      const drop = -H * 0.03 * Math.sin(Math.PI * Math.min(1, t * 2)) + e * e * 1150 + h2 * 160 * e;
      const floor = stage.art.y + stage.art.h;
      paper.push(x, y, 0, s);
      // On a tall screen the words are underneath, so the leaf is gone before it reaches them.
      if (stage.tall) paper.opacity = 1 - smooth(y + (drop + H * 0.3) * s, floor - 130, floor);
      this.leaf(f.d, e * h1 * 1500 - 40 * e, drop, 40 + e * 330 + 90 * Math.sin(Math.PI * t), e * h2 * 2.6, -(1.05 + h1 * 0.4) * smooth(t, 0, 0.35) - e * (1 + h2), e * h1 * 2.4);
      paper.opacity = 1;
      paper.pop();
    }
  }
}
