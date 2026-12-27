import { type Outline, along, cut, move, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { type Point, TAU, mix3 } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';

/** Folk lace: an edge of scallops with a pip cut out of each. */
const lace = (w: number, h: number, teeth: number, deep: number): Outline[] => {
  const step = w / teeth;
  const edge: Point[] = [[-w / 2, -h / 2], [w / 2, -h / 2]];
  const holes: Outline[] = [];
  for (let i = teeth; i > 0; i--) {
    const x = -w / 2 + i * step;
    for (const [f, d] of [[0, 0], [0.14, 0.62], [0.36, 1], [0.64, 1], [0.86, 0.62]] as const) edge.push([x - step * f, h / 2 - deep * (1 - d)]);
    holes.push(move(pts('0,-10 8,0 0,11 -8,0'), x - step / 2, h / 2 - deep * 0.75, deep / 34));
  }
  edge.push([-w / 2, h / 2 - deep]);
  return [edge, ...holes];
};

/** Seen from above, the way children and folk painters draw beds. The cabinet goes between the two halves, its middle at (0, 0). */
export class Bed {
  private readonly board: Shape;
  private readonly pillow: Shape;
  private readonly blanket: Shape;
  private readonly turned: Shape;
  private readonly petal: Shape;

  /** `head` is how far the cabinet reaches up, `waist` is where the covers begin. */
  constructor(atlas: Atlas, private readonly head: number, private readonly waist: number) {
    this.board = cut(atlas, along('M -262 120 L -262 -56 C -262 -112 -208 -118 -184 -84 C -160 -176 -52 -206 0 -150 C 52 -206 160 -176 184 -84 C 208 -118 262 -112 262 -56 L 262 120 Z M -216 -20 C -190 -50 -168 -40 -166 -8 C -186 -2 -206 -4 -216 -20 Z M 216 -20 C 190 -50 168 -40 166 -8 C 186 -2 206 -4 216 -20 Z', 26, 1.2, 4), 300);
    this.pillow = cut(atlas, along('M -226 -72 C -120 -98 120 -98 226 -76 C 206 -30 208 40 230 92 C 120 74 -120 76 -232 96 C -206 40 -208 -26 -226 -72 Z', 34, 2, 6), 220);
    this.blanket = cut(atlas, along('M -262 -110 C -120 -122 120 -120 264 -112 C 274 -50 270 0 280 54 C 150 42 70 64 0 52 C -80 44 -170 66 -282 50 C -272 0 -276 -50 -262 -110 Z', 36, 2, 7), 300);
    this.turned = cut(atlas, lace(560, 78, 8, 40), 320);
    this.petal = cut(atlas, [pts('0,-6 13,-22 16,-44 0,-66 -16,-44 -13,-22')], 80);
  }

  /** Where the bed ends. */
  get foot(): number {
    return Math.max(this.head + 41, this.waist + 236);
  }

  under(paper: Paper, z = 2): void {
    const top = 47 - this.head;
    const long = this.foot - top - 68;
    paper.put(this.board, 0, top, { c: INK.night, z });
    for (const x of [-262, 262]) paper.rect(x, top + 68 + long / 2, 26, long, { c: INK.night, z, off: 3, seed: x });
    paper.rect(0, top + 72 + (long - 16) / 2, 506, long - 16, { c: mix3(INK.lilac, INK.night, 0.5), z: z + 1, off: 5, seed: 3 });
    paper.put(this.pillow, 0, top + 64, { c: INK.white, z: z + 5, on: z + 1 });
  }

  over(paper: Paper, breath: number, z = 24): void {
    paper.push(0, this.waist + 153, 0, 1 + breath * 0.012);
    paper.put(this.blanket, 0, 0, { c: INK.lilac, z, on: 8 });
    // One large folk flower, cut and pasted.
    for (let i = 0; i < 8; i++) paper.put(this.petal, 0, -6, { c: INK[i % 2 ? 'night' : 'snow'], r: (i / 8) * TAU + 0.1, s: i % 2 ? 0.7 : 0.88, z: z + 1, on: z });
    for (const side of [-1, 1])
      for (const [px, py, r, ink] of [[118, -14, 1.1, 'pink'], [206, -8, 0.7, 'snow']] as const)
        paper.put(this.petal, px * side, py + 14, { c: INK[ink], r: r * side, s: 0.9, z: z + 1, on: z });
    paper.put(this.turned, 0, -98, { c: INK.snow, z: z + 5, on: z });
    paper.pop();
  }
}
