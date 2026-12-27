import { INK } from '../../ink.js';
import { fitted, set } from '../../lettering.js';
import { type Point, clamp, follow, hash, lerp, settle, smooth, span } from '../../math.js';
import type { Env } from '../../env.js';
import type { Thing } from '../../things/things.js';
import type { Frame, Stage } from '../../types.js';
import { Cake } from './cake.js';
import { Clerk } from './clerk.js';
import { type Place, type Room, type Touch, type Turn, aloft, limb, tools } from './common.js';
import type { Goal } from './moths.js';

/** The last picture: an office at night, a conveyor belt, and a cake that is about to be filed as something else. */

interface Order {
  readonly label: string;
  readonly candles?: number | undefined;
  readonly thing?: Thing | undefined;
}

/** From the top of the desk down to the belt. */
const DEEP = 404;
/** Where one label after the other goes, measured from the foot of the cake. None of them gets near a flame. */
const SPOTS = [[-26, -60, -0.09], [66, -88, 0.12], [-78, -98, 0.05], [20, -46, -0.2]] as const;
/** The printer on the desk, when nobody needs it. */
const READY: Point = [168, -10];
/** Seconds until a candle that was blown out lights itself again. They are that kind. */
const TRICK = 2.6;
/** Where the last moths sit down, measured from the middle of the desk. */
const PERCHES = [[-300, -196, 0.3], [-262, -120, -1.2], [18, -106, 0.12], [-150, -30, 0.7], [-214, -290, 2.2], [-352, -40, 1.8], [202, -262, -0.4], [96, -20, -0.9]] as const;
/** And how many more fly round the candles. */
const DRAWN = 17;

interface Job {
  readonly to: 'cake' | 'goose';
  /** Whether it has to look the thing up first. */
  readonly unsure: boolean;
  t: number;
  done: boolean;
}

