import { type Point, TAU, clamp } from '../../math.js';
import type { Rect } from '../../types.js';

/** Finds room for the names on a map, so that none lies on another, on a pin or outside the picture. */

export interface Name {
  /** The pin. */
  readonly x: number;
  readonly y: number;
  /** The strip of paper with the name on it. */
  readonly w: number;
  readonly h: number;
}

interface Try extends Point2 {
  /** What it costs before anybody else has a place. */
  readonly cost: number;
}
interface Point2 {
  readonly x: number;
  readonly y: number;
}

const TURNS = 24;
const FAR = [12, 22, 38, 60, 90, 130, 180, 250, 330] as const;
const PIN = 15;
const APART = 6;

const overlap = (ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): number =>
  Math.max(0, (aw + bw) / 2 - Math.abs(ax - bx)) * Math.max(0, (ah + bh) / 2 - Math.abs(ay - by));

/** The point of a strip that is nearest to its pin. */
export const nearest = ({ x, y, w, h }: Name, to: Point2): Point => [clamp(x, to.x - w / 2, to.x + w / 2), clamp(y, to.y - h / 2, to.y + h / 2)];

/** Whether a line from `a` to `b` runs across a box. */
const crosses = (a: Point2, b: Point, x: number, y: number, w: number, h: number): boolean => {
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    if (Math.abs(a.x + (b[0] - a.x) * t - x) < w / 2 && Math.abs(a.y + (b[1] - a.y) * t - y) < h / 2) return true;
  }
  return false;
};

/** The middle of every strip. `keep` is where nothing should lie, `track` is better left uncovered. */
export const settleNames = (names: readonly Name[], room: Rect, keep: readonly Rect[], track: readonly Point[]): readonly Point2[] => {
  const tries = names.map((name): readonly Try[] =>
    FAR.flatMap((far) => Array.from({ length: TURNS }, (_, i): Try => {
      const a = (i / TURNS) * TAU;
      const { w, h } = name;
      const x = name.x + Math.cos(a) * (w / 2 + far);
      const y = name.y + Math.sin(a) * (h / 2 + far);
      const out = Math.max(0, room.x - (x - w / 2)) + Math.max(0, x + w / 2 - room.x - room.w) + Math.max(0, room.y - (y - h / 2)) + Math.max(0, y + h / 2 - room.y - room.h);
      let cost = out * 60 + (out > 0 ? 3000 : 0) + far * 1.3 + (Math.sin(a) > 0.1 ? 4 : 0);
      for (const pin of names) if (overlap(x, y, w, h, pin.x, pin.y, PIN * 2, PIN * 2) > 0) cost += 900;
      for (const k of keep) {
        const by = overlap(x, y, w, h, k.x + k.w / 2, k.y + k.h / 2, k.w, k.h);
        if (by > 0) cost += 220 + by * 0.1;
      }
      for (const [tx, ty] of track) if (Math.abs(tx - x) < w / 2 + 3 && Math.abs(ty - y) < h / 2 + 3) cost += 9;
      return { x, y, cost };
    })).sort((a, b) => a.cost - b.cost));
  /** One after the other takes the best place that is left, until nobody wants to move. */
  const settle = (first: number): { readonly at: readonly Point2[]; readonly cost: number } => {
    const at: Point2[] = [];
    let total = 0;
    for (let round = 0; round < 10; round++) {
      let moved = false;
      total = 0;
      for (let turn = 0; turn < names.length; turn++) {
        const i = (first + turn) % names.length;
        const name = names[i];
        if (!name) continue;
        let best = at[i];
        let least = Number.POSITIVE_INFINITY;
        for (const one of tries[i] ?? []) {
          if (one.cost >= least) break;
          let { cost } = one;
          const line = nearest(name, one);
          names.forEach((other, k) => {
            const there = at[k];
            if (k === i || !there) return;
            const by = overlap(one.x, one.y, name.w + APART, name.h + APART, there.x, there.y, other.w, other.h);
            if (by > 0) cost += 4000 + by;
            if (crosses(name, line, there.x, there.y, other.w, other.h)) cost += 500;
            if (crosses(other, nearest(other, there), one.x, one.y, name.w, name.h)) cost += 500;
          });
          if (cost < least) [least, best] = [cost, one];
        }
        total += least;
        if (best && best !== at[i]) {
          at[i] = best;
          moved = true;
        }
      }
      if (!moved) break;
    }
    return { at, cost: total };
  };
  // Much depends on who begins.
  return names.map((_, i) => settle(i)).reduce((a, b) => (b.cost < a.cost ? b : a)).at;
};
