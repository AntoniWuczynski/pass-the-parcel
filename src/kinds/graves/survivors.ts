import { cut, disc, pts, star } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { fitted, placard } from '../../lettering.js';
import { TAU, clamp, hash, lerp, mix3, settle, smooth, wobble } from '../../math.js';
import { fill } from '../../say.js';
import type { Shape } from '../../sdf.js';
import type { Thing } from '../../things/things.js';
import type { Frame, Rect, Stage } from '../../types.js';
import { type Anatomy, Limbs, anatomy } from '../../alive.js';
import { edgeAt } from './graveyard.js';
import { keep } from './keep.js';
import { NIGHT } from './night.js';
import type { Cutout } from '../../pieces.js';
import { type Grave, type Stone, stoneInk, wideOf } from './stones.js';
import { type Yard, flicker } from './yard.js';

/** Sunrise, and everything that is still going walks past, each with a sign so that nobody has to ask. */

/** Radius of the hill they walk on, and the hill as it was cut: where its top edge runs. */
const PLANET = 5200;
const CREST = [[-1900, 560], [-1500, 330], [-1100, 170], [-760, 74], [-420, 18], [-140, -4], [140, -5], [420, 16], [760, 72], [1100, 168], [1500, 328], [1900, 560]] as const;
/** Seconds a hat is in the air, and when it is back on. */
const DOFF = 1.9;
/** How much larger everybody is when there are few of them. */
const BIG = [1, 1, 1.36, 1.22, 1.08, 1, 0.94] as const;
/** From the ground to the lower edge of a sign, and how wide a sign is. */
const POLE = 310;
const SIGN = 142;
/** Smaller than this, in CSS pixels, the names on the old stones are only dirt. */
const LEGIBLE = 9;
const SHOES: readonly InkName[] = ['aubergine', 'beetroot', 'raspberry', 'night', 'poppy', 'petrol'];
const TUNE = [60, 64, 67, 71, 74, 76] as const;

const twos = (t: number): number => Math.floor(t * 12) / 12;

export interface Going {
  readonly name: string;
  readonly thing: Thing;
  readonly put: Cutout;
}

interface Walker extends Going {
  readonly body: Anatomy;
  readonly sign: { readonly print: WebGLTexture; readonly h: number } | null;
}

/** Where one of them walks, and how much room it has there. */
interface Seat {
  readonly x: number;
  readonly ridge: number;
  readonly s: number;
  /** The most its body may measure. */
  readonly w: number;
  readonly h: number;
  /** How much larger than usual its sign is, so that it can be read and does not touch the next one. */
  readonly sign: number;
}

/** The most a sign may grow, alone on a hill and on the second one of two. */
const GROWN = [1.3, 1.12] as const;

const seats = (n: number, w: number, narrow: boolean): readonly Seat[] => {
  const rows = narrow && n > 3 ? [Math.floor(n / 2), Math.ceil(n / 2)] : [n];
  return rows.flatMap((many, r) => {
    const s = (BIG[rows.length > 1 ? 4 : n] ?? 1) * (rows.length > 1 ? (r ? 0.98 : 0.86) : 1);
    const pitch = Math.min(w / many, 236 * s);
    // Those behind look between the shoulders of those in front. A row on its own leaves its last hand some room to swing.
    const aside = rows.length < 2 ? -14 : many < (rows[1] ?? 0) ? 16 : (r ? -1 : 1) * Math.min(pitch / 4, (w - pitch * many) / 2);
    return Array.from({ length: many }, (_, j) => ({
      x: (j - (many - 1) / 2) * pitch + aside, ridge: rows.length - 1 - r, s, w: Math.min(168, pitch / s - 18), h: rows.length > 1 ? (r ? 118 : 136) : 196,
      sign: clamp((pitch / s - 40) / SIGN, 0.8, GROWN[rows.length - 1] ?? 1),
    }));
  });
};

interface Survivors {
  /** The sun, and the two skies that come up with it. */
  sky(f: Frame, here: boolean, room: Rect, dawn: number): void;
  draw(f: Frame, here: boolean, slide: number, room: Rect, dawn: number): void;
}

