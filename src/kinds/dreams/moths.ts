import { type Outline, cut, pts } from '../../cut.js';
import { HEX, INK, type InkName } from '../../ink.js';
import { TAU, clamp, follow, hash, lerp, rng } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Pointer, Stage } from '../../types.js';
import { fillPoints, tiled } from '../../wrap.js';
import { twos } from './common.js';

/** Moths: how one is cut, how a cloud of them flies, and how they are printed on wrapping paper. */

/** Right-hand wings, hinge at (0, 0), head up, 100 units or so from body to tip. */
const FORE: readonly Outline[] = [
  pts('2,-16 24,-52 60,-78 104,-84 108,-62 98,-34 80,-8 44,6 3,8'),
  pts('2,-18 20,-44 52,-84 96,-104 118,-102 106,-66 96,-34 76,-12 40,2 3,8'),
  pts('2,-16 32,-60 70,-80 98,-74 90,-60 106,-50 92,-38 100,-20 82,-14 82,4 48,6 3,8'),
  pts('2,-12 40,-38 88,-48 122,-34 116,-10 92,14 62,20 26,14 3,8'),
  pts('2,-16 26,-66 58,-90 90,-86 82,-64 102,-54 86,-36 94,-12 68,-6 64,12 3,8'),
];
const HIND: readonly Outline[] = [
  pts('3,0 48,2 80,18 82,42 62,66 36,70 14,40 3,14'),
  pts('3,0 44,4 72,20 68,42 52,58 56,84 64,104 52,112 38,92 30,62 14,38 3,14'),
  pts('3,0 52,4 78,16 70,28 80,42 62,48 62,64 46,62 38,78 18,50 3,14'),
  pts('3,0 58,8 88,44 54,48 46,80 18,46 3,14'),
];
const MARK: readonly Outline[] = [
  pts('24,-22 58,-60 84,-62 78,-38 54,-14 28,-6'),
  pts('70,-56 82,-46 80,-32 66,-26 54,-36 56,-50'),
  pts('20,-16 88,-66 92,-54 50,-20 78,-26 74,-14 24,-4'),
];
const SPOT: Outline = pts('42,18 56,22 60,36 48,46 34,40 32,26');
const TORSO: Outline = pts('0,-32 7,-27 9,-18 6,-14 13,-4 8,2 12,12 7,18 9,30 5,34 5,46 0,60 -5,46 -5,34 -9,30 -7,18 -12,12 -8,2 -13,-4 -6,-14 -9,-18 -7,-27');
const FEELERS: Outline = pts('0,-26 8,-44 22,-58 18,-46 32,-60 27,-47 40,-56 30,-42 14,-36 4,-24 -4,-24 -14,-36 -30,-42 -40,-56 -27,-47 -32,-60 -18,-46 -22,-58 -8,-44');

/** Upper wings, lower wings, mark, spot, body. */
const DRESS: readonly (readonly [InkName, InkName, InkName, InkName, InkName])[] = [
  ['snow', 'pink', 'aubergine', 'night', 'night'],
  ['night', 'snow', 'pink', 'aubergine', 'aubergine'],
  ['pink', 'aubergine', 'snow', 'straw', 'night'],
  ['aubergine', 'pink', 'straw', 'night', 'snow'],
  ['snow', 'night', 'pink', 'straw', 'aubergine'],
  ['straw', 'night', 'aubergine', 'snow', 'night'],
  ['pink', 'snow', 'night', 'aubergine', 'aubergine'],
];

interface Moth {
  readonly fore: Outline;
  readonly hind: Outline;
  readonly mark: Outline;
  readonly dress: (typeof DRESS)[number];
}

/** 420 combinations, and 37 shares no factor with that, so no two neighbours are the same kind of moth. */
const moth = (i: number): Moth => {
  const n = (i * 37 + 11) % 420;
  return {
    fore: FORE[n % 5] ?? [],
    hind: HIND[Math.floor(n / 5) % 4] ?? [],
    mark: MARK[Math.floor(n / 20) % 3] ?? [],
    dress: DRESS[Math.floor(n / 60)] ?? ['snow', 'pink', 'aubergine', 'night', 'night'],
  };
};

export class Moths {
  private readonly shapes = new Map<Outline, Shape>();
  private readonly kinds: readonly Moth[];

