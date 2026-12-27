import type { PersonLook } from './content.js';
import { type Outline, along, cut, disc, fringe, pts, together } from './cut.js';
import { INK } from './ink.js';
import { HAIR_RGB, SKIN_RGB, type STYLES } from './looks.js';
import { type RGB, clamp, lerp, wobble } from './math.js';
import type { Look, Paper } from './paper.js';
import type { Atlas, Shape } from './sdf.js';

/** The two regulars. Puppets with pinned joints, drawn feet at (0, 0), facing right. They move on twos, like stop motion. */

const twos = (t: number): number => Math.floor(t * 12) / 12;

/** How far the donkey's eyelids come down. */
const LID_DROP = 9;

interface Standing {
  /** Looks left instead of right. */
  readonly flip?: boolean;
  readonly r?: number;
  readonly z?: number;
  readonly on?: number;
  readonly a?: number;
}

export interface DonkeyPose extends Standing {
  /** Legs: 0 stands, 1 walks, 2 trots. */
  readonly pace?: number;
  /** -1 flat back, 0 relaxed, 1 pricked up. */
  readonly ears?: number;
  /** Raises or lowers the head, in turns of a radian. */
  readonly nod?: number;
  /** Looks straight at you. */
  readonly front?: boolean;
  /** 0 standing, 1 sitting like a dog. */
  readonly sit?: number;
  /** 0 open, 1 shut. */
  readonly lids?: number;
}

type Pin = (shape: Shape, x: number, y: number, look: Look, r?: number, s?: number) => void;

/** Turning a puppet round means mirroring every place, every angle and every piece. */
const pinned = (paper: Paper, flip: boolean): Pin => {
  const m = flip ? -1 : 1;
  return (shape, x, y, look, r = 0, s = 1) => paper.put(shape, x * m, y, { ...look, r: r * m, mirror: flip, s });
};

/** Claude. Blue, willing, and inclined to stop. 240 units to the tips of the ears. */
export class Donkey {
  private readonly body: Shape;
  private readonly belly: Shape;
  private readonly head: Shape;
  private readonly muzzle: Shape;
  private readonly ear: Shape;
  private readonly inner: Shape;
  private readonly mane: Shape;
  private readonly leg: Shape;
  private readonly hoof: Shape;
  private readonly tail: Shape;
  private readonly tuft: Shape;
  private readonly white: Shape;
  private readonly pupil: Shape;
  private readonly lid: Shape;
  private readonly face: Shape;
  private readonly snout: Shape;
  private readonly nostril: Shape;
  private readonly fringe: Shape;

  constructor(atlas: Atlas) {
    const curve = (d: string, seed: number, res = 150, step = 12): Shape => cut(atlas, along(d, step, 0.8, seed), res);
    this.body = curve('M -94 -142 C -62 -154 8 -146 56 -154 C 74 -140 76 -110 62 -86 C 22 -72 -52 -72 -90 -84 C -108 -100 -110 -128 -94 -142 Z', 1, 210);
    this.belly = curve('M -66 -84 C -40 -98 10 -98 46 -88 C 30 -76 -40 -72 -66 -84 Z', 2, 120);
    this.head = curve('M -18 14 C -12 -24 6 -60 28 -80 C 44 -94 66 -90 78 -74 L 110 -38 C 117 -26 110 -13 96 -13 C 80 -15 68 -28 56 -34 C 48 -20 42 0 34 24 C 18 34 -14 30 -18 14 Z', 3, 200);
    this.muzzle = curve('M 88 -62 L 110 -38 C 117 -26 110 -13 96 -13 C 84 -15 74 -23 68 -30 C 70 -44 76 -56 88 -62 Z', 4, 90);
    this.ear = curve('M -9 4 C -17 -22 -17 -52 -3 -80 C 11 -56 17 -24 11 4 Z', 5, 110);
    this.inner = curve('M -4 -6 C -9 -24 -9 -44 -2 -64 C 6 -46 9 -24 6 -6 Z', 6, 80);
    this.mane = cut(atlas, [[[-26, 6], [-30, -8], [-18, -14], [-24, -28], [-10, -32], [-14, -48], [0, -50], [-2, -66], [12, -66], [12, -82], [26, -78], [36, -92], [40, -74], [24, -62], [8, -34], [-4, -6], [-10, 12]]], 120);
    this.leg = cut(atlas, [[[-10, -8], [11, -8], [8, 72], [-7, 72]]], 100);
    this.hoof = cut(atlas, [[[-8, 0], [9, 0], [13, 16], [-10, 16]]], 40);
    this.tail = cut(atlas, [[[-4, -2], [4, -2], [2, 58], [-3, 58]]], 70);
    this.tuft = cut(atlas, [[[-4, 0], [4, -1], [11, 16], [5, 15], [7, 30], [0, 20], [-6, 31], [-5, 16], [-11, 18]]], 50);
    this.white = cut(atlas, [disc(10, 9, 0.05, 7)], 40);
    this.pupil = cut(atlas, [disc(4.6, 7, 0.06, 8)], 26);
    this.lid = curve('M -12 1 C -10 -14 10 -14 12 1 Z', 9, 40, 5);
    this.face = curve('M -34 -96 C -20 -108 20 -108 34 -96 C 42 -72 34 -40 30 -20 C 28 4 16 14 0 14 C -16 14 -28 4 -30 -20 C -34 -40 -42 -72 -34 -96 Z', 10, 190);
    this.snout = curve('M -32 -28 C -20 -40 20 -40 32 -28 C 36 -6 24 18 0 18 C -24 18 -36 -6 -32 -28 Z', 11, 120);
    this.nostril = curve('M -5 -4 C -2 -8 5 -6 5 0 C 4 7 -4 7 -5 2 Z', 12, 26, 4);
    this.fringe = cut(atlas, [fringe(38, 30, 4, 16)], 60);
  }