export const openOffice = (stage: Stage, env: Env, { label, candles = 1, thing }: Order) => {
  const { atlas, paper, sound, still } = stage;
  const cake = new Cake(stage, candles, thing);
  const clerk = new Clerk(paper, atlas);
  const words = fitted(label, 292, 80, 74, { rows: 2 });
  const card = { w: words.w + 42, h: words.h + 20 };
  set(stage, words, 0, 0, { a: 0 });
  const many = cake.candles.length;

  let work = 0;
  let rest = 0;
  let sleep = 0;
  let job: Job | null = null;
  /** What it has put labels on so far. */
  let stuck = 0;
  let badge = false;
  /** How long a strip has come out of the printer, and how far the last one has dropped. */
  let tape = 0;
  let torn = 0;
  let fell = 0;
  const lit = new Float32Array(many).fill(1);
  const puff = new Float32Array(many).fill(1);
  const dark = new Float32Array(many);
  const swayed = new Float32Array(many);
  let wave: { readonly x: number; t: number } | null = null;
  let glowing = 1;
  let hot = false;

  const reset = (): void => {
    [work, rest, sleep, job, stuck, badge, tape, torn, fell, wave, glowing] = [0, 0, 0, null, 0, false, 0, 0, 0, null, 1];
    lit.fill(1);
    puff.fill(1);
    dark.fill(0);
  };

  const layout = ({ art, safe, hw, hh, tall, s, cx }: Room) => {
    const floor = tall ? art.y + art.h - 60 * s : Math.min(hh - 124, safe.y + safe.h + 10);
    const belt = floor + 6 * s;
    const hatch = { x: art.x + (tall ? -16 : 72 * s), w: 112 * s, h: 400 };
    const [from, stop] = [hatch.x - 220 * s, cx + (tall ? 26 : 30) * s];
    const x = lerp(from, stop, still ? 1 : 1 - (1 - span(work, 0.1, 1.25)) ** 3);
    return { belt, desk: belt - DEEP * s, hatch, x, shift: x - from, right: hw + 60 };
  };

  const snuff = (i: number): void => {
    if ((dark[i] ?? 0) > 0) return;
    dark[i] = TRICK + hash(i, 70) * 1.3 + i * 0.03;
    puff[i] = 0;
  };

  const blow = (x: number): void => {
    wave = { x, t: 0 };
    sound.hit('flutter');
  };

  const ask = (): void => {
    if (job) return;
    job = { to: 'cake', unsure: false, t: 0, done: false };
    rest = 0;
  };

  /** First the cake, then the goose, then nothing for a while. */
  const toil = (dt: number): void => {
    if (!job) {
      if (!stuck && work > 0.72) job = { to: 'cake', unsure: true, t: 0, done: false };
      else if (stuck && !badge && work > 3.6) job = { to: 'goose', unsure: false, t: 0, done: false };
      else rest += dt;
      return;
    }
    job.t += dt;
    if (!job.done && job.t >= hit(job)) {
      job.done = true;
      if (job.to === 'cake') stuck += 1;
      else badge = true;
      sound.hit(job.to === 'cake' ? 'stamp' : 'honk');
    }
    if (job.t > hit(job) + 0.62) [job, rest] = [null, 0];
  };

  /** When the label is on. */
  const hit = ({ unsure }: Job): number => (unsure ? 0.86 : 0.4);

  return {
    /** The clerk's wings reach high, and they have to stay clear of the page's buttons. */
    room: (room: Room): Room => ({ ...room, s: room.tall ? Math.min(room.s, (room.art.y + room.art.h - room.safe.y) / 815) : room.s }),

    /** Where the moon hangs, half hidden by the clerk. In a tall window it stays below the page's buttons. */
    moon: (room: Room): Place => {
      const { art, safe, tall, cx, s } = room;
      return { x: cx, y: Math.max(tall ? safe.y + 256 * s : art.y + 300 * s, layout(room).desk - 440 * s), s: 2.5 * s };
    },

    /** The pile of post on the left of the desk. */
    tray: (room: Room): Point => [room.cx - 292 * room.s, layout(room).desk - 190 * room.s],

    think: (f: Frame, room: Room, { come, now }: Turn): void => {
      if (come <= 0) {
        reset();
        return;
      }
      if (now && f.beat >= 0) work += f.dt;
      if (still && !stuck) [stuck, badge, rest, sleep, tape] = [1, true, 9, 1, 300];
      toil(f.dt);
      const tired = rest > 2.4;
      sleep = clamp(sleep + f.dt / (tired ? (still ? 0.01 : 3.6) : -0.35));
      if (sleep >= 1) tape = Math.min(350, tape + f.dt * 34);
      else if (tape > 0 && !tired) [torn, fell, tape] = [tape, 0.001, 0];
      if (fell > 0) fell = fell > 1 ? 0 : fell + f.dt / 0.8;

      // Whatever passes the flames makes a wind.
      const { belt, x } = layout(room);
      const { pointer: p } = f;
      const { s } = room;
      const [px, py] = [(p.x - x) / s, (p.y - belt) / s];
      const quick = Math.hypot(p.vx, p.vy) > 1100;
      if (wave) {
        wave.t += f.dt;
        if (wave.t > 0.8) wave = null;
      }
      let sum = 0;
      for (let i = 0; i < many; i++) {
        const [wx, wy] = cake.wick(i);
        const d = p.here && now ? Math.hypot(px - wx, py - wy + 20) : 1e3;
        if (d < 46 && (p.down || quick)) {
          if (!dark[i]) sound.hit('flutter');
          snuff(i);
        }
        if (wave && Math.abs(wx - wave.x) < wave.t * 640) snuff(i);
        const left = Math.max(0, (dark[i] ?? 0) - (p.down && d < 200 ? 0 : f.dt));
        dark[i] = left;
        lit[i] = follow(lit[i] ?? 0, left > 0 ? 0 : 1, left > 0 ? 34 : 7, f.dt);
        if ((lit[i] ?? 0) < 0.02 && left > 0) lit[i] = 0;
        puff[i] = Math.min(1, (puff[i] ?? 1) + f.dt / 2.2);
        swayed[i] = follow(swayed[i] ?? 0, d < 150 ? clamp((wx - px) / 60 + p.vx / 700, -1.1, 1.1) * (1 - d / 150) : 0, 12, f.dt);
        sum += lit[i] ?? 0;
      }
      glowing = sum / many;
    },

    /** Round the moon while there is work, then to the candles, and back to the moon when they go out. */
    goal: (i: number, to: Goal, f: Frame, room: Room, moon: Place): void => {
      const { cx, s, hh, safe, tall } = room;
      const { desk, belt, x } = layout(room);
      const night = smooth(sleep, 0.2, 0.9);
      const perch = PERCHES[i];
      const nth = i - PERCHES.length;
      if (nth >= DRAWN) {
        [to.x, to.y, to.size] = [...aloft(room, stage, i), 40 * s];
        return;
      }
      to.size = 48 * s * (0.8 + hash(i, 15) * 0.6);
      const a = i * 1.7 + (still ? 0 : f.t * (0.35 + hash(i, 19) * 0.2));
      const high = night * (perch ? 1 : glowing);
      const rx = cx + Math.cos(a) * (150 + (i % 11) * 15) * s;
      const sky = Math.max(moon.y - 196 * s, tall ? safe.y + 84 * s : -1e4) + Math.sin(a * 1.3) * 62 * s;
      // Under the page's own buttons, and never behind them.
      const ry = rx > tools(room, stage) ? Math.max(sky, 126 / stage.view.k - hh) : sky;
      const r = Math.cos(a) * 0.9;
      if (perch) {
        [to.x, to.y, to.r, to.calm] = [lerp(rx, cx + perch[0] * s, high), lerp(ry, desk + perch[1] * s, high), lerp(r, perch[2], high), night];
        return;
      }
      // The dark ones sit down on the bright rim of the moon.
      const rim = -Math.PI * (0.08 + (0.84 * (nth + 0.5)) / DRAWN);
      const far = moon.s * 100 * (0.94 + hash(i, 13) * 0.12);
      const dusk = night * (1 - glowing);
      const b = i * 2.4 + (still ? 0 : f.t * (1 + hash(i, 19) * 0.9) * (i % 2 ? 1 : -1));
      const wide = 150 + hash(i, 14) * 170;
      const [ox, oy] = [x + Math.cos(b) * wide * s, belt + (cake.level + Math.sin(b) * (56 + wide * 0.12) + Math.sin(b * 2.3 + i) * 18) * s];
      to.x = lerp(lerp(rx, moon.x + Math.cos(rim) * far, dusk), ox, high);
      to.y = lerp(lerp(ry, moon.y + Math.sin(rim) * far, dusk), oy, high);
      to.r = lerp(lerp(r, rim - Math.PI / 2, dusk), b * (i % 2 ? 1 : -1) + Math.PI, high);
      to.calm = dusk;
      if (high > 0.5) {
        to.depth = Math.sin(b) < 0 ? 'behind' : 'before';
        to.size *= 1 + Math.sin(b) * 0.2;
      }
      if (nth > 8) to.size *= Math.max(night, 0.01);
      to.rate = high > 0.5 ? 3 : 1.6;
    },

    /** `moths` draws those that are behind the cake just now. */
    draw: (f: Frame, room: Room, { come }: Turn, moon: Place, moths: () => void): void => {
      if (come <= 0) return;
      const { art, s, cx, hw, hh, tall } = room;
      const { belt, desk, hatch, x, shift, right } = layout(room);
      const t = still ? 0 : f.t;
      const asleep = smooth(sleep);
      const rise = (1 - settle(come)) * hh * 1.3;
      const at = job ? hit(job) : 0;
      const reach = job ? smooth(job.t, at - 0.32, at) * (1 - smooth(job.t, at + 0.14, at + 0.56)) : 0;
      const looking = job?.unsure ? smooth(job.t, 0, 0.16) * (1 - smooth(job.t, 0.5, 0.62)) : 0;
      const folder = job?.unsure ? smooth(job.t, 0, 0.22) * (1 - smooth(job.t, 1.2, 1.46)) : 0;
      const [sx, sy, sr] = SPOTS[(stuck - (job?.done ? 1 : 0)) % SPOTS.length] ?? SPOTS[0];
      const bird: Place = { x: cx + 306 * s, y: desk - 92 * s, s };
      const target: Point = job?.to === 'goose' ? [312, -138] : [(x - cx) / s + sx, DEEP + sy - card.h * 0.3];
      const hand: Point = [lerp(lerp(READY[0], target[0], reach), 170, asleep), lerp(READY[1], target[1], reach) - Math.sin(reach * Math.PI) * 30];
      const turned = lerp(lerp(0.14, sr, reach), 0.3, asleep);
      const gaze = lerp(lerp(0.7 * smooth(work, 0.2, 0.8), -1, looking), job?.to === 'goose' ? 0.1 : 1, reach);

      paper.push(0, rise);
      clerk.draw(cx, desk, s, { gaze, sleep: asleep, t, z: 8 });
      if (asleep > 0) for (const m of [-1, 1]) limb(paper, cx + 120 * m * s, desk - 8 * s, cx + 40 * m * s, desk - lerp(-30, 14, asleep) * s, 26 * s, { c: INK.aubergine, z: 18 });
      const slab = art.w + (tall ? 200 : 34);
      const mid = tall ? 0 : (art.x - 6 + hw + 34) / 2;
      paper.rect(mid, desk + hh, slab, hh * 2, { c: INK.night, z: 14, off: 3, seed: 2 });
      pile(-1, 9, 168, cx, desk, s);
      pile(1, 5, 160, cx, desk, s);
      paper.rect(mid, desk + 12 * s, slab + 26, 34 * s, { c: INK.lilac, z: 30, on: 10, off: 3, seed: 8 });
      drawFolder(cx - 132 * s, desk - 6 * s, s, folder);
      stage.goose(bird.x, bird.y, 186 * s, { z: 31, on: 20 });
      if (badge) tag(bird.x + 12 * s, bird.y - 68 * s, 0.13, Math.min(0.5, 112 / card.w) * s, 34, 33, 9);
      if (tape > 0) strip(cx + 226 * s, desk - 2 * s, s, tape, 0);
      if (fell > 0) strip(cx + 226 * s, desk - 2 * s, s, torn, fell * fell * 900);
      if (asleep > 0) clerk.reach(cx, desk, s, hand, turned, tape / 60, lerp(28, 24, asleep));
      // The light goes, except for the candles, and when those go as well there is still the moon.
      const gloom = smooth(sleep, 0.25, 1);
      // In a tall window the page's own words begin right above the wings, and nothing falls on those.
      paper.glow(cx, desk - (tall ? 40 : 90) * s, (tall ? 500 : 760) * s, INK.night, gloom * lerp(0.8, 0.7, glowing), 1);
      paper.glow(moon.x, moon.y - (tall ? 30 : 120) * s, (tall ? 300 : 330) * s, INK.lilac, gloom * (1 - glowing) * 0.4);

      for (let i = 0; i < 4; i++) clerk.roll(lerp(hatch.x + 60 * s, right - 60 * s, (i + hash(i, 40) * 0.3) / 3.2), belt + 44 * s, s, shift / (39 * s));
      paper.rect((hatch.x + right) / 2, belt + 10 * s, right - hatch.x, 26 * s, { c: INK.aubergine, z: 24, off: 2 });
      const gap = 92 * s;
      for (let px = hatch.x + (((shift % gap) + gap) % gap); px < right; px += gap) paper.rect(px, belt + 10 * s, 14 * s, 27 * s, { c: INK.pink, z: 24.5, on: 24, off: 1, r: 0.2 });

      moths();
      const flicker = still ? 1 : 0.9 + hash(Math.floor(t * 12), 7) * 0.2;
      const middle = belt - 344 * s;
      paper.glow(x, middle, lerp(230, 540, asleep) * s, INK.marigold, glowing * flicker * lerp(0.26, 0.5, asleep) * smooth(x - hatch.x, 40 * s, 300 * s));
      paper.clip(hatch.x, -hh, hw * 2, hh * 2);
      paper.push(x, belt, hot ? -0.012 : 0, s);
      cake.draw(t, 5 + (hot ? 8 : 0), (i) => lit[i] ?? 0, (i) => (still ? ((dark[i] ?? 0) > 0 ? 0.3 : 1) : puff[i] ?? 1), (i) => swayed[i] ?? 0);
      for (let i = Math.max(0, stuck - SPOTS.length); i < stuck; i++) {
        const [lx, ly, r] = SPOTS[i % SPOTS.length] ?? SPOTS[0];
        tag(lx, ly, r + (i >= SPOTS.length ? (hash(i, 8) - 0.5) * 0.14 : 0), 1, 26 + (i % 7) * 2, 20, i);
      }
      paper.pop();
      if (asleep <= 0) clerk.reach(cx, desk, s, hand, turned, job ? job.t : 0, 34);
      paper.glow(x, belt - 150 * s, 470 * s, INK.night, gloom * (1 - glowing) * 0.72, 1);
      const step = Math.ceil(many / 7);
      for (let i = 0; i < many; i += step) {
        const [wx, wy] = cake.wick(i);
        paper.glow(x + wx * s, belt + (wy - 18) * s, 90 * s, INK.straw, (lit[i] ?? 0) * flicker * lerp(0.34, 0.16, span(many, 1, 7)));
      }
      paper.clip();
      drawHatch(hatch, belt, s, x);
      paper.pop();
    },

    buttons: (room: Room, touch: Touch): void => {
      const { cx, s } = room;
      const { belt, desk, x } = layout(room);
      hot = stage.spot('dreams-cake', env.say.dreamsBlow, x, belt - 200 * s, 380 * s, 370 * s, touch.key(() => blow(0)));
      stage.spot('dreams-clerk', env.say.dreamsLabel, cx, desk - 150 * s, 260 * s, 280 * s, touch.key(ask));
    },

    grab: (room: Room, x: number, y: number): boolean => {
      const { belt, x: at } = layout(room);
      return Math.abs(x - at) < 210 * room.s && y > belt - 430 * room.s && y < belt - 200 * room.s;
    },

    tap: (room: Room, x: number, y: number): boolean => {
      const { cx, s } = room;
      const { belt, desk, x: at } = layout(room);
      if (Math.abs(x - at) < 220 * s && y > belt - 390 * s && y < belt) blow((x - at) / s);
      else if (Math.abs(x - cx) < 240 * s && y > desk - 330 * s && y < desk + 30 * s) ask();
      else return false;
      return true;
    },
  };

  /** The label itself, wherever it has been stuck. */
  function tag(x: number, y: number, r: number, size: number, z: number, on: number, seed: number): void {
    paper.push(x, y, r, size);
    paper.rect(0, 0, card.w, card.h, { c: INK.marigold, z, on, off: 3, seed });
    set(stage, words, 0, 0, { c: INK.aubergine, z: z + 1, shade: 0 });
    paper.pop();
  }

  /** The same label again and again, for as long as somebody lies on the button. */
  function strip(x: number, y: number, s: number, long: number, drop: number): void {
    const k = 50 / card.h;
    const each = card.w * k + 3;
    paper.clip(x - 60 * s, y, 120 * s, 3000);
    paper.push(x, y + drop * s, 0, s);
    for (let j = 0; j * each < long; j++) tag(Math.sin(j) * 1.5, long - (j + 0.5) * each, Math.PI / 2, k, 32, 14, j + 3);
    paper.pop();
    paper.clip();
  }

  function drawFolder(x: number, y: number, s: number, up: number): void {
    paper.push(x, y, -0.03, s);
    paper.rect(0, -5, 150, 12, { c: INK.straw, z: 34, on: 30, off: 2 });
    if (up > 0) {
      paper.rect(0, -8 - 52 * up, 142, 104 * up, { c: INK.straw, z: 32, on: 14, off: 2, seed: 3 });
      paper.rect(4, -8 - 50 * up, 118, 84 * up, { c: INK.white, c2: INK.lilac, pattern: 'ruled', repeat: 19, z: 33, on: 32, off: 2, seed: 4 });
    }
    paper.pop();
  }

  function pile(side: number, count: number, w: number, cx: number, desk: number, s: number): void {
    const inks = ['snow', 'pink', 'straw', 'sky', 'lilac', 'snow', 'tissue'] as const;
    let y = desk - 4 * s;
    for (let i = 0; i < count; i++) {
      const n = i + (side > 0 ? 40 : 0);
      const h = (12 + hash(n, 50) * 16) * s;
      const x = cx + (side * 292 + (hash(n, 51) - 0.5) * 34) * s;
      y -= h * 0.96;
      const ink = INK[inks[Math.floor(hash(n, 52) * inks.length)] ?? 'snow'];
      const r = (hash(n, 53) - 0.5) * 0.07;
      paper.rect(x + (hash(n, 54) - 0.5) * w * 0.7 * s, y + h * 0.1, 44 * s, h * 1.5, { c: ink, z: 16, on: 12, r, off: 1, seed: n });
      paper.rect(x, y + h / 2, w * (0.86 + hash(n, 55) * 0.26) * s, h, { c: ink, z: 17 + i * 0.3, on: 13, r, off: 1.6, seed: n });
    }
  }

  /** Where the cakes come from. Strips of a curtain hang behind the frame. */
  function drawHatch({ x, w, h }: { readonly x: number; readonly w: number; readonly h: number }, belt: number, s: number, cakeAt: number): void {
    paper.push(x, belt + 24 * s, 0, s);
    const pushed = smooth(1 - Math.abs(cakeAt - x - w) / (300 * s));
    for (let i = 3; i >= 0; i--) paper.rect(w / s / 2 + 4 + i * 21 + pushed * (3 + i * 5), -h / 2 + 6 + i * 3 - pushed * 6, 23, h - 40 - (i % 2) * 12, { c: INK[i % 2 ? 'pink' : 'snow'], z: 24 + i, on: 14, off: 3, seed: i + 2, r: -pushed * (0.04 + i * 0.035) });
    paper.rect(0, -h / 2, w / s, h, { c: INK.lilac, z: 30, on: 14, off: 5, seed: 5 });
    paper.rect(-4, -h + 14, w / s + 18, 38, { c: INK.snow, z: 33, on: 30, off: 4, seed: 7 });
    paper.pop();
  }
};