  constructor(atlas: Atlas, many: number) {
    for (const outline of [...FORE, ...HIND]) this.shapes.set(outline, cut(atlas, [outline], 110));
    for (const outline of [...MARK, SPOT, TORSO, FEELERS]) this.shapes.set(outline, cut(atlas, [outline], 80));
    this.kinds = Array.from({ length: many }, (_, i) => moth(i));
  }

  /** `flap` lifts both wings off the table, in radians. `size` is the span. */
  draw(paper: Paper, i: number, x: number, y: number, size: number, turn: number, flap: number, z: number, on = 0): void {
    const m = this.kinds[i % this.kinds.length];
    if (!m || size < 1) return;
    paper.push(x, y, turn, size / 216);
    const lay = (outline: Outline, ink: InkName, up: number, shade: number, lift: number): void => {
      const shape = this.shapes.get(outline);
      if (!shape) return;
      const look: Look = { c: INK[ink], c2: INK[ink], z: z + up, on: on + (shade < 1 ? z : 0), shade };
      paper.put(shape, 0, 0, { ...look, ry: -lift });
      paper.put(shape, 0, 0, { ...look, ry: lift, mirror: true });
    };
    const [fore, hind, mark, spot, body] = m.dress;
    lay(m.hind, hind, 0, 1, flap * 0.8);
    lay(SPOT, spot, 0.3, 0, flap * 0.8);
    lay(m.fore, fore, 0.8, 1, flap);
    lay(m.mark, mark, 1, 0, flap);
    for (const part of [FEELERS, TORSO]) {
      const shape = this.shapes.get(part);
      if (shape) paper.put(shape, 0, 0, { c: INK[body], z: z + 1.4, on: z, shade: part === TORSO ? 1 : 0 });
    }
    paper.pop();
  }
}

type Depth = 'behind' | 'before' | 'above';
const DEPTHS: readonly Depth[] = ['behind', 'before', 'above'];

/** Where one moth would like to be. Filled in anew for each of them. */
export interface Goal {
  x: number;
  y: number;
  r: number;
  size: number;
  /** Behind everything, in front of it, or on top of whatever it holds. */
  depth: Depth;
  /** 0 flutters, 1 sits and only breathes. */
  calm: number;
  /** How quickly it gets there, left alone at 0. */
  rate: number;
}

/** A cloud of them. Whatever picture is up tells each one where to go, and it takes the time it needs. */
export class Flock {
  readonly x: Float32Array;
  readonly y: Float32Array;
  private readonly r: Float32Array;
  private readonly size: Float32Array;
  private readonly calm: Float32Array;
  private readonly pushX: Float32Array;
  private readonly pushY: Float32Array;
  private readonly depth: Uint8Array;
  private readonly moths: Moths;
  private settled = false;

  constructor(private readonly stage: Stage, readonly many: number) {
    const numbers = (): Float32Array => new Float32Array(many);
    [this.x, this.y, this.r, this.size, this.calm, this.pushX, this.pushY] = [numbers(), numbers(), numbers(), numbers(), numbers(), numbers(), numbers()];
    this.depth = new Uint8Array(many);
    this.moths = new Moths(stage.atlas, many);
  }