  draw(paper: Paper, x: number, y: number, size: number, time: number, { flip = false, r = 0, z = 6, on = 0, a = 1, pace = 0, ears = 0, nod = 0, front = false, sit = 0, lids = 0 }: DonkeyPose = {}): void {
    const t = twos(time);
    const put = pinned(paper, flip);
    const m = flip ? -1 : 1;
    const blue: Look = { c: INK.cornflower, z, on, a };
    const dark: Look = { c: INK.night, z, on, a };
    const pale: Look = { c: INK.snow, z: z + 1, on: z, a };
    const swing = pace > 0 ? t * lerp(5.2, 11, clamp(pace - 1)) : 0;
    const reach = pace > 0 ? lerp(0.3, 0.58, clamp(pace - 1)) : 0;
    const bob = pace > 0 ? Math.abs(Math.sin(swing)) * lerp(3, 9, clamp(pace - 1)) : 0;
    paper.push(x, y, r * m, size / 240);

    const hind = lerp(0, -1.1, sit);
    const legs = [[-70, 0.4, hind], [48, 2.6, 0], [-54, 3.5, hind], [34, 5.7, 0]] as const;
    const leg = (i: number, near: boolean): void => {
      const [lx, phase, bend] = legs[i] ?? [0, 0, 0];
      const turn = Math.sin(swing + phase) * reach + bend;
      const hx = lx + (lx < 0 ? sit * 6 : 0);
      const hy = -88 + (lx < 0 ? sit * 62 : 0) - bob;
      const look = { ...blue, c: near ? INK.cornflower : INK.night, z: near ? z + 1 : z - 2, on: 0 };
      put(this.leg, hx, hy, look, turn);
      put(this.hoof, hx - Math.sin(turn) * 70, hy + Math.cos(turn) * 70, { ...dark, z: look.z, c: near ? INK.night : INK.aubergine }, turn);
    };
    leg(0, false);
    leg(1, false);

    paper.push(48 * m, -98, -0.62 * sit * m);
    const bx = -48;
    const by = 98 - bob;
    put(this.tail, bx - 96, by - 132, blue, 0.5 + wobble(time * 2.4) * 0.16 + pace * 0.24);
    const wag = 0.5 + wobble(time * 2.4) * 0.16 + pace * 0.24;
    put(this.tuft, bx - 96 - Math.sin(wag) * 56, by - 132 + Math.cos(wag) * 56, dark, wag);
    put(this.body, bx, by, blue);
    put(this.belly, bx, by, { ...pale, z: z + 0.5 });
    paper.pop();

    leg(2, true);
    leg(3, true);

    const nx = 50 + sit * 4;
    const ny = -132 - bob + sit * 4;
    const breath = wobble(time * 1.3, 3) * 0.02 + (pace > 0 ? Math.sin(swing * 2) * 0.05 : 0);
    if (front) this.frontal(put, paper, nx * m, ny - 14, blue, dark, pale, z, ears, lids, time);
    else {
      paper.push(nx * m, ny, (nod + breath) * m);
      const flick = wobble(time * 1.7, 5) * 0.07;
      put(this.ear, 30, -76, { ...blue, c: INK.night, z: z - 1 }, lerp(-1.5, 0.16, (ears + 1) / 2) - flick);
      put(this.head, 0, 0, { ...blue, z: z + 3, on: z });
      put(this.mane, 0, 0, { ...dark, z: z + 4, on: z + 3 });
      put(this.muzzle, 0, 0, { ...pale, z: z + 4, on: z + 3 });
      put(this.nostril, 102, -34, { ...dark, z: z + 4.5, on: z + 4 });
      const ear = lerp(-1.75, -0.06, (ears + 1) / 2) + flick;
      put(this.ear, 40, -80, { ...blue, z: z + 5, on: z + 3 }, ear);
      put(this.inner, 40, -80, { ...blue, c: INK.pink, z: z + 5.5, on: z + 5 }, ear);
      put(this.white, 64, -62, { ...pale, c: INK.white, z: z + 4.5, on: z + 3 });
      put(this.pupil, 67, -61, { ...dark, z: z + 5, on: z + 4.5 });
      if (lids > 0) put(this.lid, 64, -61 - (1 - lids) * LID_DROP, { ...blue, z: z + 5.5, on: z + 5 }, 0.2, 1.05);
      paper.pop();
    }
    paper.pop();
  }

