import { type Outline, along, cut, disc, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { type Point, TAU } from '../../math.js';
import type { Look } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Frame, Stage } from '../../types.js';

/** What is in the middle: a music box. It is 200 wide and stands on (0, 0). */

const LEAF = 'M 0 0 C 10 -22 34 -32 60 -28 C 50 -6 26 8 0 0 Z';
export const HEART = 'M 0 26 C -40 -2 -34 -34 -12 -32 C -4 -31 0 -23 0 -17 C 0 -23 4 -31 12 -32 C 34 -34 40 -2 0 26 Z';
/** Where the handle turns, and how long it is. */
const AXLE = [108, -58] as const;
const ARM = 40;
/** One turn of the handle for every bar of the tune, or nearly. */
const TURNING = TAU / 1.957;
/** Notes to one turn. */
const TEETH = 6;

export interface Stand {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  /** How far the ground under it has sunk out of the picture. */
  readonly sunk: number;
}

export class MusicBox {
  place: Stand = { x: 0, y: 0, size: 1, sunk: 0 };
  /** How far the handle has been turned since the layer opened. */
  handle = 0;
  /** How far the lid is up. */
  lid = 0;
  private readonly front: Shape;
  private readonly back: Shape;
  private readonly foot: Shape;
  private readonly top: Shape;
  private readonly rim: Shape;
  private readonly leaf: Shape;
  private readonly heart: Shape;
  private readonly bud: Shape;
  private readonly arm: Shape;
  private readonly knob: Shape;
  private readonly axle: Shape;
  private held: { last: number; run: number } | null = null;
  /** Turns still to come from a tap on the box. */
  private owed = 0;
  /** Seconds until the tune plays on by itself. */
  private rest = 0;

  constructor(atlas: Atlas) {
    const piece = (outline: Outline, res: number): Shape => cut(atlas, [outline], res);
    this.front = piece(pts('-99,-104 98,-106 93,2 -94,0'), 260);
    this.back = piece(pts('-96,-112 96,-112 96,-40 -96,-40'), 90);
    this.foot = piece(pts('-104,-9 103,-11 110,5 -109,6'), 200);
    this.top = piece(pts('-6,1 211,-1 200,-31 5,-29'), 220);
    this.rim = piece(pts('-7,-2 212,-4 212,8 -7,9'), 200);
    this.leaf = cut(atlas, along(LEAF, 9, 0.4, 2), 90);
    this.heart = cut(atlas, along(HEART, 8, 0.4, 3), 90);
    this.bud = piece(disc(9, 8, 0.08, 4), 34);
    this.arm = piece(pts('-5,6 5,6 4,-42 -4,-42'), 60);
    this.knob = piece(disc(11, 9, 0.07, 5), 40);
    this.axle = piece(disc(8, 8, 0.07, 6), 30);
  }

  private get axis(): Point {
    const { x, y, size } = this.place;
    return [x + (AXLE[0] * size) / 200, y + (AXLE[1] * size) / 200];
  }

  /** Takes hold of the handle if that is where the finger is. */
  grab(stage: Stage, x: number, y: number): boolean {
    const [ax, ay] = this.axis;
    if (Math.hypot(x - ax, y - ay) > this.place.size * 0.42) return false;
    this.held = { last: Math.atan2(x - ax, -(y - ay)), run: 0 };
    this.owed = 0;
    stage.sound.stop();
    return true;
  }

  /** A sixth of a turn and one note, for whoever cannot hold on to a handle. */
  nudge(stage: Stage): void {
    this.owed += TAU / TEETH;
    this.rest = 1.4;
    stage.sound.stop();
    stage.sound.pluck();
  }

  /** `flow` is 0 when the music has stopped for good. */
  turn({ sound, still }: Stage, f: Frame, flow: number): void {
    if (this.held && f.pointer.down) {
      const [ax, ay] = this.axis;
      const at = Math.atan2(f.pointer.x - ax, -(f.pointer.y - ay));
      const by = ((at - this.held.last + Math.PI * 3) % TAU) - Math.PI;
      this.handle += by;
      this.held = { last: at, run: this.held.run + Math.abs(by) };
      while (this.held.run > TAU / TEETH) {
        this.held.run -= TAU / TEETH;
        sound.pluck();
      }
      return;
    }
    if (this.held) {
      this.held = null;
      this.rest = 0.9;
    }
    if (this.owed > 0) {
      const by = still ? this.owed : Math.min(this.owed, f.dt * 7);
      this.owed -= by;
      this.handle += by;
    }
    if (this.rest > 0) {
      this.rest -= f.dt;
      if (this.rest <= 0) sound.play();
    } else if (!still) this.handle += f.dt * TURNING * flow;
  }

  /** The lid and the dark inside. Whatever comes out of the box goes between this and `shut`. */
  behind({ paper }: Stage, z: number): void {
    const { x, y, size } = this.place;
    paper.push(x, y, 0, size / 200);
    paper.put(this.back, 0, 0, { c: INK.beetroot, z: z - 1.5, shade: 0 });
    paper.push(-103, -104, -1.95 * this.lid);
    paper.put(this.top, 0, 0, { c: INK.poppy, z: z - 2 });
    paper.put(this.rim, 0, 0, { c: INK.straw, z: z - 1, on: z - 2 });
    paper.pop();
    paper.pop();
  }

  shut({ paper }: Stage, z: number): void {
    const { x, y, size } = this.place;
    const { handle } = this;
    paper.push(x, y, 0, size / 200);
    paper.put(this.foot, 0, 0, { c: INK.straw, z: z - 0.5 });
    const [ax, ay] = AXLE;
    paper.rect(ax - 12, ay, 24, 9, { c: INK.straw, z: z - 1, off: 0.6 });
    paper.put(this.front, 0, 0, { c: INK.poppy, z });
    const at = (shape: Shape, dx: number, dy: number, look: Look): void => paper.put(shape, dx, dy, { z: z + 1.6, on: z, ...look });
    for (const m of [-1, 1]) {
      const mirror = m < 0;
      at(this.leaf, 24 * m, -30, { c: INK.white, mirror, r: 0.05 * m });
      at(this.leaf, 22 * m, -50, { c: INK.straw, mirror, r: -0.42 * m, s: 0.84 });
      at(this.bud, 82 * m, -82, { c: INK.straw, s: 0.8 });
      at(this.bud, 76 * m, -24, { c: INK.white, s: 0.7 });
    }
    at(this.heart, 0, -50, { c: INK.white, s: 1.12 });
    at(this.heart, 0, -52, { c: INK.raspberry, s: 0.62, z: z + 3, on: z + 1.6 });
    paper.put(this.arm, ax, ay, { c: INK.marigold, r: handle, z: z + 5, on: z });
    paper.put(this.knob, ax + Math.sin(handle) * ARM, ay - Math.cos(handle) * ARM, { c: INK.cornflower, z: z + 9, on: z + 3 });
    paper.put(this.axle, ax, ay, { c: INK.straw, z: z + 7, on: z + 5 });
    paper.pop();
  }
}
