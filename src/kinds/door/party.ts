import { INK } from '../../ink.js';
import { type RGB, TAU, follow, hash, lerp, mix3, settle, smooth, span } from '../../math.js';
import type { Paper } from '../../paper.js';
import { type Crew, HANDOVER, type Now, touch, twos } from './house.js';
import { DOOR, type Parts } from './parts.js';

/** The door is open and the light is on. */

/** The mirror ball. All the light that flies about comes from here. */
const BALL = { x: 236, y: -620, r: 72 } as const;
const MIRRORS: readonly RGB[] = [INK.white, INK.sky, INK.pink, INK.lilac, INK.white, INK.mint];
const LIGHTS: readonly RGB[] = [INK.pink, INK.sky, INK.straw, INK.mint, INK.poppy, INK.lilac, INK.white];
const TRIM = INK.pink;

/** Tiles of mirror on a ball, turning. */
const drawBall = (paper: Paper, p: Parts, y: number, r: number, t: number): void => {
  paper.put(p.wheel, BALL.x, y, { c: INK.aubergine, z: 26, s: r / 62 });
  for (let j = 0; j < 7; j++) {
    const lat = ((j - 3) / 7.6) * Math.PI;
    const n = Math.max(3, Math.round(Math.cos(lat) * 14));
    for (let i = 0; i < n; i++) {
      const lon = (((i / n + t * 0.06) % 1) - 0.5) * Math.PI;
      const w = (Math.cos(lat) * Math.cos(lon) * r * Math.PI) / n;
      paper.rect(BALL.x + Math.sin(lon) * Math.cos(lat) * r * 0.94, y + Math.sin(lat) * r * 0.94, w * 0.86, r * 0.35 * Math.cos(lat * 0.7), { c: MIRRORS[Math.floor(hash(j * 17 + i, 3) * 6)] ?? INK.white, z: 28, on: 26, off: 1.2, seed: j * 9 + i });
    }
  }
};

/** What a mirror ball throws: rings of small squares, all turning together. None of it lands on the words. */
const drawSquares = (paper: Paper, t: number, every: number, near: number, reach: number, a: number, z: number, { room, edges }: Now): void => {
  const [left, bottom] = [room.x > edges.left + 60 ? room.x - 20 : edges.left - 100, room.y + room.h + 40];
  for (let ring = 0; ring * 104 < reach; ring++) {
    const far = near + ring * 104;
    for (let i = 0; i < 26; i++) {
      const n = ring * 26 + i;
      if (hash(n, every) > (every > 1 ? 0.2 : 0.62)) continue;
      const angle = ((i + (ring % 2) / 2) / 26) * TAU + t * 0.09;
      const [x, y] = [BALL.x + Math.cos(angle) * far, BALL.y + Math.sin(angle) * far];
      const size = 15 + far * 0.03;
      paper.rect(x, y, size * 0.8, size * 1.1, { c: LIGHTS[Math.floor(hash(n, 8) * LIGHTS.length)], z, shade: 0, a: a * smooth(x, left, left + 80) * smooth(y, bottom - 24, bottom - 74), r: angle, off: 2, seed: n });
    }
  }
};

interface Party {
  /** The light that falls out of the house. */
  light(now: Now, on: number): void;
  /** `on` is how far the page has come, `off` how far the next one has. */
  draw(now: Now, on: number, off: number, here: boolean): void;
}