  private frontal(put: Pin, paper: Paper, x: number, y: number, blue: Look, dark: Look, pale: Look, z: number, ears: number, lids: number, time: number): void {
    paper.push(x, y, wobble(time * 0.6, 8) * 0.03);
    const droop = lerp(1.35, 0.3, (ears + 1) / 2);
    for (const side of [-1, 1]) {
      put(this.ear, side * 24, -88, { ...blue, z: z + 2 }, side * droop, 1.05);
      put(this.inner, side * 24, -88, { ...blue, c: INK.pink, z: z + 2.5, on: z + 2 }, side * droop, 1.05);
    }
    put(this.face, 0, 0, { ...blue, z: z + 4, on: z });
    put(this.fringe, 0, -92, { ...dark, z: z + 6, on: z + 4 });
    put(this.snout, 0, 0, { ...pale, z: z + 5, on: z + 4 });
    for (const side of [-1, 1]) {
      put(this.nostril, side * 11, -14, { ...dark, z: z + 5.5, on: z + 5 });
      put(this.white, side * 19, -58, { ...pale, c: INK.white, z: z + 5, on: z + 4 });
      put(this.pupil, side * 17, -57, { ...dark, z: z + 5.5, on: z + 5 });
      if (lids > 0) put(this.lid, side * 19, -57 - (1 - lids) * LID_DROP, { ...blue, z: z + 6, on: z + 5.5 }, 0, 1.05);
    }
    paper.pop();
  }
}

export interface PersonPose extends Standing {
  /** Near arm, in radians: 0 hangs down, -1.6 points ahead, -3 is straight up. */
  readonly arm?: number;
  readonly far?: number;
  readonly nod?: number;
  /** 0 open, 1 shut. */
  readonly lids?: number;
  readonly walk?: number;
  /** A coat and a scarf, for out of doors. Otherwise a dressing gown and slippers. */
  readonly coat?: boolean;
  /** Bags under the eyes. */
  readonly tired?: boolean;
  /** A paper crown, for a party. */
  readonly crown?: boolean;
}

type Style = (typeof STYLES)[number];

const poly = (text: string): Outline => pts(text);

