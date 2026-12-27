import { type Outline, box, disc, move, nudge, pts, toPath } from '../../cut.js';
import { HEX, type InkName } from '../../ink.js';
import { hash } from '../../math.js';
import { GOOSE, fitted, print } from '../../things/printed.js';
import type { Pen } from './letters.js';
import { paint } from './press.js';

/** What is under the posters: the brick, and what is left of everything pasted on it before. */

const SCRAPS = ['straw', 'sky', 'leaf', 'cornflower', 'tissue', 'poppy', 'lilac', 'marigold', 'petrol'] as const;

/** Paper that has been torn has a white heart. */
const torn = (c: Pen, ink: InkName, outline: Outline): void => {
  c.strokeStyle = HEX.snow;
  c.lineWidth = 9;
  c.lineJoin = 'bevel';
  c.stroke(toPath([outline]));
  paint(c, ink, outline);
};

/** Goes round without a seam. `across` is how many bricks that takes. */
export const drawWall = (c: Pen, w: number, h: number, across: number): void => {
  paint(c, 'pink', box(w * 2, h * 2));
  const rows = 19;
  const [bw, bh] = [w / across, h / rows];
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < across; i++) {
      const odd = hash(row * 85 + i, 4);
      const x = (i + (row % 2 ? 0.5 : 0)) * bw + bw / 2;
      for (const at of [x, x - w]) paint(c, odd > 0.9 ? 'raspberry' : odd > 0.72 ? 'aubergine' : 'beetroot', move(box(bw - 5, bh - 5, 1.4, row * across + i + 9), at, (row + 0.5) * bh));
    }
  const many = Math.round(across / 3.2);
  for (let i = 0; i < many; i++) {
    const [x, y] = [((i + 0.5 + (hash(i, 2) - 0.5) * 0.7) / many) * w, h * ((i % 2 ? 0.93 : 0.03) + hash(i, 3) * 0.05)];
    const [sw, sh] = [70 + hash(i, 5) * 98, h * (0.1 + hash(i, 6) * 0.12)];
    // Nearly square, with rounded corners and a rough edge.
    const edge = nudge(disc(1, 18, 0.16, i + 2), 0.05, i + 2).map(([px, py]) => [x + Math.sign(px) * Math.abs(px) ** 0.55 * sw * 0.5, y + Math.sign(py) * Math.abs(py) ** 0.55 * sh * 0.5] as const);
    torn(c, SCRAPS[(i * 5) % SCRAPS.length] ?? 'straw', edge);
  }
};

export const NOTICE = [260, 372] as const;

/** Somebody misses her. She is standing on the roof. */
export const drawNotice = (c: Pen): void => {
  const [w, h] = NOTICE;
  paint(c, 'white', pts(`6,8 ${w - 5},5 ${w - 8},288 5,291`));
  paint(c, 'straw', pts(`22,24 ${w - 22},22 ${w - 24},204 24,206`));
  print(c, GOOSE, w / 2 + 6, 200, fitted(GOOSE, 176, 166).k, { on: 'straw' });
  for (const [y, wide] of [[222, 190], [240, 206], [258, 140]] as const) paint(c, 'aubergine', move(box(wide, 7, 1, y), w / 2, y));
  // Strips to take along. Two people already know something.
  for (const i of [0, 2, 3, 5]) {
    const x = 5 + (i * (w - 12)) / 6;
    paint(c, 'white', pts(`${x + 1},284 ${x + 39},284 ${x + 38 + hash(i) * 4},${h - 6 - hash(i, 2) * 6} ${x - 2 + hash(i, 3) * 5},${h - 8}`));
    for (const dx of [13, 24]) paint(c, 'aubergine', pts(`${x + dx},300 ${x + dx + 4},300 ${x + dx + 4},${h - 24} ${x + dx},${h - 22}`));
  }
};