export const parade = (stage: Stage, env: Env, yard: Yard, graves: readonly Grave[], stones: readonly Stone[], things: readonly Going[], late: Going | null): Survivors => {
  const { atlas, paper, sound, still } = stage;
  const limbs = new Limbs(atlas);
  const isNarrow = keep(stage, false);
  const planet = cut(atlas, [[...CREST, [1900, 2900], [-1900, 2900]]], 330);
  const rose = cut(atlas, [pts('-1700,-20 -1350,-70 -900,-20 -420,-60 100,-24 640,-66 1150,-22 1700,-60 1700,1700 -1700,1700')], 280);
  const blush = cut(atlas, [pts('-1700,330 -1300,170 -900,60 -520,-30 -180,-78 160,-92 480,-62 820,14 1180,140 1700,360 1700,1700 -1700,1700')], 280);
  const sun = cut(atlas, [disc(420, 27, 0.012, 6)], 240);
  const tuft = cut(atlas, [pts('-16,4 -20,-22 -8,-6 -4,-34 4,-6 14,-26 14,4')], 60);
  const small = (list: string, res = 90): Shape => cut(atlas, [pts(list, 0.8, list.length)], res);
  const ribbon = small('-27,-7 -27,-15 27,-16 27,-8', 60);
  const pom = cut(atlas, [star(9, 14, 9, 0.1, 3)], 40);
  const button = cut(atlas, [disc(5, 7, 0.06, 2)], 24);
  const hats: readonly (readonly (readonly [Shape, InkName, number])[])[] = [
    [[small('-44,2 -42,-6 -27,-8 -27,-26 -16,-38 14,-39 27,-27 27,-8 43,-7 45,2'), 'cornflower', 0], [ribbon, 'white', 0]],
    [[small('-33,3 -34,-14 -22,-36 0,-44 23,-36 34,-14 33,3'), 'raspberry', 0], [ribbon, 'white', 0], [pom, 'white', -50]],
    [[small('-40,2 -40,-6 -24,-7 -29,-62 29,-64 25,-7 41,-7 41,2'), 'aubergine', 0], [ribbon, 'poppy', 0]],
    [[small('-34,2 -44,-12 -30,-26 6,-32 40,-20 42,-6 32,3'), 'leaf', 0], [button, 'bottle', -32]],
    [[small('-46,2 -45,-6 -26,-9 -22,-40 -4,-34 20,-42 26,-9 46,-9 47,1'), 'poppy', 0], [ribbon, 'aubergine', 0]],
    [[small('-46,2 -46,-6 -26,-8 -25,-30 25,-31 26,-8 47,-7 47,1'), 'straw', 0], [ribbon, 'raspberry', 0]],
  ];
  const walkers: readonly Walker[] = things.map((going) => {
    // The sign is as high as its words need, on up to three lines.
    const words = fitted(going.name, SIGN - 16, 78, 27, { rows: 3, worth: 1.25 });
    const h = words.h + 16;
    return { ...going, body: anatomy(going.thing), sign: { print: placard(stage, words, SIGN, h, 'aubergine'), h } };
  });
  const straggler: Walker | null = late && { ...late, body: anatomy(late.thing), sign: null };
  const greeted = walkers.map(() => -1);

  /** One of them, feet on (x, y). `since` is seconds since it was greeted, below 0 for not yet. */
  const walk = ({ put, body, sign }: Walker, i: number, x: number, y: number, s: number, room: Pick<Seat, 'w' | 'h' | 'sign'>, time: number, since: number, hot: boolean): number => {
    const { box } = body;
    const hurried = i === walkers.length - 1;
    const pace = hurried ? 1.3 : 1;
    const k = Math.min(room.w / box.w, room.h / box.h, 150 / Math.sqrt(box.w * box.h));
    const [w, h] = [box.w * k, box.h * k];
    const leg = clamp(262 - h, 74, 104);
    const half = leg / 2;
    const phase = twos(time) * 5.1 * pace + i * 1.7;
    const joints = [0, Math.PI].map((p) => {
      const a = -Math.sin(phase + p) * 0.5;
      return { a, b: a + Math.max(0, Math.cos(phase + p)) * 0.95 };
    });
    const drop = Math.max(...joints.map(({ a, b }) => (Math.cos(a) + Math.cos(b)) * half));
    const up = since < 0 ? 0 : smooth(since, 0, 0.34) * (1 - smooth(since, 1.25, DOFF));
    const local = (px: number, py: number): readonly [number, number] => [(px - box.x - box.w / 2) * k, (py - box.y - box.h) * k];
    paper.push(x, y - (drop + 8) * s, 0, s);
    const hip = Math.min(13, body.base.reach * k * 0.6);
    joints.forEach(({ a, b }, n) => {
      const near = n === 1;
      const c = near ? INK.aubergine : mix3(INK.aubergine, INK.lilac, 0.3);
      const seat = body.base.x + ((near ? 1 : -1) * hip) / k;
      const [hx, uy] = local(seat, body.under(seat));
      const [kx, ky] = [hx - Math.sin(a) * half, Math.cos(a) * half];
      const [fx, fy] = [kx - Math.sin(b) * half, ky + Math.cos(b) * half];
      // The legs begin wherever the thing ends, which in the middle may be higher up.
      const top = Math.min(0, uy) - 8;
      for (const [px, py, qx, qy] of [[hx, top, kx, ky], [kx, ky, fx, fy]] as const)
        paper.rect((px + qx) / 2, (py + qy) / 2, Math.hypot(qx - px, qy - py) + 6, 9, { c, z: 5, r: Math.atan2(qy - py, qx - px), off: 0.6, seed: n + 1 });
      const shoe = INK[SHOES[i % SHOES.length] ?? 'aubergine'];
      limbs.foot(paper, fx, fy + 8, 0.74, near ? shoe : mix3(shoe, INK.lilac, 0.25), 6, false, Math.min(0.5, b * 0.5));
    });
    paper.push(0, 2, (hurried ? 0.09 : 0.02 * (i % 2 ? 1 : -1)) + up * 0.09 + Math.sin(phase * 2) * 0.016, hot ? 1.03 : 1);
    const crown = body.over(box.x + box.w / 2);
    const [, hatY] = local(0, crown);
    if (sign) {
      // A hat needs room under it.
      const high = -h - 40 - (sign.h / 2) * room.sign - smooth(since, 0, 0.4) * 34;
      paper.rect(-6, (high - h * 0.5) / 2, 7, -high - h * 0.5, { c: mix3(INK.marigold, INK.beetroot, 0.35), z: 5, off: 0.6 });
      paper.print(sign.print, -6, high, SIGN * room.sign, sign.h * room.sign, { c: INK.white, z: 9, off: 2.4, r: (hash(i, 81) - 0.5) * 0.09 + Math.sin(phase) * 0.018, seed: i });
    }
    put(...local(0, 0), 200 * k, { z: 8 });
    const [ax, ay] = local(body.side(box.y + box.h * 0.45, 1), box.y + box.h * 0.45);
    const reach = Math.min(h * 0.42 + 24, 96);
    const turn = lerp(-0.25 + Math.sin(phase) * 0.45, -2.86, up);
    const from: readonly [number, number] = [ax - Math.min(16, w * 0.12), ay];
    const [hx, hy] = [from[0] - Math.sin(turn) * reach, from[1] + Math.cos(turn) * reach];
    const hat = (): void => {
      if (since < 0) return;
      const worn = 1 - up;
      const first = since < 0.34;
      hats[i % hats.length]?.forEach(([shape, ink, rise], n) => paper.put(shape, first ? hx : lerp(hx - 6, 0, worn), (first ? hy - 6 : lerp(hy - 8, hatY + 4, worn)) + rise, { c: INK[ink], z: 30 + n, on: n ? 28 + n : 12, r: lerp(-0.35, -0.05, first ? 0 : worn), s: 1.12 }));
    };
    if (since < 0.34) hat();
    paper.rect((from[0] + hx) / 2, (from[1] + hy) / 2, reach, 8, { c: INK.aubergine, z: 26, on: 8, r: turn + TAU / 4, off: 0.5 });
    limbs.grip(paper, hx, hy - 4, 0.62, 27, turn);
    if (since >= 0.34) hat();
    if (!sign) limbs.eyes(paper, ...local(body.eyes.x, body.eyes.y), Math.max(13, body.eyes.r * k), { to: [0.8, 0.1], skin: body.skin, z: 26 });
    paper.pop();
    paper.pop();
    return h + leg;
  };

  const tallest = (own: readonly Walker[]): number => Math.max(0, ...own.map((w) => w.sign?.h ?? 0));
  /** How far up those on the second hill hold their signs, and how much one row takes up from the top of its signs to the bottom of the page. */
  const peak = walkers.length > 3 ? 338 + tallest(walkers.slice(0, walkers.length >> 1)) : 0;
  const row = 136 + (BIG[walkers.length] ?? 1) * (POLE + GROWN[0] * tallest(walkers));
  const lots = stones.length * Math.ceil(11 / stones.length);
  const em = Math.min(...stones.map((own) => own.em));
  /** Where the walkers' hill is, how wide it is, and how large everything on it. */
  const place = (f: Frame, here: boolean, room: Rect): { readonly x: number; readonly y: number; readonly s: number; readonly w: number; readonly narrow: boolean; readonly sky: number } => {
    const narrow = isNarrow(f, here, room.w < room.h * 1.05);
    // The stones reach a little out of the room at the bottom, and on a tall page the title begins right there.
    const h = room.h - (stage.tall ? 28 : 0);
    const s = Math.min(room.w / (narrow ? 600 : 830), h / (narrow ? 384 + Math.max(376, peak) : row));
    const foot = room.y + h;
    // The small one at the end of the row stands outside of the room, unless the room is as wide as the page or the words come down to where it is.
    const outside = stage.tall ? 0 : 1 - smooth(stage.words.y + stage.words.h, foot - 260 * s, foot - 210 * s);
    const inside = straggler && !narrow ? 60 * (1 - outside) : 0;
    return { x: room.x + room.w / 2 + (inside / 2) * s, y: foot - (narrow ? 384 : 360) * s, s, w: clamp(room.w / s - inside, 560, 1400) - (narrow ? 16 : 72), narrow, sky: narrow ? 0 : h / s - row };
  };
  return {
    sky: (f, here, room, dawn) => {
      const { x, y, s, narrow } = place(f, here, room);
      const rise = (from: number): number => (1 - settle(smooth(dawn, from, 1))) * (stage.hh * 2.1);
      paper.put(rose, 0, -stage.hh - 60 + rise(0), { c: INK.pink, z: 14 });
      paper.put(blush, x, y - 330 * s + rise(0.12), { c: INK.tissue, z: 16, s: narrow ? 0.8 : 1 });
      paper.put(sun, x + 30 * s, y + 190 * s + rise(0.24), { c: INK.straw, z: 18, s });
    },
    draw: (f, here, slide, room, dawn) => {
      const { hw, hh } = stage;
      const { s, w, y, narrow, sky, ...at } = place(f, here, room);
      const x = at.x + slide;
      // On a tall page a small hill would run down into the words on either side.
      const round = Math.max(s, stage.tall ? hw / 560 : 0);
      const R = PLANET * round;
      const t = still ? 0.4 : f.t;
      const [right, bottom] = [stage.words.x + stage.words.w, stage.words.y + stage.words.h];
      // Nothing grows or lies in the words, which are underneath on a tall page, and may come down to the hill on a wide one.
      const clear = (px: number, py: number): number =>
        stage.tall ? 1 - smooth(py, room.y + room.h, room.y + room.h + 34) : Math.max(smooth(px, right, right + 50), smooth(py - 90 * s, bottom, bottom + 30));
      const spin = -(still ? 0 : f.t) * 0.021;
      const places = seats(walkers.length, w, narrow);
      const two = places.some((p) => p.ridge);
      const ground = (ridge: number): number => (ridge ? -78 : 236);
      /** Pins a thing to a hill, which turns under everybody's feet. */
      const pinned = (ridge: number, seat: number, sink: number, arc: number, run: (px: number, py: number, turn: number) => void): void => {
        const a = ((((seat + spin * (ridge ? 0.7 : 1)) % arc) + arc) % arc) - arc / 2;
        run(x + Math.sin(a) * (R - sink * s), y + ground(ridge) * s + R - Math.cos(a) * (R - sink * s), a);
      };
      /** How large a hill is, so that it reaches down to the end of the page. */
      const spread = (top: number): number => Math.max(round, (hh - top) / 2800);
      const hill = (ridge: number): void => {
        const top = y + ground(ridge) * s;
        // On a wide page the words lie on the second hill, and nothing grows in those either.
        const grown = (px: number, py: number): number => clear(px, py) * (ridge && !stage.tall ? smooth(px, room.x - 8, room.x + 8) : 1);
        paper.put(planet, x, top, { c: ridge ? mix3(NIGHT.hills, INK.pink, dawn) : mix3(NIGHT.brow, INK.mint, dawn), z: ridge ? 8 : 12, s: spread(top) });
        const green = ridge ? mix3(INK.raspberry, INK.pink, 0.62) : INK.bottle;
        for (let i = 0; i < 26; i++) pinned(ridge, hash(i, 41 + ridge) * 0.9, 24 + hash(i, 42) * (narrow ? 130 : 250), 0.9, (px, py, turn) => paper.put(tuft, px, py, { c: mix3(green, ridge ? INK.pink : INK.leaf, hash(i, 43)), z: 13, on: 12, r: turn, s: s * (0.6 + hash(i, 44) * 0.7) * grown(px, py) }));
      };
      const crowd = (ridge: number): void => walkers.forEach((walker, i) => {
        const seat = places[i];
        if (!seat || seat.ridge !== ridge) return;
        const since = greeted[i] ?? -1;
        if (since >= 0) greeted[i] = since + (still ? 0 : f.dt);
        const wx = x + (seat.x + (i === walkers.length - 1 && !still ? Math.sin(f.t * 0.5) * 8 : 0)) * s;
        const wy = y + ground(ridge) * s + (seat.x * s) ** 2 / (2 * R);
        const size = seat.s * s;
        const high = 280 * size;
        const hot = here && stage.spot(`survivor-${i}`, fill(env.say.gravesGreet, { name: walker.name }), wx, wy - high / 2, Math.min(seat.w + 10, 150) * size, high, () => {
          greeted[i] = still && since > 0 ? 5 : still ? 0.8 : 0;
          sound.hit('tap');
          sound.note(TUNE[i] ?? 60);
        });
        walk(walker, i, wx, wy, size, seat, t, since, hot);
      });
      const follow = (px: number, py: number): void => {
        if (straggler) walk(straggler, walkers.length, x + px * s, y + py * s, 0.36 * s, { w: 200, h: 200, sign: 1 }, t, -1, false);
      };
      if (narrow && !two) {
        paper.put(planet, x - 120 * s, y + 208 * s, { c: mix3(NIGHT.hills, INK.pink, dawn), z: 6, s: s * 0.6 });
        follow(((places[0]?.x ?? 0) + (places[1]?.x ?? 0)) / 2, 214);
      }
      if (!narrow) {
        const [px, k] = [Math.max(-w / 2 - 62, (46 - hw - x) / s), spread(y + ground(0) * s) / s];
        follow(px, ground(0) + 4 + edgeAt(CREST, px / k) * k);
      }
      if (two) {
        hill(1);
        crowd(1);
      }
      hill(0);
      crowd(0);
      for (let i = 0; i < lots; i++) pinned(0, (i / lots) * 0.6, stage.tall ? 94 + hash(i, 52) * 26 : 104 + hash(i, 52) * 34, 0.6, (px, py, turn) => {
        const n = i % stones.length;
        const stone = stones[n];
        if (!stone || !graves[n] || Math.abs(px) > hw + 160) return;
        const lit = still ? 0 : 1 - smooth(f.bt, 1.2 + hash(i, 53) * 5, 1.7 + hash(i, 53) * 5);
        const k = 0.6 * s * clear(px, py);
        if (k <= 0) return;
        const flick = flicker(f.t, i + 3);
        const broad = wideOf(stone) * k;
        paper.push(px, py, turn);
        yard.stone(paper, stone, 0, 0, k, stoneInk(n), lit * 0.7, { dim: 0.24, dusk: INK.cornflower, blank: em * 0.6 * s * stage.view.k < LEGIBLE });
        yard.bouquet(paper, 50 * broad, 30 * broad, k * 0.72, INK[i % 2 ? 'white' : 'straw'], i * 3, 0.04);
        yard.candle(paper, -50 * broad, 28 * broad, k, i, lit, flick, 0.2, INK.lilac);
        yard.shine(paper, -50 * broad, 28 * broad, k, i, lit * flick);
        paper.pop();
      });
      if (two) follow(212, 358);
      // Where the sky is full of signs, she walks.
      if (here && (narrow ? two : sky < 130)) stage.goose(x - 214 * s, y + 352 * s, 116 * s, { flip: true, z: 30, on: 12 });
      else if (here) stage.goose(x + (narrow ? 150 : -w * 0.24) * s, y + (narrow ? -300 : 284 - row - sky / 2) * s + wobble(t * 0.8, 2) * 8 * s, 150 * s, { pose: 'fly', flip: true, z: 40, r: -0.08 });
    },
  };
};
