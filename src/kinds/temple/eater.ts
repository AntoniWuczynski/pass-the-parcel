import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { set, wide } from '../../lettering.js';
import { clamp, follow, hash, leave, lerp, mix3, settle, smooth, span } from '../../math.js';
import type { Look } from '../../paper.js';
import { edge } from '../../things/grounds.js';
import { Things } from '../../things/things.js';
import type { Room } from '../../turning.js';
import type { Frame, Stage } from '../../types.js';
import { fitted } from '../../signs.js';
import { Bust } from './bust.js';
import { Coins, LIT, Leaves, SHADE, one, twos } from './marble.js';
import type { Picture } from './picture.js';

type Eater = Extract<Extract<Chapter, { readonly kind: 'temple' }>['pages'][number], { readonly view: 'eater' }>;

/** More than this and nobody could count them anyway. */
const MOST = 60;
/** What is in the jar when nobody said how much there was. */
const SOME = 14;
/** Seconds from the jar to the mouth. */
const FLIGHT = 0.7;
/** The inside of the jar. */
const [WIDE, DEEP] = [128, 222];

/** Lies on the ledge, there for the taking. */
interface Loose {
  /** Place on the ledge, 0 to 1. */
  readonly home: number;
  mode: 'lying' | 'held' | 'back' | 'flying' | 'eaten';
  since: number;
  x: number;
  y: number;
}

/** How large they can be for all of them to go into the jar, and where each one lies, the lowest first. `w` and `h` are 1 or less, and one of them is 1. */
const pack = (n: number, w: number, h: number): { readonly size: number; readonly at: readonly (readonly [number, number])[] } => {
  for (let size = 88; ; size *= 0.96) {
    const [a, b] = [w * size, h * size];
    const across = Math.floor((WIDE - a) / (0.76 * a)) + 1;
    const rows = Math.ceil(n / across);
    if (rows * 0.6 * b + 0.4 * b > DEEP && size > 9) continue;
    const step = across > 1 ? (WIDE - a) / (across - 1) : 0;
    const side = (WIDE - a) / 2;
    return {
      size,
      at: Array.from({ length: n }, (_, i) => {
        const row = Math.floor(i / across);
        const many = Math.min(across, n - row * across);
        // The last row is spread out.
        const x = many < across ? ((i % across) - (many - 1) / 2) * step : -side + (i % across) * step;
        return [clamp(x + (hash(i, 2) - 0.5) * a * 0.24, -side, side), -b / 2 - 5 - row * 0.6 * b - hash(i, 4) * b * 0.08] as const;
      }),
    };
  }
};

