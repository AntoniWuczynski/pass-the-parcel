import { HEX, INK } from '../../ink.js';
import { TAU, clamp, hash, lerp, rng, smooth } from '../../math.js';
import type { Stage } from '../../types.js';
import { STAGE } from './parts.js';

/** A page somebody has written on, and gone over again in red. */
const written = (c: CanvasRenderingContext2D): void => {
  c.fillStyle = HEX.white;
  c.fillRect(0, 0, 96, 128);
  c.fillStyle = HEX.aubergine;
  c.fillRect(11, 14, 40, 8);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = HEX.cornflower;
    c.fillRect(11, 33 + i * 11, i === 7 ? 30 : 58 + hash(i, 3) * 16, 4);
  }
  c.fillStyle = HEX.poppy;
  c.fillRect(8, 55, 66, 4);
  c.fillRect(8, 88, 52, 4);
};

interface Sheet {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly kind: number;
}

interface Wind {
  /** 0 before the wind has come up, 1 once it has. */
  readonly blown: number;
  /** Seconds of wind so far. */
  readonly gust: number;
  /** Seconds since it dropped. */
  readonly fall: number;
  /** How far the theatre has rolled away. */
  readonly rolled: number;
}

const LOADED = 22;
/** Those that fly about on the stage, and those that make it out of the theatre. */
const INSIDE = 9;
const OUTSIDE = 12;

/** The load on the cart, and what the wind takes off it. */
export class Papers {
  private readonly page: WebGLTexture;
  private readonly load: readonly Sheet[];

  constructor(private readonly stage: Stage) {
    this.page = stage.picture(96, 128, written);
    const random = rng(12);
    this.load = Array.from({ length: LOADED }, (_, i) => {
      const up = i / LOADED;
      return { x: lerp(-1, 1, random()) * lerp(66, 30, up) + 14, y: -56 - up * 30 - random() * 8, r: (random() - 0.5) * 1.9, kind: i % 5 };
    });
  }

  /** On the cart, behind whoever sits in it or in front. */
  loaded(front: boolean): void {
    const { stage: { paper }, load, page } = this;
    const z = front ? 18 : 15;
    for (const { x, y, r, kind } of front ? load.slice(9) : load.slice(0, 9)) {
      if (kind < 3) paper.print(page, x, y, 38, 51, { z, on: z - 3, r, off: 1, seed: kind });
      else paper.rect(x, y, 40, 50, { c: kind === 3 ? INK.pink : INK.straw, c2: INK.cornflower, pattern: 'ruled', repeat: 9, z, on: z - 3, r, off: 1.5, seed: kind });
    }
  }

  /** In the air. When everything stops they hang there for a moment, then they remember to fall. */
  loose(outside: boolean, { blown, gust, fall, rolled }: Wind): void {
    if (blown <= 0) return;
    const { stage: { paper, tall }, page } = this;
    const size = outside ? 1.3 : 1;
    for (let n = 0; n < (outside ? OUTSIDE : INSIDE); n++) {
      const i = outside ? INSIDE + n : n;
      const p = (gust * (0.3 + hash(i, 1) * 0.2) + hash(i, 2)) % 1;
      const wide = hash(i, 3);
      const x = outside ? lerp(-168, -240 - wide * 120, p ** 0.7) : lerp(-90, -290, p);
      const y = outside ? lerp(-300, -1130, p ** 1.25) : STAGE.road - 90 - Math.sin(p * 2.4 + wide) * (70 + hash(i, 4) * 130);
      const drop = clamp((fall - 1.15 - hash(i, 5) * 0.45) / (outside ? 0.95 : 0.5 + hash(i, 6) * 0.4));
      const lying = outside ? hash(i, 9) * (tall ? 14 : 34) - 5 : STAGE.road - 3 - hash(i, 9) * 5;
      const flat = smooth(drop, 0.6, 1);
      // Left behind when the theatre goes, then dragged after it.
      const lag = Math.min(rolled, 150 + wide * 260);
      const tug = smooth(rolled, 0, 700);
      paper.print(page, x + Math.sin(drop * 5 + i) * 16 * drop - lag, lerp(y, lying, drop * drop) - tug * hash(i, 11) * 190, 38 * size, 51 * size, {
        z: lerp(outside ? 24 + p * 60 : 12, 3, drop), on: 0, a: blown * smooth(p, 0, 0.06), off: 1, seed: i,
        r: (hash(i, 7) + gust * (0.4 + hash(i, 8) * 0.5)) * TAU * (1 - flat) + flat * (hash(i, 7) - 0.5) * (outside ? 0.9 : 0.3) + tug * (1 + hash(i, 12)),
        rx: lerp(Math.sin(gust * 5 + i * 2) * 0.8, 1.3, flat) * (1 - smooth(tug, 0, 0.5) * 0.7),
        ry: Math.cos(gust * 4 + i) * 0.6 * (1 - flat),
      });
    }
  }
}