/** Hair, on a head whose brow is at (33, -50) and whose nape is at (-28, 0). Everything in one list is one sheet of paper. */
const HAIRCUTS: Readonly<Record<Exclude<Style, 'bald'>, readonly Outline[]>> = {
  short: [poly('34,-52 22,-58 16,-50 2,-56 -6,-46 -10,-30 -16,-14 -22,2 -34,-4 -40,-28 -36,-52 -40,-66 -26,-66 -24,-80 -8,-74 2,-86 12,-76 28,-80 28,-68 40,-64')],
  long: [poly('36,-48 26,-57 12,-54 2,-44 -4,-26 -3,-4 2,18 -4,42 -18,60 -30,54 -38,64 -52,50 -48,24 -53,2 -46,-22 -48,-46 -36,-66 -16,-80 8,-83 28,-76 40,-62')],
  bun: [poly('36,-49 22,-57 6,-51 -4,-36 -10,-18 -18,-4 -29,-8 -36,-28 -35,-50 -24,-68 -4,-78 18,-77 34,-66'), disc(18, 11, 0.07, 3).map(([x, y]) => [x - 34, y - 78] as const)],
  curls: [[20, -70, 15], [2, -78, 17], [-18, -74, 17], [-34, -60, 16], [-40, -40, 15], [-38, -19, 14], [-29, -3, 11], [32, -61, 11], [-6, -58, 20], [-22, -40, 19]].map(([x = 0, y = 0, r = 1], i) => disc(r, 10, 0.08, i + 1).map(([a, b]) => [a + x, b + y] as const)),
  headscarf: [poly('38,-52 26,-58 12,-52 3,-36 2,-14 6,6 16,16 24,24 14,42 -14,50 -42,42 -40,12 -46,-14 -45,-42 -34,-66 -12,-81 14,-82 32,-72')],
};

/** Whoever the parcel is for. In a dressing gown whatever the hour, unless the scene is outside. 260 units tall. */
export class Person {
  private readonly gown: Shape;
  private readonly lapel: Shape;
  private readonly belt: Shape;
  private readonly sleeve: Shape;
  private readonly hand: Shape;
  private readonly head: Shape;
  private readonly hair: Shape | null;
  private readonly crown: Shape;
  private readonly gem: Shape;
  private readonly slipper: Shape;
  private readonly shin: Shape;
  private readonly eye: Shape;
  private readonly bag: Shape;
  private readonly brow: Shape;
  private readonly scarf: Shape;
  private readonly glasses: Shape;
  private readonly beard: Shape;
  private readonly skin: RGB;
  private readonly strands: RGB;

  constructor(atlas: Atlas, private readonly looks: PersonLook = {}) {
    const curve = (d: string, seed: number, res = 150, step = 12): Shape => cut(atlas, along(d, step, 0.8, seed), res);
    const piece = (points: Outline, res = 90): Shape => cut(atlas, [points], res);
    const style = looks.style ?? 'short';
    this.skin = SKIN_RGB[looks.skin ?? 'paper'];
    this.strands = HAIR_RGB[looks.hair ?? (style === 'headscarf' ? 'blue' : 'dark')];
    this.gown = curve('M -20 -186 C -40 -176 -50 -128 -54 -84 C -58 -58 -64 -38 -66 -22 C -40 -14 28 -14 52 -24 C 48 -64 42 -110 34 -148 C 30 -170 18 -186 6 -190 Z', 1, 220);
    this.lapel = piece([[8, -190], [28, -168], [36, -122], [22, -128], [6, -160], [-10, -186]], 100);
    this.belt = piece([[-52, -106], [40, -110], [42, -96], [-54, -91]], 110);
    this.sleeve = curve('M -15 -8 C -4 -16 12 -14 15 -4 C 18 26 22 50 24 74 C 8 80 -12 80 -20 74 C -20 46 -20 16 -15 -8 Z', 4, 120);
    this.hand = piece([[-9, 0], [8, -1], [12, 12], [6, 25], [-2, 26], [-10, 16]], 44);
    this.head = curve('M -28 -18 C -34 -50 -10 -70 14 -66 C 31 -62 35 -48 33 -36 L 47 -21 L 34 -14 C 34 2 26 12 10 13 L 8 28 L -16 28 L -14 8 C -22 2 -26 -6 -28 -18 Z', 5, 160, 9);
    this.hair = style === 'bald' ? null : together(atlas, HAIRCUTS[style], 140);
    this.crown = piece([[-28, 0], [-34, -34], [-17, -18], [-4, -42], [8, -18], [26, -36], [24, 0]], 100);
    this.gem = piece([[0, -6], [5, 0], [0, 6], [-5, 0]], 24);
    this.slipper = curve('M -14 0 C -16 -14 -2 -17 8 -13 C 22 -12 32 -8 33 0 Z', 9, 60, 6);
    this.shin = piece([[-6, -26], [6, -26], [5, 0], [-5, 0]], 40);
    this.eye = piece([[-3, -4], [3, -4], [4, 2], [0, 5], [-4, 2]], 24);
    this.bag = curve('M -9 -1 C -5 6 5 6 9 -1 C 6 10 -6 10 -9 -1 Z', 11, 34, 4);
    this.brow = piece([[-9, 0], [8, -5], [9, 0], [-8, 5]], 30);
    this.scarf = curve('M -26 -8 C -8 -2 12 -4 28 -12 C 34 -2 32 8 26 12 C 8 18 -14 16 -28 10 Z', 13, 80, 8);
    this.glasses = together(atlas, [poly('-32,-3 -11,-3 -11,2 -31,3'), disc(13, 12, 0.04, 2)], 60, disc(9, 11, 0.04, 5));
    this.beard = piece(poly('35,-10 37,2 31,17 14,27 -6,22 -18,8 -24,-12 -14,-16 -8,-4 6,2 18,0 25,-8'), 80);
  }