export const eater = (stage: Stage, env: Env, { jar: name, n, thing }: Eater): Picture => {
  const { atlas, paper, still } = stage;
  const bust = new Bust(atlas, new Leaves(atlas));
  const coins = new Coins(atlas);
  const things = new Things(atlas, 130);
  const box = thing && Things.box(thing);
  const card = thing && edge(thing, 'cornflower', 'white');
  const jar = one(atlas, '-52,-300 52,-300 50,-272 74,-246 74,-8 64,0 -64,0 -74,-8 -74,-246 -50,-272', 240);
  const glint = one(atlas, '-58,-236 -40,-248 -44,-30 -58,-22', 120);
  const rim = one(atlas, '-60,-6 60,-6 56,8 -56,8', 60);

  const all = Math.min(n ?? SOME, MOST);
  const purse = [0.07, 0.17, 0.29, 0.38].slice(0, all < 6 ? 0 : all < 12 ? 2 : 4).map((home): Loose => ({ home, mode: 'lying', since: 0, x: 0, y: 0 }));
  const longest = box ? Math.max(box.w, box.h) : 1;
  /** One of them, measured by its longer side. */
  const [broad, high] = box ? [box.w / longest, box.h / longest] : [1, 1];
  const { size, at: places } = pack(all - purse.length, broad, high);
  /** When something from the jar is bitten, in seconds. Faster and faster. */
  let last = 2.4;
  const bites = places.map((_, i) => (last += i ? Math.max(0.09, 1.1 * 0.82 ** (i - 1)) : 0));

  let clock = 0;
  let filled = 0;
  let was = false;
  /** Where the clock stands while nothing may move. */
  let stopped = 0;
  let fed: number[] = [];
  let held = -1;
  let pulled = 0;
  let gaze: readonly [number, number] = [0.6, 0.6];
  /** How far the mouth has opened for what somebody holds in front of it. */
  let lured = 0;

  /** One of whatever it eats, `long` along its longer side. */
  const morsel = (x: number, y: number, long: number, look: Look): void => {
    if (!thing || !box) {
      coins.put(paper, x, y, long / 2, look);
      return;
    }
    const k = long / longest;
    paper.push(x, y, look.r ?? 0);
    things.draw(paper, thing, -(box.x + box.w / 2) * k, -(box.y + box.h / 2) * k, k * 200, { z: look.z ?? 6, on: look.on ?? 0, edge: card });
    paper.pop();
  };

  const plan = ({ art, safe }: Room) => {
    const { tall, hh, hw } = stage;
    const right = art.x + art.w;
    // In a low strip there is only room for the part of the face that eats.
    if (safe.h < 330) {
      const ledge = art.y + art.h - 26;
      const s = (ledge + hh - 8) / 535;
      const glass = (ledge - safe.y - 14) / 304;
      const jar = right - 130 * glass - 26;
      return { x: art.x + 300 * s, y: ledge - 330 * s, s, ledge, long: 44, glass, jar, goose: { x: right - 14, y: ledge, high: 52 }, low: true, top: safe.y + 14 };
    }
    const ledge = tall ? art.y + art.h - 66 : Math.min(372, safe.y + safe.h - 14);
    const left = art.x + art.w * 0.4;
    // However much room there is above it, it is no profile without the tip of the nose.
    const s = Math.min((ledge + hh) / 1013, tall ? (hw - 24 - left) / 427 : art.w / 790);
    const x = tall ? left : art.x + Math.max(art.w * 0.355, 330 * s);
    // A larger jar if there is a lot to go into it.
    const glass = (tall ? s * 0.86 : 1) * lerp(1, 1.22, span(all, 16, 50));
    const jar = right - (tall ? 62 : 78) * glass;
    return { x, y: ledge - 581 * s, s, ledge, long: tall ? 74 : 94, glass, jar, goose: { x: jar + 16 * glass, y: ledge - 303 * glass, high: Math.max(66, 98 * glass) }, low: false, top: safe.y };
  };
  type Plan = ReturnType<typeof plan>;
  const mouthAt = (p: Plan): readonly [number, number] => [p.x + 226 * p.s, p.y + 186 * p.s];

  const feed = (one: Loose): void => {
    one.mode = still ? 'eaten' : 'flying';
    one.since = clock;
    fed.push(clock + FLIGHT);
    stage.sound.hit('click');
  };
  const fill = (now: number): void => {
    [filled, stopped, held, fed] = [now, 0, -1, []];
    for (const one of purse) one.mode = 'lying';
  };
  const refill = (now: number): void => {
    fill(now);
    stage.sound.hit('tap');
  };

  const bite = (): void => {
    const next = purse.find((one) => one.mode === 'lying');
    if (next) feed(next);
    else if (still && stopped < bites.length) stopped = Math.min(bites.length, stopped + Math.ceil(bites.length / 6));
    else if (clock > last) refill(clock + filled);
  };

  const chewing = () => {
    let before = -9;
    let next = 1e3;
    for (const list of [bites, fed])
      for (const at of list) {
        if (at <= clock) before = Math.max(before, at);
        else next = Math.min(next, at);
      }
    const since = clock - before;
    const waiting = clock > last + 1.5 ? smooth(since, 1.35, 1.7) : 0;
    const open = Math.max(waiting * (0.93 + 0.07 * Math.sin(twos(clock) * 2)), 1 - clamp(since / 0.1), smooth(next - clock, 0.3, 0.02), lured);
    const busy = since > 0.1 && since < 0.7;
    return { open: still ? 1 : Math.max(open, busy ? 0.05 + 0.05 * Math.sin(twos(since) * 26) : 0), chew: busy ? Math.sin(twos(since) * 19) * 7 : 0, gulp: clock > last && since > 0.75 && since < 1.3 ? (since - 0.75) / 0.55 : -1 };
  };

  /** Out to the right of the nose, then straight in. */
  const arc = (fx: number, fy: number, t: number, p: Plan): readonly [number, number] => {
    const [tx, ty] = mouthAt(p);
    const [cx, cy] = [Math.min(p.x + 640 * p.s, stage.hw - 45), Math.max(p.y + 60 * p.s, p.top + p.long / 2)];
    const u = 1 - t;
    return [u * u * fx + 2 * u * t * cx + t * t * tx, u * u * fy + 2 * u * t * cy + t * t * ty];
  };

  const sign = (p: Plan, y: number): void => {
    const number = n === undefined ? '' : env.number(n);
    if (!number && !name) return;
    const least = 14.6 / stage.view.k;
    const { art, tall } = stage;
    const [large, small] = p.low ? [34, least] : [92 * p.glass, Math.max(30 * p.glass, least)];
    const right = p.jar - 74 * p.glass - (tall ? 6 : 18);
    // As wide as its words, but it leaves room for what lies on the ledge, or for the chin.
    const free = right - (p.low ? p.x + 420 * p.s + 8 : art.x + art.w * (purse.length ? 0.4 : 0.2) + p.long / 2);
    const natural = Math.max(wide(number) * large, name ? wide(name) * (number ? small : large * 0.5) : 0) + 28;
    const w = clamp(natural, Math.min(free, 150 * p.glass), free);
    const big = fitted(number || name || '', w - 26, large * (number ? 1.2 : 2.2), large * (number ? 1 : 0.5));
    const words = number && name ? fitted(name, w - 26, least * (p.low ? 2.5 : 3.4), small) : null;
    const h = big.h + (words ? words.h + 4 : 0) + (p.low ? 10 : 24);
    // Under the buttons there may be less room than that.
    const k = p.low ? Math.min(1, (p.ledge - p.top) / h) : 1;
    paper.push(right - (w * k) / 2, y - (h * k) / 2, -0.03, k);
    paper.rect(0, 0, w, h, { c: INK.poppy, z: 40, on: 24, off: 2.5 });
    const inset = (h - big.h - (words ? words.h + 4 : 0)) / 2;
    set(stage, big, 0, -h / 2 + inset + big.h / 2, { c: INK.white, z: 41, on: 40 });
    if (words) set(stage, words, 0, h / 2 - inset - words.h / 2, { c: INK.white, z: 41, on: 40 });
    paper.pop();
  };

  const vessel = (p: Plan, y: number): void => {
    const g = p.glass;
    paper.push(p.jar, y, 0, g);
    paper.put(jar, 0, 0, { c: mix3(INK.sky, INK.cornflower, 0.55), z: 22, a: 0.8 });
    places.forEach(([x, h], i) => {
      // The last one in is the first one out.
      if (clock >= (bites[places.length - 1 - i] ?? 0) - FLIGHT) return;
      const fell = still ? 1 : settle((clock - i * 0.012) / 0.45);
      morsel(x, h - (1 - fell) * 260, size, { z: 23 + (i % 7) * 0.3, on: 22, r: (hash(i, 6) - 0.5) * (thing ? 0.5 : 6) });
    });
    paper.put(jar, 0, 0, { c: INK.sky, z: 27, on: 27, shade: 0, a: 0.24 });
    paper.put(glint, 0, 0, { c: LIT, z: 28, shade: 0, a: 0.75 });
    paper.put(rim, 0, -298, { c: SHADE, z: 28, on: 24 });
    paper.pop();
  };

  const ledge = (f: Frame, p: Plan, y: number, live: boolean): void => {
    const { pointer } = f;
    const { art } = stage;
    const reach = p.long / 2;
    purse.forEach((one, i) => {
      const x = art.x + art.w * one.home * (p.low ? 0.6 : 1);
      const rest = p.ledge - high * reach + 3;
      if (one.mode === 'flying' && clock - one.since > FLIGHT + 0.08) one.mode = 'eaten';
      if (one.mode === 'flying' || one.mode === 'eaten') return;
      if (one.mode === 'held') [one.x, one.y] = [pointer.x, pointer.y];
      else if (one.mode === 'back') {
        [one.x, one.y] = [follow(one.x, x, 9, f.dt), follow(one.y, rest, 12, f.dt)];
        if (Math.hypot(one.x - x, one.y - rest) < 2) one.mode = 'lying';
      } else [one.x, one.y] = [x, rest];
      const hot = one.mode === 'held' || (live && pointer.here && Math.hypot(pointer.x - one.x, pointer.y - one.y) < reach);
      morsel(one.x, one.y + y - p.ledge - (hot ? 6 : 0), p.long, { z: one.mode === 'held' ? 70 : hot ? 52 : 34, on: 20, r: (hash(i, 8) - 0.5) * (thing ? 0.14 : 2) + (one.x - x) / (reach * 3) });
    });
    if (held >= 0 && !pointer.down) {
      const one = purse[held];
      held = -1;
      if (one?.mode === 'held') {
        const [mx, my] = mouthAt(p);
        if (Math.hypot(one.x - mx, one.y - my) < Math.max(190 * p.s, 60)) {
          one.mode = 'eaten';
          lured = 0;
          fed.push(clock);
          stage.sound.hit('click');
        } else one.mode = 'back';
      }
    }
  };

  return {
    draw: (f, { room, here, gone, up }) => {
      const { hw, hh, art, tall } = stage;
      const p = plan(room);
      if (up) {
        if (!was) fill(0);
        const then = clock;
        // Held still, the next one is on its way.
        clock = still ? (bites[stopped] ?? last + 9) - FLIGHT * 0.24 : f.bt - filled;
        if (!still && clock - then < 1 && bites.some((at) => then < at && clock >= at)) stage.sound.hit('tap', 0.7);
      }
      was = up;
      const fall = (leave(gone * 1.6) + (1 - settle(span(here, 0, 0.75)))) * hh * 1.7;
      const { pointer } = f;
      const look = pointer.here ? Math.atan2(pointer.y - (p.y - 128 * p.s), pointer.x - (p.x + 252 * p.s)) : 0.7;
      gaze = [follow(gaze[0], Math.cos(look), 7, f.dt), follow(gaze[1], Math.sin(look), 7, f.dt)];

      const bait = purse[held];
      const [mx, my] = mouthAt(p);
      lured = follow(lured, bait ? smooth(Math.hypot(bait.x - mx, bait.y - my), 360 * p.s, 150 * p.s) : 0, 12, f.dt);

      const y = p.ledge + fall;
      const inside = (): void => {
        const at = (fx: number, fy: number, t: number, long: number, i: number): void => {
          const [x, ay] = arc(fx, fy, t, p);
          morsel((x - p.x) / p.s, (ay - p.y) / p.s, long / p.s, { z: 16 + Math.sin(t * Math.PI) * 60, on: 12, r: thing ? twos(t) * 2 : i + twos(t) * 5, ry: still ? 0.5 : Math.sin(t * Math.PI) * (1.2 + hash(i)) * 2 });
        };
        bites.forEach((bite, i) => {
          const t = 1 - (bite - clock) / FLIGHT;
          if (t > 0 && clock < bite + 0.08) at(p.jar, p.ledge - 280 * p.glass, clamp(t), Math.max(size * p.glass, p.long * 0.9), i);
        });
        purse.forEach((one, i) => {
          if (one.mode === 'flying') at(one.x, one.y, clamp((clock - one.since) / FLIGHT), p.long, i + 20);
        });
      };
      if (p.low) paper.clip(-hw, -hh, hw * 2, y + 20 + hh);
      bust.draw(paper, p.x, p.y + fall, p.s, { ...chewing(), gaze, fall: p.low ? 1 : leave(gone * 1.5), inside });
      paper.clip();

      const left = tall ? -hw - 20 : art.x - 34;
      const bottom = tall ? art.y + art.h + 8 : hh + 30;
      const mid = (left + hw + 30) / 2;
      const length = hw + 30 - left;
      paper.rect(mid, (p.ledge + bottom) / 2 + fall, length, bottom - p.ledge, { c: SHADE, z: 20, off: 3 });
      paper.rect(mid, y + 12, length + 16, 26, { c: LIT, z: 28, on: 20, off: 2.5 });
      vessel(p, y);
      sign(p, y);
      if (up) stage.goose(p.goose.x, p.goose.y + fall, p.goose.high, { z: 32, on: 4 });
      ledge(f, p, y, up);

      if (!up) return;
      stage.spot('mouth', env.say.templeFeed, mx - 26 * p.s, my, 300 * p.s, Math.max(190 * p.s, 100), bite);
      stage.spot('jar', env.say.templeJar, p.jar, y - 140 * p.glass, 150 * p.glass, 250 * p.glass, () => refill(f.bt));
    },
    grab: (x, y) => {
      const reach = Math.max(stage.tall ? 34 : 44, 24 / stage.view.k);
      held = purse.findIndex((one) => (one.mode === 'lying' || one.mode === 'back') && Math.hypot(one.x - x, one.y - y) < reach);
      const one = purse[held];
      if (!one) return false;
      one.mode = 'held';
      pulled = clock;
      return true;
    },
    tap: (x, y) => {
      const one = purse[held];
      if (one && clock - pulled <= 2) {
        held = -1;
        one.mode = 'back';
        feed(one);
        return true;
      }
      // The whole head is hungry.
      const p = plan(stage);
      const [hx, hy] = [(x - p.x) / p.s, (y - p.y) / p.s];
      if (hx < -300 || hx > 400 || hy < -440 || hy > 290) return false;
      bite();
      return true;
    },
    left: () => {
      was = false;
    },
  };
};
