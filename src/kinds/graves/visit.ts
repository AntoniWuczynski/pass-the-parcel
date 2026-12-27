import { Person } from '../../cast.js';
import { cut, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { fitted, placard } from '../../lettering.js';
import { clamp, follow, lerp, mix3, settle, smooth, wobble } from '../../math.js';
import { fill } from '../../say.js';
import type { Thing } from '../../things/things.js';
import type { Frame, Rect, Stage } from '../../types.js';
import { Limbs, anatomy } from '../../alive.js';
import { NIGHT } from './night.js';
import type { Cutout } from '../../pieces.js';
import { type Stone, wideOf } from './stones.js';
import { type Yard, flicker } from './yard.js';

/** Somebody with flowers, and behind them, five times as large, whatever the flowers are for. */

const BOARD = { w: 236, h: 148 } as const;
/** How long the shock lasts, in seconds. */
const SHOCK = 3.4;

interface Visit {
  draw(f: Frame, here: boolean, slide: number, room: Rect): void;
}

interface Told {
  readonly name: string;
  readonly thing: Thing;
  /** The same, cut large. */
  readonly giant: Cutout;
  readonly stone: Stone;
  readonly says?: string | undefined;
}

export const graveside = (stage: Stage, env: Env, yard: Yard, { name, thing, giant, stone, says }: Told): Visit => {
  const { atlas, paper, sound, still } = stage;
  const person = new Person(atlas, env.person);
  const limbs = new Limbs(atlas);
  const body = anatomy(thing);
  const stem = cut(atlas, [pts('-3,0 3,0 5,60 -4,60')], 60);
  const board = says ? placard(stage, fitted(says, BOARD.w - 34, BOARD.h - 26, 58, { rows: 4 }), BOARD.w, BOARD.h, 'aubergine') : null;
  const { box, eyes } = body;

  let nose = 0;
  let shock = 0;
  let gaze: readonly [number, number] = [-0.6, 0.7];

  return {
    draw: (f, here, slide, room) => {
      const s = Math.min(room.w / (stage.tall ? 600 : 780), room.h / (stage.tall ? 670 : 788));
      const [w, h] = [clamp(room.w / s, 560, 900), clamp(room.h / s, 670, 900)];
      const x = room.x + room.w / 2 + slide;
      const y = room.y + room.h - 398 * s;
      const t = still ? 0 : f.t;
      const left = -w / 2 + 74;
      // As large as the place allows. Whatever is low gets longer legs.
      const floor = 306;
      const top = 404 - h;
      const k = Math.min((w - 200) / box.w, (floor - top - 116) / box.h, 4.6);
      const leg = clamp(floor - top - box.h * k, 116, 232);
      const wide = box.w * k;
      const gx = w / 2 - 8 - Math.max(wide / 2, 150);
      const gy = floor - leg;
      const place = (px: number, py: number): readonly [number, number] => [(px - box.x - box.w / 2) * k, (py - box.y - box.h) * k];
      const [ex, ey] = place(eyes.x, eyes.y);

      shock = Math.max(0, shock - f.dt);
      const hot = here && stage.spot('giant', fill(env.say.gravesAlive, { name }), x + gx * s, y + (gy - (box.h * k) / 2) * s, Math.max(120, wide * 0.8) * s, (box.h * k + leg * 0.5) * s, () => {
        shock = shock > 0 ? 0 : SHOCK;
        sound.hit('tap');
        sound.note(57);
      });
      // Left alone long enough, it gets curious by itself.
      const curious = here && !still && f.bt % 13 > 8 && f.bt % 13 < 10.6;
      nose = follow(nose, hot || curious || shock > 0 ? 1 : 0, still ? 1e3 : 3.6, f.dt);
      const breath = wobble(t * 0.8, 6);
      const [bx, by, turn] = [gx - nose * 26, gy + nose * 14 + breath * 2, -0.1 * nose - 0.012 * breath];
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const world = (px: number, py: number): readonly [number, number] => [bx + px * cos - py * sin, by + px * sin + py * cos];

      paper.push(x, y, 0, s);
      paper.glow(-60, 260, 420, INK.poppy, 0.1);
      const skin = mix3(INK.lilac, INK.night, 0.12);
      const dim = mix3(INK.lilac, INK.night, 0.42);
      const hip = clamp(wide * 0.17, 34, 92);
      const thick = clamp(k * 6.4, 18, 27);
      // The grave stands to the left of the legs, and if there is little room, one leg steps aside for it.
      const mid = left + lerp(198, 236, clamp((w - 600) / 150));
      const seats = [hip, clamp(mid + stone.w * 0.59 + 20 - gx, -hip, hip - 70)] as const;
      for (const [i, seat] of seats.entries()) {
        const near = i > 0;
        const [ux, uy] = place(...body.hip(box.x + box.w / 2 + seat / k));
        const [hx, hy] = world(ux, uy - 14);
        const fx = gx + seat + (near ? -10 : 10);
        limbs.limb(paper, hx, hy, fx, floor - 12, (floor - hy) * 1.03, { thick, c: near ? skin : dim, z: near ? 5 : 3, bend: 1 });
        limbs.foot(paper, fx, floor, thick / 13, near ? INK.raspberry : mix3(INK.raspberry, INK.night, 0.35), 6, true);
      }
      const shoulder = box.y + box.h * 0.6;
      const [rx, ry] = place(body.side(shoulder, 1), shoulder);
      const [lx, ly] = place(body.side(shoulder, -1), shoulder);
      // The far hand hangs, the near one has something to say. A tail or a handle that would hide it has it in front.
      const covered = body.side(shoulder + 114 / k, 1) > body.side(shoulder, 1);
      const hang = (c: typeof skin, z: number): void => {
        const [hx, hy] = world(rx - 16, ry);
        limbs.limb(paper, hx, hy, hx + 26, hy + 118, 130, { thick: thick * 0.86, c, z, bend: -1 });
        limbs.grip(paper, hx + 26, hy + 114, thick / 13, z + 1, -0.2);
      };
      if (!covered) hang(dim, 4);
      paper.push(bx, by, turn);
      const [ox, oy] = place(0, 0);
      giant(ox, oy, 200 * k, { z: 8 });
      const p = f.pointer;
      const [wx, wy] = world(ex, ey);
      const [dx, dy] = [(p.x - x) / s - wx, (p.y - y) / s - wy];
      const watching = here && p.here && Math.hypot(dx, dy) < 330;
      const aim: readonly [number, number] = watching ? [clamp(dx / 130, -1, 1), clamp(dy / 130, -1, 1)] : !still && f.bt % 9 > 7.4 ? [0, 0.1] : [-0.75, 0.66];
      gaze = [follow(gaze[0], aim[0], still ? 1e3 : 9, f.dt), follow(gaze[1], aim[1], still ? 1e3 : 9, f.dt)];
      const blink = !still && Math.sin(t * 0.9 + 2) > 0.985 ? 1 : 0;
      limbs.eyes(paper, ex, ey, eyes.r * k, { to: gaze, shut: Math.max(blink, 0.22 * (1 - nose)), brow: nose, skin: body.skin, z: 30 });
      paper.pop();
      if (covered) hang(skin, 13);

      const [sx, sy] = world(lx + 16, ly);
      const reach = clamp(sx - left - 40, 60, 210);
      if (board) {
        const up = here || f.beat > 0 ? settle(smooth(here ? f.bt : 9, 0.7, 1.5)) : 0;
        const sway = wobble(t * 0.9, 3) * 0.03 + (shock > 0 ? Math.sin(t * 13) * 0.05 * clamp(shock) : 0);
        const hy = Math.max(sy - lerp(-20, 46, up), top + BOARD.h + 134);
        // Whatever is wide at the top is not to be hidden by its own sign.
        const free = Math.min(...[0, 0.33, 0.67, 1].map((u) => gx + place(body.side(box.y + box.h + (hy - 128 - BOARD.h * u - gy) / k, -1), 0)[0]));
        const hx = Math.max(left + 26, Math.min(sx - reach, free - BOARD.w / 2 - 8));
        limbs.limb(paper, sx, sy, hx, hy, 190, { thick: thick * 0.86, c: skin, z: 9, bend: 1 });
        paper.push(hx, hy, sway);
        paper.rect(0, -58, 9, 150, { c: mix3(INK.marigold, INK.beetroot, 0.35), z: 34, on: 9, off: 0.8 });
        paper.print(board, 0, -128 - BOARD.h / 2, BOARD.w, BOARD.h, { c: INK.white, z: 38, on: 9, off: 5, r: -0.02 });
        paper.pop();
        limbs.grip(paper, hx, hy - 10, thick / 13, 40, 0.1);
      } else {
        // Never in front of its own eyes.
        const [hx, hy] = [Math.min(sx - reach * 0.7, world(ex - eyes.r * k * 2.2, ey)[0] - 34), sy - 118];
        limbs.limb(paper, sx, sy, hx, hy, 200, { thick: thick * 0.86, c: skin, z: 9, bend: 1 });
        limbs.hand(paper, hx, hy, thick / 14, 34, Math.sin(t * 5.2) * 0.32 - 0.1);
      }

      yard.ground(paper, (stage.hh - y) / s, NIGHT.brow, 14);
      const flick = flicker(f.t, 9);
      const seat = 392 - stone.foot * 1.18;
      yard.stone(paper, stone, mid, seat, 1.18, INK.lilac, 0.75 * flick, { r: -0.02 });
      const broad = wideOf(stone);
      const front = seat + 38 * broad;
      yard.bouquet(paper, mid + 66 * broad, front, 0.92, INK.white, 4, 0.12);
      yard.candle(paper, mid - 60 * broad, front, 1.12, 0, 1, flick);
      yard.shine(paper, mid - 60 * broad, front, 1.4, 0, flick);

      const fright = still ? (shock > 0 ? 1 : 0) : smooth(shock, 0, 0.5) * smooth(SHOCK - shock, 0.25, 0.4);
      const hop = still ? 0 : Math.max(0, Math.sin(clamp((SHOCK - shock - 0.3) / 0.45) * Math.PI)) * (shock > 0 ? 34 : 0);
      paper.push(left, 376 - hop, 0, 0.96);
      paper.push(lerp(66, 40, fright), lerp(-128, -216, fright), lerp(0.24, -0.5, fright));
      for (const [i, px, py, ink] of [[1, -15, -46, 'pink'], [2, 13, -58, 'straw'], [3, 1, -34, 'white']] as const) {
        paper.put(stem, px * 0.5, -40, { c: INK.leaf, z: 5, r: -px * 0.016 });
        yard.bloom(paper, px, py, 0.82, INK[ink], i, 7, 0.05);
      }
      paper.pop();
      person.draw(paper, 0, 0, 260, t, { coat: true, nod: lerp(0.42, -0.34, fright), arm: lerp(-0.86, -2.3, fright), far: lerp(-1.12, -2.7, fright), lids: fright > 0.5 ? 0 : 1, z: 6 });
      paper.pop();
      paper.pop();
      if (here) stage.goose(x + (w / 2 - 74) * s, y + 384 * s, 128 * s, { z: 16, on: 4 });
    },
  };
};
