import { cut } from '../../cut.js';
import { HEX, INK } from '../../ink.js';
import { type Point, clamp, follow, lerp, mix3 } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Shape } from '../../sdf.js';
import type { Rect, Stage } from '../../types.js';

/** Where the plane is, and how it lies in the air. */
export interface Pose {
  readonly x: number;
  readonly y: number;
  /** The climb, nose up below zero. */
  readonly r: number;
  /** From 1, flying right, through edge on, to -1, flying left. */
  readonly face: number;
  readonly size: number;
}

/** Where the letter was folded, in units of which it is this long from end to end. */
const LONG = 290;
const NOSE: Point = [140, -4];
const CREASE: Point = [-98, -20];
const UP: Point = [-84, -94];
const DOWN: Point = [-148, 40];
const KEEL: Point = [-76, 64];

/** From its middle to one of those points, as it lies. */
const reach = ({ r, face, size }: Pose, [px, py]: Point): Point => {
  const [x, y] = [(px * face * size) / LONG, (py * size) / LONG];
  const turn = face < 0 ? -r : r;
  return [Math.cos(turn) * x - Math.sin(turn) * y, Math.sin(turn) * x + Math.cos(turn) * y];
};

/** The same with its nose where its middle was. */
export const nosed = (pose: Pose): Pose => {
  const [x, y] = reach(pose, NOSE);
  return { ...pose, x: pose.x - x, y: pose.y - y };
};

/** A little later. It turns about its nose. */
export const eased = (last: Pose, to: Pose, dt: number): Pose => {
  const now = { ...to, r: follow(last.r, to.r, 9, dt), face: follow(last.face, to.face, 8, dt) };
  const [x, y] = reach(to, NOSE);
  return nosed({ ...now, x: to.x + x, y: to.y + y });
};

/** What it covers. */
export const covered = (pose: Pose): Rect => {
  const at = [NOSE, CREASE, UP, DOWN, KEEL].map((p) => reach(pose, p));
  const [xs, ys] = [at.map(([x]) => pose.x + x), at.map(([, y]) => pose.y + y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

/** From one place in the air to another, over a small hill. */
export const between = (a: Pose, b: Pose, t: number): Pose => {
  const hill = Math.sin(Math.PI * t);
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - hill * 70, r: lerp(a.r, b.r, t) - hill * 0.25, face: lerp(a.face, b.face, t), size: lerp(a.size, b.size, t) };
};

/** Slanted red and blue bars along one edge of a letter, on its left as you walk from `a` to `b`. */
const airmail = (c: CanvasRenderingContext2D, [ax, ay]: Point, [bx, by]: Point, deep: number): void => {
  const length = Math.hypot(bx - ax, by - ay);
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
  const step = 13;
  for (let i = 0; i * step * 2 < length; i++) {
    c.fillStyle = i % 2 ? HEX.cornflower : HEX.raspberry;
    c.beginPath();
    for (const [along, in_] of [[0, -4], [step, -4], [step + deep * 0.6, deep], [deep * 0.6, deep]] as const) {
      const d = i * step * 2 + along;
      c.lineTo(ax + ux * d + uy * in_, ay + uy * d - ux * in_);
    }
    c.fill();
  }
};

/** A letter folded into a dart. Nose to the right. */
export class Plane {
  private readonly far: Shape;
  private readonly near: Shape;
  private readonly keel: Shape;
  private readonly farPrint: WebGLTexture;
  private readonly nearPrint: WebGLTexture;

  constructor(stage: Stage) {
    const { atlas } = stage;
    this.far = cut(atlas, [[NOSE, CREASE, UP]], 180);
    this.near = cut(atlas, [[NOSE, DOWN, CREASE]], 200);
    this.keel = cut(atlas, [[NOSE, CREASE, KEEL]], 170);
    const print = (paint: (c: CanvasRenderingContext2D) => void): WebGLTexture =>
      stage.picture(512, 512, (c) => {
        c.scale(512 / 300, 512 / 300);
        c.translate(150, 150);
        paint(c);
      });
    this.farPrint = print((c) => airmail(c, UP, NOSE, -15));
    this.nearPrint = print((c) => {
      airmail(c, NOSE, DOWN, -15);
      c.transform(1, 0.13, -0.5, 1, -78, -2);
      c.fillStyle = HEX.poppy;
      c.fillRect(-20, -9, 19, 17);
      c.fillStyle = HEX.straw;
      c.fillRect(-15, -5, 9, 9);
      c.fillStyle = HEX.night;
      for (const [y, w] of [[-6, 50], [0, 42], [6, 26]] as const) c.fillRect(12, y, w, 2.2);
    });
  }

  draw(paper: Paper, { x, y, r, face, size }: Pose, roll: number, z = 60): void {
    const m = face < 0 ? -1 : 1;
    const ry = Math.acos(clamp(Math.abs(face), 0.05, 1)) * m;
    paper.push(x, y, r * m, size / LONG);
    const wing: Look = { c2: INK.snow, z, mirror: m < 0, ry };
    paper.put(this.far, 0, 0, { ...wing, c: INK.snow, print: this.farPrint, repeat: 300, rx: roll - 0.12 });
    paper.put(this.keel, 0, 0, { ...wing, c: mix3(INK.sky, INK.cornflower, 0.25), rx: roll * 0.4, shade: 0 });
    paper.put(this.near, 0, 0, { ...wing, c: INK.white, print: this.nearPrint, repeat: 300, rx: roll + 0.1, z: z + 2, on: z * 0.5 });
    paper.pop();
  }
}
