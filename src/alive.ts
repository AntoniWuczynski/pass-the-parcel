import { along, cut, disc, pts } from './cut.js';
import { INK, type InkName } from './ink.js';
import { type RGB, clamp, mix3 } from './math.js';
import type { Paper } from './paper.js';
import type { Atlas, Bounds, Shape } from './sdf.js';
import { type Squares, squared } from './things/squares.js';
import { type Thing, Things } from './things/things.js';

/** What it takes to make a thing look alive: a pair of eyes, legs, arms, and knowing where on it they belong. */

/** Where everything is on a thing, in the units it was drawn in. */
export interface Anatomy {
  readonly box: Bounds;
  /** The middle between its eyes, and how large each may be. */
  readonly eyes: { readonly x: number; readonly y: number; readonly r: number };
  /** The paper the eyes sit on, for the lids. */
  readonly skin: RGB;
  /** The middle of what it stands on, and how far that reaches to either side. */
  readonly base: { readonly x: number; readonly reach: number };
  /** The lowest and the highest paper it has above or below a place. */
  readonly under: (x: number) => number;
  readonly over: (x: number) => number;
  /** Where a leg begins that would like to stand at `x`: right above, or at the nearest place that comes down to the ground. */
  readonly hip: (x: number) => readonly [x: number, y: number];
  /** How far it reaches to the left (-1) or right (1) at a height. */
  readonly side: (y: number, way: -1 | 1) => number;
}

/** The largest piece that hangs together, square by square. Nobody stands on a crumb that lies beside them. */
const trunk = ({ across, down, top }: Squares): readonly boolean[] => {
  const names = new Int16Array(across * down);
  const sizes = [0];
  for (let start = 0; start < names.length; start++) {
    if (names[start] || top(start % across, Math.floor(start / across)) < 0) continue;
    const found = [start];
    names[start] = sizes.length;
    for (const p of found)
      for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const [i, j] = [(p % across) + di, Math.floor(p / across) + dj];
        if (top(i, j) < 0 || names[j * across + i]) continue;
        names[j * across + i] = sizes.length;
        found.push(j * across + i);
      }
    sizes.push(found.length);
  }
  const largest = sizes.indexOf(Math.max(...sizes));
  return Array.from(names, (name) => name === largest);
};