/** `until` says how long the donkey stays while the page is being turned. */
export const party = ({ stage, env, p, person, donkey }: Crew, until: number): Party => {
  const { paper, still } = stage;
  let liftBall = 0;
  let liftKey = 0;
  const lights = ({ away }: Now, on: number): number => smooth(on, 0.35, 0.9) * (1 - smooth(away, 0, 0.6));

  return {
    light: (now, on) => {
      const lit = lights(now, on);
      const t = still ? 0 : now.f.t;
      paper.glow(200, -300, 780, mix3(INK.marigold, INK.raspberry, 0.45), 0.62 * lit);
      drawSquares(paper, t, 1, 330, 940, 0.92 * lit, 6, now);
      // As far as the words allow.
      const reach = Math.min(1, (now.room.y + now.room.h - 36) / 156);
      paper.put(p.spill, 0, 38, { c: INK.straw, z: 6, shade: 0, a: lit, rx: Math.acos(Math.max(0.2, reach)) });
    },
    draw: (now, on, off, here) => {
      const { f, dark } = now;
      const { t } = f;
      const step = still ? 0.5 : Math.sin(twos(t) * 5.4);
      const drop = settle(span(on, 0.3, 0.8));
      paper.rect(BALL.x, -712, 5, 60 * drop, { c: INK.aubergine, z: 12, off: 0 });
      // They dance until the light goes out.
      if (off < 1) {
        const enter = settle(span(on, 0.4, 0.95));
        if (enter < 1) paper.clip(0, -DOOR.h, 900, DOOR.h + 20);
        paper.push(lerp(-240, 206, enter), -8 + Math.abs(step) * -10, step * 0.05);
        // The gown flies out to both sides.
        for (const [way, size] of [[-1, 1.3], [1, 1.05]] as const) {
          paper.push(way * 10, 20 * (size - 1), step * 0.05, size);
          paper.put(p.skirt, 0, 0, { c: INK.raspberry, c2: TRIM, pattern: 'dots', repeat: 33, z: 14, on: 3, mirror: way > 0 });
          paper.put(p.hem, 0, 0, { c: TRIM, z: 15, on: 13, mirror: way > 0 });
          paper.pop();
        }
        person.draw(paper, 0, 0, 420, t, { crown: true, arm: 2.45 + step * 0.28, far: -2.5 + step * 0.28, nod: step * 0.1, z: 20 });
        paper.pop();
        if (enter < 1) paper.clip();
      }
      if (here) liftBall = follow(liftBall, touch(stage, 'ball', env.say.doorBall, BALL.x, BALL.y, 160, 160, stage.boogie) ? 1 : 0, 10, f.dt);
      paper.clip(0, -DOOR.h, DOOR.w, DOOR.h);
      drawBall(paper, p, BALL.y - (1 - drop) * 200, BALL.r + liftBall * 6, still || dark > 0 ? 0 : t * 2.4);
      paper.clip();

      if (on >= HANDOVER && off < until) {
        const rear = smooth(on, 0.5, 0.95);
        const hop = Math.abs(still ? 0 : Math.sin(twos(t) * 5.4 + 1)) * 10 * rear;
        paper.push(474, 52 - hop, -0.36 * rear + step * 0.04);
        donkey.draw(paper, 88, 0, 345, t, { ears: 0.9, nod: -0.24, pace: 0.6, z: 24 });
        paper.pop();
      }
      const got = settle(span(on, 0.45, 1));
      if (got > 0 && off < 1) {
        const [x, y] = [lerp(300, 672, got), lerp(-430, -250, got) - Math.sin(got * Math.PI) * 130];
        const z = 40 + Math.sin(got * Math.PI) * 120 + liftKey * 22;
        if (here) liftKey = follow(liftKey, touch(stage, 'key', env.say.doorKey, 672, -95, 150, 380, stage.boogie) ? 1 : 0, 10, f.dt);
        paper.push(x, y, (1 - got) * 5 + (still ? 0.05 : Math.sin(twos(t) * 5.4 - 0.8) * 0.07), 0.94 + liftKey * 0.04);
        paper.put(p.smallKey, -20, 34, { c: INK.sky, z: z - 3, on: 6, r: 0.55, s: 1.1 });
        paper.put(p.key, 0, 14, { c: INK.marigold, z, on: 6, s: 0.88 });
        paper.put(p.ring, 0, 6, { c: INK.white, z: z + 2, on: z, s: 0.86 });
        paper.pop();
      }
      drawSquares(paper, still ? 0 : t, 7, 430, 590, 0.62 * lights(now, on), 40, now);
    },
  };
};
