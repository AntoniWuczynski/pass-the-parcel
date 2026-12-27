import { INK } from '../../ink.js';
import { type Point, clamp, follow, hash, lerp, mix3, settle, smooth, span } from '../../math.js';
import type { Thing } from '../../things/things.js';
import { type Anatomy, anatomy } from '../../alive.js';
import type { Cutout } from '../../pieces.js';
import { type Crew, HANDOVER, type Now, WINDOWS, lit, touch, twos } from './house.js';
import { DOOR, rope } from './parts.js';

/** The light goes out, and the goose has a torch. */

/** Seconds into the page: when the light flickers, and when it is out for good. */
export const DARK = 1.05;
export const OUT = DARK + 0.14;
/** The one who did it stands here, in the street. */
const SPOT = { x: 628, y: 226, w: 400, h: 560 } as const;
/** The beam ends here, short of the words on a tall page. */
const CURB = 296;
/** The beak that holds the torch. */
const BEAK: Point = [326, -962];

interface Blackout {
  /** Darkness, and the beam of a torch in it. */
  dim(now: Now, on: number, here: boolean): void;
  /** Whoever is about at this hour. */
  draw(now: Now, on: number, blink: number, here: boolean, act: () => void): void;
}

interface Culprit {
  readonly thing: Thing;
  readonly put: Cutout;
}