  /** `shy` is how far from the pointer they keep, 0 if they do not mind it. */
  fly(dt: number, pointer: Pointer, shy: number, goal: (i: number, to: Goal) => void): void {
    const still = this.stage.still || !this.settled;
    for (let i = 0; i < this.many; i++) {
      to.depth = 'before';
      to.calm = 0;
      to.rate = 0;
      goal(i, to);
      this.depth[i] = DEPTHS.indexOf(to.depth);
      let ox = this.pushX[i] ?? 0;
      let oy = this.pushY[i] ?? 0;
      if (shy > 0 && pointer.here) {
        const dx = (this.x[i] ?? 0) - pointer.x;
        const dy = (this.y[i] ?? 0) - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < shy) {
          const push = ((1 - d / shy) * 1500 * dt) / (d + 1);
          ox += dx * push;
          oy += dy * push;
        }
      }
      const fade = Math.exp(-dt * 1.7);
      this.pushX[i] = ox * fade;
      this.pushY[i] = oy * fade;
      const rate = still ? 1e4 : to.rate || 2.2 + hash(i, 4) * 2.6;
      this.x[i] = follow(this.x[i] ?? 0, to.x + ox, rate, dt || 1);
      this.y[i] = follow(this.y[i] ?? 0, to.y + oy, rate, dt || 1);
      this.r[i] = follow(this.r[i] ?? 0, to.r + clamp(ox / 90, -1, 1), rate, dt || 1);
      this.size[i] = follow(this.size[i] ?? 0, to.size, rate, dt || 1);
      this.calm[i] = follow(this.calm[i] ?? 0, to.calm, 4, dt || 1);
    }
    this.settled = true;
  }

  /** Puts one of them somewhere else at once, no larger than `size`. It flies on from there. */
  drop(i: number, x: number, y: number, size: number): void {
    this.x[i] = x;
    this.y[i] = y;
    this.size[i] = size;
  }

  /** `carry` draws what a moth has in its arms, before the moth itself. */
  draw(t: number, depth: Depth, carry?: (i: number, x: number, y: number, size: number) => void): void {
    const { stage } = this;
    for (let i = 0; i < this.many; i++) {
      const [x, y] = [this.x[i] ?? 0, this.y[i] ?? 0];
      if (DEPTHS[this.depth[i] ?? 1] !== depth || y < -stage.hh - 60 || y > stage.hh + 60) continue;
      carry?.(i, x, y, this.size[i] ?? 0);
      const calm = this.calm[i] ?? 0;
      const tick = stage.still ? hash(i, 20) * 9 : twos(t + hash(i, 21) * 3) * lerp(13 + hash(i, 20) * 5, 1.4, calm);
      const flap = 0.45 + Math.sin(tick) * lerp(0.62, 0.3, calm);
      this.moths.draw(stage.paper, i, x, y, this.size[i] ?? 0, this.r[i] ?? 0, flap, HIGH[depth]);
    }
  }

  /** One moth on its own, printed or alive, that does not belong to the cloud. */
  single(i: number, x: number, y: number, size: number, turn: number, flap: number, z: number, on = 0): void {
    this.moths.draw(this.stage.paper, i, x, y, size, turn, flap, z, on);
  }
}

const HIGH: Readonly<Record<Depth, number>> = { behind: 5, before: 16, above: 62 };
const to: Goal = { x: 0, y: 0, r: 0, size: 0, depth: 'before', calm: 0, rate: 0 };

/** Wrapping paper: moths pushed apart until they fill the tile evenly, neighbours over the edge included. */
export const paintMoths = (many: number) => (c: CanvasRenderingContext2D, size: number): void => {
  const random = rng(many);
  const near = (d: number): number => d - Math.round(d);
  const apart = 1.65 / Math.sqrt(many);
  const at = Array.from({ length: many }, () => ({ x: random(), y: random() }));
  for (let step = 0; step < 220; step++)
    for (const a of at) {
      let [fx, fy] = [0, 0];
      for (const b of at) {
        const [dx, dy] = [near(a.x - b.x), near(a.y - b.y)];
        const d = Math.hypot(dx, dy);
        if (a === b || d > apart) continue;
        const push = (0.12 * apart * (1 - d / apart) ** 2) / (d + 1e-4);
        fx += dx * push;
        fy += dy * push;
      }
      a.x = (a.x + fx + 1) % 1;
      a.y = (a.y + fy + 1) % 1;
    }
  const full = (size / 1024) * clamp(4.7 / Math.sqrt(many), 0.42, 1.5);
  at.forEach(({ x, y }, i) => {
    const { fore, hind, mark, dress } = moth(i);
    const [upper, lower, printed, spot, body] = dress;
    const k = full * lerp(0.88, 1.12, hash(i, 4));
    tiled(c, size, x * size, y * size, 130 * k, () => {
      c.rotate(hash(i, 5) * TAU);
      c.scale(k, k);
      const both = (outline: Outline, ink: string): void => {
        c.fillStyle = ink;
        for (const side of [1, -1]) {
          c.save();
          c.scale(side, 1);
          fillPoints(c, outline);
          c.restore();
        }
      };
      both(hind, HEX[lower]);
      both(SPOT, HEX[spot]);
      both(fore, HEX[upper]);
      both(mark, HEX[printed]);
      c.fillStyle = HEX[body];
      fillPoints(c, FEELERS);
      fillPoints(c, TORSO);
    });
  });
};
