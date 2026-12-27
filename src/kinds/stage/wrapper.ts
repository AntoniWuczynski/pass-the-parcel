import { box, disc, fringe } from '../../cut.js';
import { HEX, type InkName } from '../../ink.js';
import { hash } from '../../math.js';
import { clear } from '../../things/grounds.js';
import { GOOSE, fitted, print } from '../../things/printed.js';
import type { Thing } from '../../things/things.js';
import { fillPoints, tiled } from '../../wrap.js';
import type { Light } from './light.js';

/** What the paper is printed with: one small stage for each scene. */
interface Small {
  readonly thing: Thing | undefined;
  readonly floor: InkName;
  readonly light: Light;
}

/** The first one that does not swallow whatever is on the stage. */
const SKIES: Readonly<Record<Light, readonly [InkName, ...InkName[]]>> = {
  day: ['sky', 'lilac', 'straw'],
  evening: ['pink', 'lilac', 'petrol'],
  night: ['night', 'petrol', 'lilac'],
};

export const small = (stages: readonly Small[]) => (c: CanvasRenderingContext2D, size: number): void => {
  const [columns, rows] = [3, 4];
  const [w, h] = [size / columns, size / rows];
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < columns; i++) {
      const n = row * columns + i;
      const { thing, floor, light } = stages[n % stages.length] ?? { thing: undefined, floor: 'leaf', light: 'day' };
      const who = thing ?? GOOSE;
      const fill = (ink: InkName, points: Parameters<typeof fillPoints>[1], x = 0, y = 0): void => {
        c.fillStyle = HEX[ink];
        fillPoints(c, points.map(([px, py]) => [px + x, py + y] as const));
      };
      tiled(c, size, (i + 0.5 + (row % 2) * 0.5) * w, (row + 0.5) * h, w * 0.6, () => {
        c.rotate((hash(n, 2) - 0.5) * 0.09);
        c.scale(1.26, 1.26);
        c.save();
        c.beginPath();
        c.rect(-86, -66, 172, 132);
        c.clip();
        fill(clear(who, ...SKIES[light]), box(180, 140));
        fill(light === 'day' ? 'marigold' : light === 'evening' ? 'poppy' : 'straw', disc(12, 13, 0.04, n), -46, -20);
        fill(clear(who, floor, 'straw', 'raspberry'), box(180, 40, 2, n), 0, 56);
        print(c, who, 4, 57, fitted(who, 104, 92).k, { flip: !thing && n % 2 === 1 });
        c.restore();
        for (const side of [-1, 1]) {
          fill('poppy', box(25, 142, 1, n + side), side * 80, 0);
          fill('beetroot', box(5, 140, 0.5, n), side * 77, 0);
        }
        fill('straw', fringe(190, 22, 7, 9, true), 0, -66);
        fill('poppy', fringe(190, 17, 7, 9, true), 0, -69);
        fill('straw', box(202, 13, 1, n + 5), 0, 72);
        fill('straw', box(202, 9, 1, n + 7), 0, -80);
      });
    }
};