export const blackout = (crew: Crew, culprit: Culprit | null, crown: boolean): Blackout => {
  const { stage, env, p, person, donkey, limbs } = crew;
  const { paper, still } = stage;
  const body: Anatomy | null = culprit && anatomy(culprit.thing);
  let lift = 0;

  const cable = (z: number) => (x: number, y: number, r: number, l: number): void => paper.rect(x, y, l + 9, 20, { c: INK.poppy, z, on: z - 5, r, off: 1, shade: 0.5 });
  /** Out of the door, once round the street, and into somebody's hands. */
  const lead = (to: Point): void => {
    rope(8, [236, 40], [206, 6], [190, -6], [150, -16], cable(12));
    rope(20, [330, 268], [500, 286], [330, 130], [236, 40], cable(11));
    rope(20, to, [to[0] - 170, to[1] - 10], [170, 250], [330, 268], cable(12));
  };
  const plug = (x: number, y: number, r: number, z: number): void => {
    paper.push(x, y, r + lift * 0.05, 1.3);
    for (const m of [-1, 1]) paper.rect(84, m * 18, 70, 15, { c: INK.white, z: z - 2, on: z - 14, off: 1.5 });
    paper.put(p.plug, 0, 0, { c: INK.poppy, z: z + lift * 10, on: z - 14 });
    paper.rect(-4, 0, 14, 62, { c: INK.beetroot, z: z + 1 + lift * 10, on: z, off: 2 });
    paper.pop();
  };

  /** Seconds into this page, or how far it has gone if it is on its way out. */
  const late = ({ bt }: Now, on: number, here: boolean, from: number, to: number): number => (!here ? on : still ? 1 : span(bt, from, to));
  const found = (now: Now, on: number, here: boolean): number => settle(late(now, on, here, 1.5, 2.1));
  // Whoever did it cannot stand still, and the beam is always a little behind.
  const sneak = (t: number): number => (still ? 0 : Math.sin(t * 0.42) * 30);
  const aimed = (t: number): Point => [SPOT.x + sneak(t - 1.07) - 20, SPOT.y - 230];
  const tilt = ([x, y]: Point): number => Math.atan2(BEAK[0] - x, y - BEAK[1]);

  return {
    dim: (now, on, here) => {
      const { f, dark, edges: { left, right, top, bottom } } = now;
      if (dark <= 0) return;
      paper.multiply(true);
      // Large enough for a house that dances.
      paper.rect((left + right) / 2, (top + bottom) / 2, right - left + 2400, bottom - top + 2400, { c: mix3([1, 1, 1], [0.25, 0.24, 0.5], dark), shade: 0, z: 0 });
      paper.multiply(false);
      const seen = found(now, on, here);
      if (seen <= 0) return;
      const r = tilt(aimed(f.t));
      paper.put(p.beam, BEAK[0], BEAK[1], { c: mix3(INK.straw, INK.white, 0.4), z: 4, shade: 0, a: 0.93 * dark, s: ((CURB - BEAK[1]) / (562 * Math.cos(r))) * lerp(0.7, 1, seen), r: r + (1 - seen) * 0.5 });
    },
    draw: (now, on, blink, here, act) => {
      const { f, bt, dark, room } = now;
      const t = twos(f.t);
      const x = SPOT.x + sneak(f.t);

      // Somebody upstairs has seen everything.
      const lean = settle(late(now, on, here, 1.15, 1.7));
      if (lean > 0) {
        if (here) {
          paper.clip(60, -1240, 520, 1240 - 862);
          stage.goose(186, -806 + (1 - lean) * 150, 268, { pose: 'peek', flip: true, r: 0.2 * lean + (still ? 0 : Math.sin(t * 0.9) * 0.02), z: 24 });
          paper.clip();
        }
        paper.rect(200, -851, 250, 28, { c: mix3(INK.snow, INK.night, dark * 0.62), z: 31, off: 3, seed: 202 });
        paper.push(BEAK[0], BEAK[1], tilt(aimed(f.t)), 1.45);
        paper.put(p.torch, 0, -12, { c: INK.poppy, z: 40, on: 30, a: lean });
        paper.rect(0, 22, 52, 9, { c: INK.straw, z: 41, on: 40, a: lean, off: 1 });
        paper.pop();
      }

      // And now the whole street is awake.
      lit(room, now.edges).forEach(([wx, wy], i) => {
        if (i === 0) return;
        const pairs = wx === WINDOWS[1][0] ? [[-42, 50, 0.8, 1.3], [44, 66, 0.55, 1.9]] : [[0, 36, 1.3, 1.4 + i * 0.12]];
        pairs.forEach(([dx = 0, dy = 0, s = 1, when = 1], j) => {
          const awake = late(now, on, here, when, when + 0.12);
          if (awake <= 0) return;
          const shut = blink || (!still && hash(Math.floor(f.t * 1.4) + i * 31 + j * 7, 4) > 0.88) ? 1 : 0;
          limbs.eyes(paper, wx + dx, wy + dy, 20 * s * awake, { to: [-0.7, 0.5], shut, skin: INK.lilac, z: 10 });
        });
      });

      // Somebody has found a candle.
      const come = settle(late(now, on, here, 2.3, 3.2));
      if (come > 0 && here) {
        const px = lerp(-150, 128, come);
        paper.clip(-2, -DOOR.h, 700, DOOR.h + 60);
        if (dark > 0) paper.glow(px + 130, -290, 330, INK.marigold, 0.5 * come);
        person.draw(paper, px, -4, 430, f.t, { crown, arm: -1.45, far: 0.3, nod: -0.05, walk: come < 1 ? 0.5 : 0, lids: blink, z: 16 });
        const [wx, wy] = [px + 122, -262];
        const flick = (n: number): number => (still ? 0 : Math.sin(t * 7 + n) * 0.1);
        paper.rect(wx, wy - 30, 19, 74, { c: INK.white, z: 24, off: 2 });
        paper.put(p.flame, wx, wy - 80, { c: INK.poppy, z: 24, r: flick(0), s: 0.95 });
        paper.put(p.flame, wx, wy - 76, { c: INK.straw, z: 24.5, on: 24, r: flick(1), s: 0.5 });
        if (dark > 0) paper.glow(wx, wy - 80, 130, INK.straw, 0.5 + flick(2) * 0.5);
        paper.clip();
      }

      // Caught.
      const grip = (px: number, py: number): void => {
        lift = follow(lift, here && touch(stage, 'plug', env.say.doorPlug, px + 20, py, 250, 130, act) ? 1 : 0, 10, f.dt);
      };
      const gulp = still ? 0 : Math.sin(t * 1.9) * 3;
      if (!culprit || !body) {
        if (on < HANDOVER) return;
        const near = smooth(on, 0.4, 0.9);
        const [dx, dy, size] = [lerp(562, x, near), lerp(52, SPOT.y, near), lerp(340, 552, near)];
        const m = size / 240;
        const face: Point = [dx - 50 * m, dy - 146 * m];
        const at: Point = [face[0] - 6, face[1] + 17 * m + gulp - lift * 8];
        grip(...at);
        lead([at[0] - 90, at[1]]);
        donkey.draw(paper, dx, dy, size, f.t, { flip: true, front: true, ears: lerp(0.7, 0.3, smooth(bt, 1, 2)), lids: blink, z: 24 });
        if (!blink) limbs.eyes(paper, face[0], face[1] - 60 * m, 14 * m, { to: [-0.12, 0.04], skin: INK.cornflower, z: 32 });
        plug(at[0], at[1], 0.04, 42);
        return;
      }
      if (found(now, on, here) < 0.12) return;
      const { box, eyes } = body;
      const leg = clamp(SPOT.h - 90 - box.h * 2, 92, 150);
      const k = Math.min(SPOT.w / box.w, (SPOT.h - 90 - leg) / box.h, 3.4);
      const floor = SPOT.y;
      const place = (px: number, py: number): Point => [x + (px - box.x - box.w / 2) * k, floor - leg + (py - box.y - box.h) * k];
      const thick = 25;
      const skin = mix3(INK.lilac, INK.night, 0.1);
      const tremble = still ? 0 : Math.sin(t * 17) * 1.4;
      for (const side of [-1, 1]) {
        const [hx, hy] = place(...body.hip(body.base.x + side * Math.min(box.w * 0.2, body.base.reach * 0.8)));
        const fx = x + side * Math.max(40, side * (hx - x) + 6);
        limbs.limb(paper, hx + tremble, hy - 14, fx, floor - 12, leg * 1.04, { thick, c: skin, z: 22, bend: side > 0 ? -1 : 1 });
        limbs.foot(paper, fx, floor, thick / 13, INK.raspberry, 23, side < 0);
      }
      const shoulder = box.y + box.h * 0.58;
      const [lx, ly] = place(body.side(shoulder, -1), shoulder);
      const [rx, ry] = place(body.side(shoulder, 1), shoulder);
      const [ex, ey] = place(eyes.x, eyes.y);
      const low = Math.min(ly + 96, floor - 90);
      // Whoever has a face down there holds the plug a little further out.
      const inTheWay = Math.abs(ey - low) < 60 + eyes.r * k;
      const at: Point = [inTheWay ? Math.min(lx - 58, ex - eyes.r * k * 2.3 - 130) : lx - 58, low + gulp - lift * 8];
      grip(...at);
      lead([at[0] - 90, at[1]]);
      // One hand up, and in the other the evidence.
      limbs.limb(paper, rx - 14 + tremble, ry, rx + 52, ry - 118, 176, { thick: thick * 0.86, c: skin, z: 23, bend: 1 });
      limbs.hand(paper, rx + 52, ry - 118, thick / 13, 26, 0.16, true);
      culprit.put(place(0, 0)[0] + tremble, place(0, 0)[1], 200 * k, { z: 24 });
      const { pointer } = f;
      const guilty: Point = pointer.here ? [clamp(pointer.x / 340, -1, 1), clamp(pointer.y / 340, -1, 1)] : Math.sin(t * 0.7) > 0.2 ? [-0.75, -0.55] : [0.6, 0.1];
      limbs.eyes(paper, ex + tremble, ey, eyes.r * k * 1.12, { to: guilty, shut: blink, brow: 1, skin: body.skin, z: 46 });
      plug(at[0], at[1], 0.04, 52);
      limbs.limb(paper, lx + 14 + tremble, ly, at[0] + 24, at[1] - 8, 130, { thick: thick * 0.86, c: skin, z: 54, bend: 1 });
      limbs.grip(paper, at[0] + 14, at[1] - 22, thick / 12, 58, 0.5);
    },
  };
};
