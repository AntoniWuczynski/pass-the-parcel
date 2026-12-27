import { HEX, type InkName } from '../../ink.js';
import { fromRight } from '../../lettering.js';
import { type Broken, broken, evenly } from './homework.js';

/** A motto in cross-stitch, as somebody's grandmother would have it on the wall. */

/** One stitch, in pixels of the picture. */
const CELL = 5;
const COLS = 108;
const ROWS = 84;
export const SAMPLER = { w: COLS * CELL, h: ROWS * CELL } as const;

const BLOOM = ['.xx.xx.', 'xxxxxxx', '.xxoxx.', 'xxxxxxx', '.xx.xx.'] as const;
const HEART = ['..xxx...xxx..', '.xxxxx.xxxxx.', 'xxxxxxxxxxxxx', 'xxxxxxxxxxxxx', 'xxxxxxxxxxxxx', '.xxxxxxxxxxx.', '..xxxxxxxxx..', '...xxxxxxx...', '....xxxxx....', '.....xxx.....', '......x......'] as const;
/** Leaves to the right of a stem, four rows below the flower. */
const LEAF = [[1, 9], [2, 8], [3, 8], [3, 7]] as const;

/** The letters are drawn this much larger first, then looked at stitch by stitch. */
const FINE = 6;
/** How much of a stitch has to be covered. */
const COVERED = 0.44;
const font = (size: number): string => `700 ${size}px "Trebuchet MS", "Noto Sans", system-ui, sans-serif`;

/** Which stitches of a field the words cover. */
const lettered = (text: string, cols: number, rows: number): ((x: number, y: number) => boolean) => {
  const canvas = document.createElement('canvas');
  canvas.width = cols * FINE;
  canvas.height = rows * FINE;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return () => false;
  const fits = (line: string, _: number, share: number): boolean => c.measureText(line).width <= canvas.width * share;
  let size = 28;
  let tried: Broken;
  do {
    c.font = font(--size * FINE);
    tried = broken(text, fits);
  } while (size > 8 && (tried.hurt || tried.lines.length * size * 1.12 > rows));
  const { lines } = evenly(text, fits);
  c.textAlign = 'center';
  c.direction = fromRight(text) ? 'rtl' : 'ltr';
  const top = (rows - lines.length * size * 1.12) / 2;
  // On whole stitches, or the upright strokes come out uneven.
  lines.forEach((l, i) => c.fillText(l, canvas.width / 2, Math.round(top + (i + 0.84) * size * 1.12) * FINE));
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
  return (x, y) => {
    let sum = 0;
    for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) sum += data[((y * FINE + j) * canvas.width + x * FINE + i) * 4 + 3] ?? 0;
    return sum > COVERED * 255 * FINE * FINE;
  };
};

export const embroider = (c: CanvasRenderingContext2D, motto: string | undefined): void => {
  c.fillStyle = HEX.snow;
  c.fillRect(0, 0, SAMPLER.w, SAMPLER.h);
  c.fillStyle = HEX.sky;
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) if ((x + y) % 2) c.fillRect(x * CELL + 1.5, y * CELL + 1.5, 2, 2);
  const stitch = (x: number, y: number, ink: InkName, thick = 2.5): void => {
    c.lineWidth = thick;
    c.strokeStyle = HEX[ink];
    c.beginPath();
    c.moveTo(x * CELL + 0.5, y * CELL + 0.5);
    c.lineTo(x * CELL + CELL - 0.5, y * CELL + CELL - 0.5);
    c.moveTo(x * CELL + CELL - 0.5, y * CELL + 0.5);
    c.lineTo(x * CELL + 0.5, y * CELL + CELL - 0.5);
    c.stroke();
  };
  const stamp = (rows: readonly string[], x0: number, y0: number, ink: InkName): void =>
    rows.forEach((row, y) => [...row].forEach((mark, x) => { if (mark !== '.') stitch(x0 + x, y0 + y, mark === 'o' ? 'marigold' : ink); }));
  const flower = (x0: number, y0: number, ink: InkName, lean: number): void => {
    stamp(BLOOM, x0, y0, ink);
    for (let y = 0; y < 7; y++) stitch(Math.round(x0 + 3 - y * lean), y0 + 5 + y, 'bottle');
    for (const [x, y] of LEAF) stitch(Math.round(x0 + 3 - 4 * lean) + x * (lean > 0 ? 1 : -1), y0 + y, 'leaf');
  };

  for (let x = 1; x < COLS - 1; x++) for (const y of [1, ROWS - 3]) stitch(x, y + (x % 4 < 2 ? 0 : 1), 'raspberry');
  for (let y = 4; y < ROWS - 4; y++) for (const x of [1, COLS - 3]) stitch(x + (y % 4 < 2 ? 0 : 1), y, 'raspberry');
  if (!motto) {
    stamp(HEART.flatMap((row) => [row, row]).map((row) => [...row].flatMap((m) => [m, m]).join('')), 41, 14, 'raspberry');
    for (const [x, ink, lean] of [[16, 'poppy', 0.4], [85, 'cornflower', -0.4]] as const) flower(x, 22, ink, lean);
    for (let i = 0; i < 9; i++) flower(9 + i * 10.4 | 0, 55 + (i % 2) * 6, (['cornflower', 'marigold', 'raspberry'] as const)[i % 3] ?? 'poppy', i % 2 ? 0.4 : -0.4);
    return;
  }
  // Flowers above the words if there are only a few of them.
  const short = motto.length < 25;
  if (short) for (const [x, y, ink, lean] of [[24, 6, 'raspberry', 0.5], [50, 5, 'poppy', -0.25], [76, 7, 'cornflower', 0.7]] as const) flower(x, y, ink, lean);
  else for (const x of [7, COLS - 14]) for (const y of [6, ROWS - 11]) stamp(BLOOM, x, y, x < 50 === y < 40 ? 'cornflower' : 'poppy');
  const [x0, y0] = [short ? 6 : 8, short ? 21 : 12];
  const [cols, rows] = [COLS - x0 * 2, ROWS - y0 - (short ? 7 : 12)];
  const covered = lettered(motto, cols, rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (covered(x, y)) stitch(x0 + x, y0 + y, 'beetroot', 3.4);
};
