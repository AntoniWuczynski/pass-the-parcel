import { type Outline, disc, move, pts } from '../../cut.js';
import { HEX, type InkName } from '../../ink.js';
import { type Point, TAU, hash, rng } from '../../math.js';
import type { Wrapping } from '../../types.js';
import { fillPoints, tiled } from '../../wrap.js';
import { petal } from './yard.js';

/** One flower for each grave, laid on aubergine, with leaves where nobody lies. */

const KINDS: readonly (readonly [outer: InkName, inner: InkName])[] = [
  ['white', 'tissue'], ['straw', 'marigold'], ['pink', 'tissue'], ['lilac', 'white'], ['white', 'straw'], ['marigold', 'straw'], ['tissue', 'pink'], ['lilac', 'tissue'],
];
const FALLEN: readonly InkName[] = ['bottle', 'beetroot', 'petrol', 'beetroot', 'bottle', 'leaf'];

/** Places on a sheet without edges, as far from each other as they can get. */
const scattered = (n: number, size: number): readonly Point[] => {
  const random = rng(n + 4);
  const at: [number, number][] = Array.from({ length: n }, () => [random() * size, random() * size]);
  const short = (d: number): number => d - Math.round(d / size) * size;
  for (let round = 0; round < 240; round++)
    at.forEach((p, i) => {
      let [px, py] = [0, 0];
      at.forEach(([x, y], j) => {
        if (i === j) return;
        const [dx, dy] = [short(p[0] - x), short(p[1] - y)];
        const d2 = Math.max(400, dx * dx + dy * dy);
        px += dx / d2;
        py += dy / d2;
      });
      const pull = Math.min(1, 40 / (Math.hypot(px, py) * size + 1e-6));
      p[0] = (p[0] + px * size * pull * 0.4 + size) % size;
      p[1] = (p[1] + py * size * pull * 0.4 + size) % size;
    });
  return at;
};

export const wrapping = (n: number): Omit<Wrapping, 'tag'> => ({
  face: 'aubergine',
  back: 'snow',
  meaning: 'One flower for each grave in this layer.',
  paint: (c, size) => {
    const piece = (o: Outline, ink: InkName): void => {
      c.save();
      c.translate(3, 5);
      c.fillStyle = '#12081c66';
      fillPoints(c, o);
      c.restore();
      c.fillStyle = HEX[ink];
      fillPoints(c, o);
    };
    const beds = scattered(n, size).map(([x, y], i) => ({ x, y, r: Math.min(236, (size / Math.sqrt(n)) * 0.46) * (0.84 + hash(i, 61) * 0.3), turn: hash(i, 62) * TAU }));
    const lying = pts('0,-24 10,-15 15,0 10,13 2,21 1,33 -2,33 -3,21 -12,12 -14,-2 -9,-15');
    const across = (a: number, b: number): number => Math.min(Math.abs(a - b), size - Math.abs(a - b));
    const random = rng(31);
    const down: Point[] = [];
    for (let i = 0; i < 1400 && down.length < 120; i++) {
      const [x, y] = [random() * size, random() * size];
      if (beds.some((b) => Math.hypot(across(x, b.x), across(y, b.y)) < b.r * 0.92) || down.some(([a, b]) => Math.hypot(across(x, a), across(y, b)) < 47)) continue;
      down.push([x, y]);
      const [turn, big] = [random() * TAU, 0.95 + random() * 0.6];
      tiled(c, size, x, y, 70, () => piece(move(lying, 0, 0, big, turn), FALLEN[down.length % FALLEN.length] ?? 'bottle'));
    }
    beds.forEach(({ x, y, r, turn }, i) => {
      const [outer, inner] = KINDS[i % KINDS.length] ?? ['white', 'tissue'];
      const rings = i % 3 === 2 ? [13, 8] : i % 3 === 1 ? [16, 12, 8] : [18, 13, 9];
      tiled(c, size, x, y, r * 1.1 + 60, () => {
        const stem = turn + 2.5;
        piece(move(pts('-5,0 5,0 7,100 -4,102'), 0, 0, r / 96, stem), 'leaf');
        for (const side of [-1, 1]) piece(move(pts('0,0 16,-12 40,-12 58,-26 50,-2 34,10 14,10'), -Math.sin(stem) * r * 0.74, Math.cos(stem) * r * 0.74, (side * r) / 110, stem + side * 0.35), 'leaf');
        rings.forEach((many, ring) => {
          const long = r * (1 - ring * 0.28);
          const wide = Math.min(r * 0.4, ((TAU * long) / many) * 0.86);
          for (let k = 0; k < many; k++) piece(move(petal(long * (0.92 + hash(k, i + ring) * 0.12), wide, k + i * 7), 0, 0, 1, turn + (k / many) * TAU + ring * 0.2), ring % 2 ? inner : outer);
        });
        piece(disc(r * 0.17, 9, 0.08, i + 1), outer === 'marigold' || outer === 'straw' ? 'poppy' : 'marigold');
        piece(disc(r * 0.08, 7, 0.1, i + 4), 'beetroot');
      });
    });
  },
});