  draw(paper: Paper, x: number, y: number, size: number, time: number, { flip = false, r = 0, z = 6, on = 0, a = 1, arm = 0.1, far = 0.2, crown = false, nod = 0, lids = 0, walk = 0, coat = false, tired = false }: PersonPose = {}): void {
    const t = twos(time);
    const put = pinned(paper, flip);
    const m = flip ? -1 : 1;
    const skin: Look = { c: this.skin, z, on, a };
    const hair: Look = { c: this.strands, z, on, a };
    const dark: Look = { c: INK.aubergine, z, on, a };
    const cloth: Look = coat ? { c: INK.bottle, z, on, a } : { c: INK.raspberry, c2: INK.pink, pattern: 'dots', repeat: 21, z, on, a };
    const trim: Look = { c: coat ? INK.leaf : INK.pink, z, on, a };
    const swing = walk > 0 ? Math.sin(t * 6.4) * walk : 0;
    paper.push(x, y, r * m, size / 260);
    for (const [lx, way] of [[-16, 1], [10, -1]] as const) {
      const step = swing * way * 26;
      const up = Math.max(0, Math.cos(t * 6.4) * way) * walk * 8;
      put(this.shin, lx + step, -8 - up, skin);
      put(this.slipper, lx + step, -up, coat ? { ...dark } : { ...trim, c: INK.marigold });
    }
    const lift = Math.abs(swing) * 3;
    const limb = (ax: number, ay: number, turn: number, up: number): void => {
      put(this.hand, ax - Math.sin(turn) * 70, ay + Math.cos(turn) * 70, { ...skin, z: z + up }, turn);
      put(this.sleeve, ax, ay, { ...cloth, z: z + up + 1, on: up > 0 ? z : on }, turn);
    };
    limb(12, -170 - lift, far + swing * 0.5, -2);
    put(this.gown, 0, -lift, cloth);
    put(this.lapel, 0, -lift, { ...trim, z: z + 1, on: z });
    put(this.belt, 0, -lift, { ...trim, z: z + 1.5, on: z });
    paper.push(-4 * m, -198 - lift, (nod + wobble(time, 4) * 0.02) * m);
    put(this.head, 0, 0, { ...skin, z: z + 2, on: z });
    if (coat) put(this.scarf, -2, 22, { ...skin, c: INK.raspberry, z: z + 4, on: z });
    if (this.looks.beard) put(this.beard, 0, 0, { ...hair, z: z + 2.5, on: z + 2 });
    if (this.hair) put(this.hair, 0, 0, { ...hair, z: z + 3, on: z + 2 });
    put(this.brow, 20, -45, { ...(this.looks.style === 'headscarf' ? dark : hair), z: z + 3, on: z + 2 });
    put(this.eye, 20, -33, { ...dark, z: z + 3, on: z + 2, r: 0 }, 0, lids > 0.5 ? 0.4 : 1);
    if (tired) put(this.bag, 19, -26, { ...skin, c: INK.lilac, z: z + 3, on: z + 2 });
    if (this.looks.glasses) put(this.glasses, 22, -33, { ...dark, z: z + 4, on: z + 2 });
    if (crown && !coat) {
      put(this.crown, -2, -70, { ...trim, c: INK.poppy, z: z + 5, on: z + 2 }, -0.12);
      put(this.gem, -4, -80, { ...trim, c: INK.straw, z: z + 6, on: z + 5 });
    }
    paper.pop();
    limb(-22, -166 - lift, arm - swing * 0.5, 4);
    paper.pop();
  }
}