export const anatomy = (thing: Thing): Anatomy => {
  const { parts, eyes: own } = Things.drawing(thing);
  const paper = squared(thing);
  const { box, cell, across, down, top } = paper;
  const at = (i: number): number => box.x + (i + 0.5) * cell;
  const deep = (j: number): number => box.y + (j + 0.5) * cell;
  const full = trunk(paper);
  const inside = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < across && j < down && full[j * across + i] === true;

  // How far it is from every square to the nearest edge, in two sweeps.
  const far = new Float32Array(across * down);
  const sweep = (from: number, step: number): void => {
    for (let n = 0; n < far.length; n++) {
      const p = from + n * step;
      const [i, j] = [p % across, Math.floor(p / across)];
      if (!inside(i, j)) continue;
      const near = (di: number, dj: number, d: number): number => (inside(i + di, j + dj) ? far[(j + dj) * across + i + di] ?? 0 : 0) + d;
      const best = Math.min(near(-step, 0, 1), near(0, -step, 1), near(-step, -step, 1.4), near(step, -step, 1.4));
      far[p] = step > 0 ? best : Math.min(far[p] ?? 0, best);
    }
  };
  sweep(0, 1);
  sweep(far.length - 1, -1);

  // Eyes want room, but a face is something near the top and in the middle. Whoever has a face already keeps it.
  const size = Math.max(box.w, box.h);
  const enough = size * 0.16;
  const [middle, brow] = [box.x + box.w / 2, box.y + box.h * 0.32];
  let eyes = { x: own?.[0] ?? middle, y: own?.[1] ?? brow, r: own?.[2] ?? 0 };
  let best = Number.NEGATIVE_INFINITY;
  for (let j = 0; j < down && !own; j++)
    for (let i = 0; i < across; i++) {
      if (!inside(i, j)) continue;
      const room = (far[j * across + i] ?? 0) * cell;
      const worth = Math.min(room, enough) - Math.abs(deep(j) - brow) * 0.36 - Math.abs(at(i) - middle) * 0.24;
      if (worth > best) [best, eyes] = [worth, { x: at(i), y: deep(j), r: clamp(room * 0.5, size * 0.055, size * 0.1) }];
    }
  // Of all the papers around the eyes, the skin is the one there is most of. The others are freckles.
  const around = new Map<InkName, number>();
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const ink = parts[top(i, j)]?.ink;
      if (ink && Math.hypot(at(i) - eyes.x, deep(j) - eyes.y) < eyes.r * 2.4) around.set(ink, (around.get(ink) ?? 0) + 1);
    }
  const [skin] = [...around].reduce((a, b) => (b[1] > a[1] ? b : a), ['straw', 0]);

  /** The first square with paper in a column or a row, from one end or from the other. */
  const first = (length: number, hit: (k: number) => boolean, back: boolean): number | null => {
    for (let n = 0; n < length; n++) if (hit(back ? length - 1 - n : n)) return back ? length - 1 - n : n;
    return null;
  };
  /** The same in the nearest line that has any paper at all. */
  const nearest = (line: number, lines: number, look: (line: number) => number | null): number => {
    const middle = Math.round(clamp(line, 0, lines - 1));
    for (let d = 0; d < lines; d++) for (const l of [middle - d, middle + d]) {
      const k = l >= 0 && l < lines ? look(l) : null;
      if (k !== null) return k;
    }
    return 0;
  };
  const lowest = (i: number): number | null => first(down, (j) => inside(i, j), true);
  const column = (x: number): number => (x - box.x) / cell - 0.5;
  const row = (y: number): number => (y - box.y) / cell - 0.5;
  // Whatever comes down nearly as far as the lowest point is something to stand on.
  const feet = Array.from({ length: across }, (_, i) => i).filter((i) => (lowest(i) ?? -1) >= down - 1 - Math.max(2, down * 0.14));
  const [from, until] = [at(feet[0] ?? across / 2), at(feet.at(-1) ?? across / 2)];
  const under = (x: number): number => deep(nearest(column(x), across, lowest)) + cell / 2;
  return {
    box,
    base: { x: (from + until) / 2, reach: (until - from + cell) / 2 },
    eyes,
    skin: INK[skin],
    under,
    hip: (x) => {
      const near = column(x);
      const to = (lowest(Math.round(near)) ?? -1) > row(box.y + box.h * 0.7) ? x : at(feet.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a), feet[0] ?? across / 2));
      return [to, under(to)];
    },
    over: (x) => deep(nearest(column(x), across, (i) => first(down, (j) => inside(i, j), false))) - cell / 2,
    side: (y, way) => at(nearest(row(y), down, (j) => first(across, (i) => inside(i, j), way > 0))) + (way * cell) / 2,
  };
};

interface Gaze {
  /** Where it looks, from -1 to 1 each way. */
  readonly to: readonly [number, number];
  /** 0 open, 1 shut. */
  readonly shut?: number;
  /** 0 calm, 1 surprised. */
  readonly brow?: number;
  readonly skin: RGB;
  readonly z: number;
}

interface Bent {
  readonly thick: number;
  readonly c: RGB;
  readonly z: number;
  /** Which way the knee or the elbow points. */
  readonly bend: -1 | 1;
}

export class Limbs {
  private readonly white: Shape;
  private readonly pupil: Shape;
  private readonly lid: Shape;
  private readonly brow: Shape;
  private readonly joint: Shape;
  private readonly shoe: Shape;
  private readonly open: Shape;
  private readonly fist: Shape;

