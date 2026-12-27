import { type Outline, along, boundsOf, cut, disc, mirror, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { type Point, clamp, lerp, mix3, wobble } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import { twos } from './parts.js';

/** Whoever else they asked, as a black cat. A paper doll from the front, mostly neck from the side. */

const FUR = INK.aubergine;
const SHEEN = mix3(INK.aubergine, INK.lilac, 0.2);
const FAR = mix3(INK.aubergine, INK.night, 0.75);
const GREEN = mix3(INK.leaf, INK.straw, 0.34);

const TAILS = 13;
const TAIL = 330;
/** Shoulder to elbow and elbow to paw. */
const ARM = 172;

/** The tail as one cut, bent by hand into an S. `sway` runs from -1 to 1. */
const tailOutline = (sway: number): Outline => {
  const steps = 26;
  const left: Point[] = [];
  const right: Point[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const heading = -Math.PI / 2 + 1.75 * Math.cos(u * 6.1 + sway * 0.55 * u) * (0.72 + 0.42 * u) + sway * 0.16;
    const wide = i === steps ? 5 : lerp(15, 9.5, u) + (u > 0.8 ? 1.5 : 0);
    const nx = -Math.sin(heading) * wide;
    const ny = Math.cos(heading) * wide;
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
    x += (Math.cos(heading) * TAIL) / steps;
    y += (Math.sin(heading) * TAIL) / steps;
  }
  return [...left, ...right.reverse()];
};

interface Face {
  /** Where the eyes look, -1 to 1 each way. */
  readonly dx?: number;
  readonly dy?: number;
  /** 0 open, 1 shut. */
  readonly lids?: number;
  /** 0 narrow and knowing, 1 round and never seen this paper before. */
  readonly innocent?: number;
  readonly specs?: boolean;
  /** 1 flattens the ears. */
  readonly flat?: number;
}

interface Stance {
  readonly z?: number;
  /** Turns the whole figure about its upright axis, like a card on a pin. */
  readonly turn?: number;
}

export interface Desk extends Stance {
  /** Where the pencil tip should be, in the cat's own units. */
  readonly tipX: number;
  readonly tipY: number;
  /** 0 minds its work, 1 looks round at us. */
  readonly glance: number;
  readonly lids?: number;
}

type Pin = (shape: Shape, x: number, y: number, look: Look, r?: number, s?: number) => void;

const pinned = (paper: Paper, turn: number): Pin => {
  const c = Math.cos(turn);
  return (shape, x, y, look, r = 0, s = 1) => paper.put(shape, x * c, y, { ...look, r, s, ry: turn });
};

export class Cat {
  private readonly tails: readonly Shape[];
  private readonly face: Shape;
  private readonly ear: Shape;
  private readonly inner: Shape;
  private readonly eye: Shape;
  private readonly round: Shape;
  private readonly slit: Shape;
  private readonly wide: Shape;
  private readonly glint: Shape;
  private readonly shut: Shape;
  private readonly nose: Shape;
  private readonly smirk: Shape;
  private readonly whisker: Shape;
  private readonly trunk: Shape;
  private readonly toes: Shape;
  private readonly arm: Shape;
  private readonly collar: Shape;
  private readonly bell: Shape;
  private readonly sitting: Shape;
  private readonly thigh: Shape;
  private readonly profile: Shape;
  private readonly sideEar: Shape;
  private readonly sideInner: Shape;
  private readonly sideEye: Shape;
  private readonly upper: Shape;
  private readonly fore: Shape;
  private readonly paw: Shape;
  private readonly rims: Shape;
  private readonly moon: Shape;
  private readonly rim: Shape;
  private readonly pencil: Shape;
  private readonly lead: Shape;

  constructor(atlas: Atlas) {
    const curve = (d: string, seed: number, res = 150, step = 12): Shape => cut(atlas, along(d, step, 0.6, seed), res);
    const poly = (list: string, res = 60): Shape => cut(atlas, [pts(list)], res);
    this.tails = Array.from({ length: TAILS }, (_, i) => cut(atlas, [tailOutline((i / (TAILS - 1)) * 2 - 1)], 170));
    this.face = poly('0,-82 20,-87 42,-80 58,-62 66,-42 61,-26 44,-9 26,3 13,14 -12,15 -27,4 -45,-9 -62,-25 -66,-43 -57,-63 -41,-80 -19,-86', 190);
    this.ear = poly('-25,10 -22,-22 -6,-58 15,-92 24,-58 29,-22 28,22', 110);
    this.inner = poly('-11,2 -8,-22 3,-48 13,-70 18,-46 18,-14 17,10', 80);
    this.eye = poly('-21,11 -12,-2 2,-10 25,-14 21,1 9,11 -6,14', 70);
    this.round = cut(atlas, [disc(19, 11, 0.04, 5, 1.08)], 60);
    this.slit = poly('0,-13 4,-4 4,4 0,13 -4,4 -4,-4', 40);
    this.wide = cut(atlas, [disc(12.5, 9, 0.05, 6, 1.1)], 44);
    this.glint = poly('-4,-1 1,-4 4,2 -1,4', 20);
    this.shut = poly('-22,3 -8,6 8,3 24,-5 10,8 -7,11', 50);
    this.nose = poly('-9,-4 0,-6 9,-4 3,4 0,7 -3,4', 30);
    this.smirk = poly('-15,3 -4,8 1,3 6,8 20,3 31,-8 23,7 8,13 1,8 -5,12', 60);
    this.whisker = poly('0,-1.7 70,-.4 70,.4 0,1.7', 90);
    this.trunk = curve('M -17 -340 C -18 -318 -37 -308 -41 -284 C -43 -250 -32 -226 -34 -190 C -36 -156 -50 -136 -49 -98 C -48 -66 -37 -42 -33 -22 C -52 -22 -60 -8 -56 2 L -6 2 C -7 -30 -5 -62 0 -86 C 6 -62 8 -30 7 2 L 57 2 C 61 -8 53 -22 34 -22 C 38 -42 49 -66 50 -98 C 51 -136 37 -156 35 -190 C 33 -226 44 -250 42 -284 C 38 -308 19 -318 18 -340 Z', 1, 300, 13);
    this.toes = poly('-2,-9 2,-9 1,3 -1,3', 24);
    this.arm = poly('-11,-10 -2,-17 9,-14 13,-2 13,44 10,96 17,108 17,124 9,136 5,127 1,139 -5,128 -11,135 -17,123 -16,108 -9,95 -13,40 -14,2', 150);
    this.collar = poly('-24,-7 0,-2 24,-8 26,4 0,10 -26,5', 60);
    this.bell = cut(atlas, [disc(9, 9, 0.05, 3)], 30);
    this.sitting = curve('M 22 -274 C 24 -246 52 -232 60 -192 C 66 -150 48 -112 40 -70 C 34 -34 30 -12 20 4 L -66 6 C -100 -4 -108 -46 -94 -88 C -78 -134 -36 -158 -24 -206 C -16 -234 -20 -254 -20 -276 Z', 4, 280, 13);
    this.thigh = curve('M -30 -100 C 18 -118 78 -98 98 -70 C 107 -56 101 -42 89 -32 C 82 -6 80 28 78 48 C 94 46 110 56 110 70 L 54 71 C 55 40 49 10 40 -12 C 10 4 -30 10 -60 4 C -88 -10 -78 -84 -30 -100 Z', 5, 210, 12);
    this.profile = curve('M -12 42 C -34 20 -46 -36 -17 -58 C 0 -69 21 -67 35 -55 C 45 -45 57 -37 71 -29 C 78 -24 79 -18 73 -14 L 68 -10 C 70 -3 64 4 54 5 C 42 7 27 17 18 32 L 13 44 Z', 6, 190, 8);
    this.sideEar = poly('-18,12 -23,-12 -16,-52 -5,-96 11,-60 21,-26 21,2 12,14 -4,19', 120);
    this.sideInner = poly('-8,2 -10,-20 -5,-46 -2,-66 8,-42 12,-18 11,0', 80);
    this.sideEye = poly('-17,2 -9,-8 6,-11 15,-6 11,6 0,10', 50);
    this.upper = poly('-15,-10 -6,-20 7,-20 16,-10 17,40 13,130 12,176 5,184 -5,184 -11,176 -15,80', 170);
    this.fore = poly('-10,-4 -4,-11 5,-11 11,-3 11,70 9,164 -8,164 -11,60', 160);
    this.paw = poly('-13,-9 -4,-14 8,-13 15,-4 16,9 9,20 5,13 0,22 -5,14 -11,19 -17,7', 60);
    const moon = pts('-24,-7 24,-9 23,5 14,17 0,21 -14,18 -23,7');
    const glass = pts('-19,-3 19,-4 17,4 10,12 0,15 -10,13 -17,5');
    this.moon = cut(atlas, [glass], 50);
    this.rim = cut(atlas, [moon, glass], 100);
    const pair = [moon, glass].map((o) => o.map(([x, y]): Point => [x + 31, y]));
    const both = [...pair, ...pair.map(mirror)];
    const bridge = new Path2D();
    for (const o of [...both, pts('-9,-8 9,-8 9,-3 -9,-3')]) {
      o.forEach(([x, y], i) => (i ? bridge.lineTo(x, y) : bridge.moveTo(x, y)));
      bridge.closePath();
    }
    this.rims = atlas.cut(bridge, boundsOf(both), 150);
    this.pencil = poly('-7,-122 7,-122 7,-20 0,-15 -7,-20', 110);
    this.lead = poly('-7,-20 0,-15 7,-20 1,0 -1,0', 30);
  }

  tail(paper: Paper, x: number, y: number, time: number, look: Look, seed = 0): void {
    const sway = Math.sin(twos(time) * 1.5 + seed);
    const shape = this.tails[Math.round(((sway + 1) / 2) * (TAILS - 1))];
    if (shape) paper.put(shape, x, y, { c: FUR, ...look });
  }

  /** Chin at (0, 0). */
  front(paper: Paper, x: number, y: number, time: number, { dx = 0, dy = 0, lids = 0, innocent = 0, specs = false, flat = 0 }: Face = {}, { z = 10, turn = 0 }: Stance = {}, r = 0, size = 1): void {
    const t = twos(time);
    const put = pinned(paper, turn);
    const top: Look = { c: FUR, z: z + 3, on: z };
    paper.push(x * Math.cos(turn), y, r, size);
    for (const side of [-1, 1] as const) {
      const twitch = Math.max(0, Math.sin(t * 0.9 + side * 2) - 0.93) * 3;
      const lean = side * (flat * 0.7 + twitch);
      const mirrored = side < 0;
      put(this.ear, side * 36, -64, { c: FUR, z: z + 1, mirror: mirrored }, lean);
      put(this.inner, side * 36, -64, { c: INK.raspberry, z: z + 1.6, on: z + 1, mirror: mirrored }, lean);
    }
    put(this.face, 0, 0, top);
    const slow = lids > 0.6;
    for (const side of [-1, 1] as const) {
      const ex = side * 30;
      const mirrored = side < 0;
      const eyeZ = { z: z + 4, on: z + 3 };
      if (slow) put(this.shut, ex, -42, { c: GREEN, ...eyeZ, mirror: mirrored });
      else if (innocent > 0.5) {
        put(this.round, ex, -42, { c: GREEN, ...eyeZ });
        put(this.wide, ex + dx * 5, -43 + dy * 5, { c: INK.night, z: z + 4.5, on: z + 4 });
        put(this.glint, ex + dx * 5 - 4, -49 + dy * 5, { c: INK.white, z: z + 4.8, on: z + 4.5 });
      } else {
        put(this.eye, ex, -41, { c: GREEN, ...eyeZ, mirror: mirrored });
        put(this.slit, ex + side * 2 + dx * 9, -41 + dy * 3, { c: INK.night, z: z + 4.4, on: z + 4 }, side * -0.12, 0.92);
      }
      for (const [i, a] of [-0.24, 0.03, 0.3].entries()) {
        const sway = wobble(t * 0.8, i + side) * 0.04;
        put(this.whisker, side * 16, -9 + i * 4, { c: INK.tissue, z: z + 5, on: z + 3, mirror: mirrored }, side * (a + sway), 1.05 - Math.abs(i - 1) * 0.12);
      }
    }
    put(this.nose, 0, -15, { c: INK.raspberry, z: z + 4.5, on: z + 3 });
    put(this.smirk, 0, -8, { c: INK.lilac, z: z + 4, on: z + 3 }, 0, innocent > 0.5 ? 0.55 : 1);
    if (specs) this.specs(paper, 0, -24, z + 6, true, 0, 1, turn);
    paper.pop();
  }

  /** Reading glasses, for whoever has the red pencil. */
  specs(paper: Paper, x: number, y: number, z: number, front: boolean, r = 0, s = 1, turn = 0): void {
    const put = pinned(paper, turn);
    const glass: Look = { c: INK.white, z, on: z - 2, a: 0.35, shade: 0 };
    const gold: Look = { c: INK.marigold, z: z + 0.7, on: z - 3 };
    if (front) for (const side of [-1, 1] as const) put(this.moon, x + side * 31 * s, y, glass, r, s);
    else put(this.moon, x, y, glass, r, s);
    put(front ? this.rims : this.rim, x, y, gold, r, s);
  }

  /** Paws at (0, 0), 330 to the chin, 480 to the tips of the ears. */
  doll(paper: Paper, x: number, y: number, size: number, time: number, face: Face, { z = 6, turn = 0 }: Stance = {}): void {
    const put = pinned(paper, turn);
    paper.push(x, y, 0, size);
    this.tail(paper, 38 * Math.cos(turn), -66, time, { z: z - 2, ry: turn, s: 1.08, r: 0.78 });
    for (const side of [-1, 1] as const) {
      put(this.arm, side * 38, -284, { c: SHEEN, z: z + 1, mirror: side < 0 }, side * (-0.5 + wobble(twos(time) * 0.7, side) * 0.03));
    }
    put(this.trunk, 0, 0, { c: FUR, z: z + 2 });
    for (const tx of [-40, -26, 27, 41]) put(this.toes, tx, 0, { c: SHEEN, z: z + 2.4, on: z + 2, shade: 0 });
    this.neckwear(put, 0, -326, z + 3);
    this.front(paper, 0, -338, time, face, { z: z + 5, turn }, wobble(twos(time) * 0.6, 7) * 0.03);
    paper.pop();
  }

  private neckwear(put: Pin, x: number, y: number, z: number, r = 0): void {
    put(this.collar, x, y, { c: INK.raspberry, z, on: z - 1 }, r);
    put(this.bell, x + 1, y + 14, { c: INK.marigold, z: z + 1, on: z - 1 });
  }

  /** Sits facing right, the seat at (0, 0), with a red pencil in its paw. */
  atDesk(paper: Paper, x: number, y: number, size: number, time: number, { tipX, tipY, glance, lids = 0, z = 6, turn = 0 }: Desk): void {
    const t = twos(time);
    const put = pinned(paper, turn);
    paper.push(x, y, 0, size);
    this.tail(paper, -72 * Math.cos(turn), -20, time, { z: z - 2, ry: turn, r: Math.PI, mirror: true }, 1);
    put(this.sitting, 0, 0, { c: FUR, z });
    put(this.thigh, 0, 0, { c: SHEEN, z: z + 2, on: z });
    this.neckwear(put, 6, -238, z + 1, 0.06);
    if (glance > 0.5) this.front(paper, 8, -274, time, { specs: true, lids, dy: -0.4 }, { z: z + 4, turn }, 0.1);
    else this.side(paper, 2, -272, t, lids, z + 4, turn, 0.3 + wobble(t * 0.8, 2) * 0.03);
    paper.pop();
    this.writing(paper, x, y, size, turn, tipX, tipY, z + 8);
  }

  private side(paper: Paper, x: number, y: number, t: number, lids: number, z: number, turn: number, nod: number): void {
    const put = pinned(paper, turn);
    paper.push(x * Math.cos(turn), y, nod);
    const flick = Math.max(0, Math.sin(t * 1.1) - 0.9) * 2.4;
    put(this.sideEar, 20, -54, { c: FAR, z: z - 1 }, 0.16);
    put(this.profile, 0, 0, { c: FUR, z, on: z - 4 });
    put(this.sideEar, -12, -50, { c: FUR, z: z + 2, on: z }, -0.22 - flick);
    put(this.sideInner, -11, -51, { c: INK.raspberry, z: z + 2.5, on: z + 2 }, -0.22 - flick);
    if (lids > 0.6) put(this.shut, 34, -36, { c: GREEN, z: z + 1, on: z }, 0.3, 0.7);
    else {
      put(this.sideEye, 34, -38, { c: GREEN, z: z + 1, on: z }, 0.3);
      put(this.slit, 39, -36, { c: INK.night, z: z + 1.4, on: z + 1 }, 0.1, 0.66);
    }
    put(this.nose, 72, -23, { c: INK.raspberry, z: z + 1, on: z }, 0.9, 0.62);
    for (const [i, a] of [-0.1, 0.24, 0.6].entries()) put(this.whisker, 56, -9 + i * 3, { c: INK.tissue, z: z + 2, on: z }, a + wobble(t * 0.8, i) * 0.05, 0.95);
    put(this.whisker, 34, -26, { c: INK.marigold, z: z + 2, on: z }, Math.PI + 0.42, 0.62);
    this.specs(paper, 50, -18, z + 3, false, 0.16, 0.86, turn);
    paper.pop();
  }

  /** Two bones and a paw that always reach the pencil. */
  private writing(paper: Paper, x: number, y: number, size: number, turn: number, tipX: number, tipY: number, z: number): void {
    const put = pinned(paper, turn);
    const [sx, sy] = [30, -196];
    const lean = -0.62;
    const hx = tipX + Math.sin(lean) * 66 - sx;
    const hy = tipY - Math.cos(lean) * 66 - sy;
    const reach = clamp(Math.hypot(hx, hy), 40, ARM * 2 - 6);
    const aim = Math.atan2(hy, hx);
    const bend = Math.acos(clamp(reach / (ARM * 2), 0, 1));
    const ex = sx + Math.cos(aim + bend) * ARM;
    const ey = sy + Math.sin(aim + bend) * ARM;
    const px = sx + Math.cos(aim) * reach;
    const py = sy + Math.sin(aim) * reach;
    paper.push(x, y, 0, size);
    put(this.pencil, px - Math.sin(lean) * 66, py + Math.cos(lean) * 66, { c: INK.poppy, z: z + 3 }, lean);
    put(this.lead, px - Math.sin(lean) * 66, py + Math.cos(lean) * 66, { c: INK.beetroot, z: z + 3 }, lean);
    put(this.upper, sx, sy, { c: SHEEN, z, on: 6 }, Math.atan2(-(ex - sx), ey - sy));
    put(this.fore, ex, ey, { c: SHEEN, z: z + 2, on: z }, Math.atan2(-(px - ex), py - ey));
    put(this.paw, px, py, { c: SHEEN, z: z + 4, on: z + 2 }, Math.atan2(-(px - ex), py - ey) * 0.6);
    paper.pop();
  }
}
