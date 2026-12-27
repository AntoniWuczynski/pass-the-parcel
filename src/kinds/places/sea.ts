import { cut } from '../../cut.js';
import { INK } from '../../ink.js';
import { type Point, type RGB, mix3, rng } from '../../math.js';
import type { Look } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Stage } from '../../types.js';

const WIDE = 1900;
const DEEP = 760;

/** One sheet of sea: hollows between sharp crests, no two alike. Crests at y = 0. */
const sheet = (atlas: Atlas, seed: number): Shape => {
  const random = rng(seed);
  const edge: Point[] = [];
  let x = -WIDE / 2;
  while (x < WIDE / 2) {
    const w = 95 + random() * 130;
    const d = w * 0.13;
    edge.push([x, random() * 5], [x + w * 0.1, d * 0.62], [x + w * 0.32, d], [x + w * 0.6, d * 0.94], [x + w * 0.84, d * 0.5]);
    x += w;
  }
  return cut(atlas, [[...edge, [WIDE / 2 + 120, 0], [WIDE / 2 + 120, DEEP], [-WIDE / 2, DEEP]]], 640);
};

/** From the pale far water, 0, to the deep near one, 1. */
export const water = (deep: number): RGB => mix3(INK.cornflower, INK.night, 0.05 + deep * 0.6);

/** Blue paper in sheets, one behind the other, each cut into waves along its top. */
export class Sea {
  private readonly sheets: readonly Shape[];

  constructor(private readonly stage: Stage) {
    this.sheets = [1, 2].map((seed) => sheet(stage.atlas, seed));
  }

  /** The `i`th sheet from the back with its crests at `y`. */
  draw(i: number, y: number, t: number, look: Look): void {
    const { paper, hw, hh } = this.stage;
    const shape = this.sheets[i % 2];
    if (!shape || y > hh + 60) return;
    const s = Math.max(1, (hw * 2 + 200) / WIDE);
    paper.put(shape, Math.sin(t * 0.16 + i * 1.7) * 26 + (i % 4 > 1 ? 60 : 0), y, { z: 5, s, mirror: i % 4 > 1, ...look });
  }
}
