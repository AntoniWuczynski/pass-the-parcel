import { type Outline, along, disc, star } from '../../cut.js';
import { HEX, type InkName } from '../../ink.js';
import { TAU, hash } from '../../math.js';
import { fillPoints, tiled } from '../../wrap.js';
import { RIM, blade, lengths } from './sun.js';

/** Wrapping paper with somebody's own day on it: the same small sun over and over, its rays as long as their hours. Without counts, clocks that stand at the times in the chapter. */

/** How many motifs fit across one tile. Even, so that every other row can be shifted by half of one. */
const ACROSS = 4;
const SUNS: readonly (readonly [rays: InkName, face: InkName])[] = [['straw', 'poppy'], ['white', 'marigold'], ['marigold', 'raspberry'], ['pink', 'poppy']];

const fill = (c: CanvasRenderingContext2D, ink: InkName, points: Outline): void => {
  c.fillStyle = HEX[ink];
  fillPoints(c, points);
};

const sun = (c: CanvasRenderingContext2D, rays: readonly Outline[], [ink, face]: readonly [InkName, InkName]): void => {
  rays.forEach((ray, h) => {
    c.save();
    c.rotate((h / rays.length) * TAU);
    fill(c, ink, ray);
    c.restore();
  });
  fill(c, face, disc(128, 17, 0.02, 5));
  fill(c, 'straw', disc(98, 15, 0.03, 7));
  for (const m of [-1, 1]) fill(c, 'night', [[m * 60, -22], [m * 38, -34], [m * 18, -22], [m * 20, -12], [m * 38, -22], [m * 58, -12]]);
  fill(c, 'night', [[-34, 34], [0, 48], [34, 34], [36, 44], [0, 62], [-36, 44]]);
};

const dial = (c: CanvasRenderingContext2D, at: number, [ink, rim]: readonly [InkName, InkName]): void => {
  fill(c, rim, disc(210, 19, 0.012, 3));
  fill(c, ink === 'marigold' ? 'white' : ink, disc(172, 19, 0.012, 4));
  for (const [turn, long, wide] of [[at / 720, 92, 17], [at / 60, 142, 12]] as const) {
    c.save();
    c.rotate(turn * TAU);
    fill(c, 'night', [[-wide, 24], [-wide * 0.7, -long], [wide * 0.7, -long], [wide, 24]]);
    c.restore();
  }
};

const MOON = 'M 10 -50 C -30 -46 -54 -18 -48 14 C -42 44 -10 58 22 46 C -2 38 -16 20 -16 -4 C -16 -24 -8 -40 10 -50 Z';

/** `times` are the ones in the chapter, in minutes. They are only used if nobody counted the hours. */
export const paint = (c: CanvasRenderingContext2D, size: number, hours: readonly number[] | undefined, times: readonly number[]): void => {
  const cell = size / ACROSS;
  const long = lengths(hours ?? []);
  const rays = hours && long.map((l) => (l ? blade(l, 0, 1, 1) : []));
  const reach = RIM + Math.max(0, ...long);
  const moon = along(MOON, 11, 0.6, 7)[0] ?? [];
  for (let row = 0; row < ACROSS; row++)
    for (let i = 0; i < ACROSS; i++) {
      const n = row * ACROSS + i;
      const [x, y] = [(i + 0.25 + (row % 2) / 2) * cell, (row + 0.5) * cell];
      const inks = SUNS[(i + row * 3) % SUNS.length] ?? ['straw', 'poppy'];
      tiled(c, size, x, y, cell * 0.65, () => {
        const time = times[n % Math.max(1, times.length)];
        if (rays) {
          c.scale(cell / (reach * 1.72), cell / (reach * 1.72));
          sun(c, rays, inks);
        } else if (time !== undefined) {
          c.scale(cell / 640, cell / 640);
          dial(c, time, inks);
        } else {
          c.scale(cell / 170, cell / 170);
          c.rotate(0.3);
          fill(c, inks[0], moon);
        }
      });
      // The night lies between them.
      tiled(c, size, x + cell / 2, y, cell * 0.2, () => {
        c.rotate(hash(n, 3) * 0.8);
        c.scale(cell / 480, cell / 480);
        if (n % 2 && (rays || times.length)) fill(c, 'white', moon);
        else fill(c, 'sky', star(5, 40, 17, 0.06, n + 1));
      });
    }
};