  constructor(atlas: Atlas) {
    this.white = cut(atlas, [disc(20, 12, 0.03, 7)], 90);
    this.pupil = cut(atlas, [disc(8.5, 9, 0.05, 8)], 44);
    this.lid = cut(atlas, along('M -22 2 C -21 -28 21 -28 22 2 Z', 7, 0.3, 9), 80);
    this.brow = cut(atlas, [pts('-17,4 -8,-4 8,-5 17,2 7,1 -7,2')], 60);
    this.joint = cut(atlas, [disc(10, 9, 0.04, 3)], 30);
    this.shoe = cut(atlas, [pts('-12,-13 11,-13 14,-6 34,-2 38,9 -13,9')], 80);
    // A hand that waves, with the wrist at (0, 0).
    this.open = cut(atlas, [pts('-9,2 -11,-12 -24,-22 -20,-29 -8,-22 -11,-44 -3,-46 1,-27 5,-48 13,-46 11,-26 20,-40 26,-35 16,-12 10,2')], 100);
    this.fist = cut(atlas, [pts('-9,-4 9,-5 14,6 12,17 3,23 -9,20 -14,8')], 70);
  }

  /** A pair of them, `r` is the size of one. */
  eyes(paper: Paper, x: number, y: number, r: number, { to: [dx, dy], shut = 0, brow = 0, skin, z }: Gaze): void {
    const s = r / 20;
    paper.push(x, y, 0, s);
    for (const side of [-1, 1]) {
      const ex = side * 21.5;
      paper.put(this.white, ex, 0, { c: INK.white, z, on: z - 2, mirror: side > 0 });
      paper.put(this.pupil, ex + dx * 9, dy * 9, { c: INK.aubergine, z: z + 0.6, on: z });
      if (shut > 0) paper.put(this.lid, ex, 14 * shut - 14, { c: mix3(skin, INK.night, 0.22), z: z + 1.4, on: z, s: 0.98, a: clamp(shut * 4) });
      paper.put(this.brow, ex + side * 2, -27 - brow * 13, { c: INK.aubergine, z: z + 1.4, on: z - 2, mirror: side > 0, r: side * (0.1 - brow * 0.2) });
    }
    paper.pop();
  }

  /** From one point to another with a joint in between. If it is not long enough, it stretches. */
  limb(paper: Paper, ax: number, ay: number, bx: number, by: number, long: number, { thick, c, z, bend }: Bent): void {
    const d = Math.hypot(bx - ax, by - ay) || 1;
    const half = Math.max(long / 2, d / 2);
    const out = Math.sqrt(Math.max(0, half * half - (d * d) / 4)) * bend;
    const [jx, jy] = [(ax + bx) / 2 - ((by - ay) / d) * out, (ay + by) / 2 + ((bx - ax) / d) * out];
    for (const [px, py, qx, qy, seed] of [[ax, ay, jx, jy, 1], [jx, jy, bx, by, 2]] as const)
      paper.rect((px + qx) / 2, (py + qy) / 2, Math.hypot(qx - px, qy - py), thick, { c, z, r: Math.atan2(qy - py, qx - px), off: thick * 0.06, seed });
    paper.put(this.joint, jx, jy, { c, z, s: thick / 19, shade: 0 });
  }

  /** Standing on (x, y), toes to the right, or to the left if `flip`. */
  foot(paper: Paper, x: number, y: number, s: number, c: RGB, z: number, flip = false, r = 0): void {
    paper.put(this.shoe, x, y - 9 * s, { c, z, s, mirror: flip, r });
  }

  /** `r` 0 is a hand held up. */
  hand(paper: Paper, x: number, y: number, s: number, z: number, r = 0, flip = false): void {
    paper.put(this.open, x, y, { c: INK.white, z, s, r, mirror: flip });
  }

  grip(paper: Paper, x: number, y: number, s: number, z: number, r = 0): void {
    paper.put(this.fist, x, y, { c: INK.white, z, s, r });
  }
}
