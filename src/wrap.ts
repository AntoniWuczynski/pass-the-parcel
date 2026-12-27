import { alike } from './contrast.js';
import { type GL, textureFrom } from './gl.js';
import { HEX, type InkName } from './ink.js';
import { hash } from './math.js';
import { edge, lost } from './things/grounds.js';
import { stamp } from './things/printed.js';
import { type Thing, Things } from './things/things.js';
import type { Wrapping } from './types.js';

const SIZE = 1024;

/** Prints one tile of wrapping paper. */
export const printWrapping = (gl: GL, wrapping: Wrapping): WebGLTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('No 2D canvas');
  c.fillStyle = HEX[wrapping.face];
  c.fillRect(0, 0, SIZE, SIZE);
  wrapping.paint(c, SIZE);
  return textureFrom(gl, canvas, { repeat: true, mipmap: true });
};

/** Draws something at a place on the tile, and again wherever it would cross an edge, so the pattern has no seam. */
export const tiled = (c: CanvasRenderingContext2D, size: number, x: number, y: number, reach: number, paint: () => void): void => {
  for (const ox of [-size, 0, size])
    for (const oy of [-size, 0, size]) {
      const px = x + ox;
      const py = y + oy;
      if (px < -reach || py < -reach || px > size + reach || py > size + reach) continue;
      c.save();
      c.translate(px, py);
      paint();
      c.restore();
    }
};

export const fillPoints = (c: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void => {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
};

/** How far a thing may lean over when it is laid down carelessly. */
const TILT = 0.35;

/** Wrapping paper with exactly `n` of a thing on every sheet. */
export const motifs = (thing: Thing, n: number, face: InkName): Pick<Wrapping, 'face' | 'paint'> => ({
  face,
  paint: (c, size) => {
    const { w, h } = Things.box(thing);
    const [cos, sin] = [Math.cos(TILT), Math.sin(TILT)];
    const abreast = (rows: number): number => Math.ceil(n / rows);
    const fit = (rows: number): number => Math.min(size / abreast(rows) / (w * cos + h * sin), size / rows / (h * cos + w * sin));
    // As many rows as let them be large, but not at the price of a ragged one.
    const worth = (rows: number): number => fit(rows) * Math.sqrt(n / rows / abreast(rows));
    const rows = Array.from({ length: n }, (_, i) => i + 1).reduce((a, b) => (worth(b) < worth(a) ? a : b));
    const k = fit(rows);
    // White keeps it apart from any colour. On pale paper, or if it is pale itself, it only gets an edge if it needs one.
    const print = stamp(thing, { edge: alike(face, 'white') || lost(thing, 'white') ? edge(thing, face) : 'white' });
    const high = size / rows;
    let i = 0;
    for (let row = 0; row < rows; row++) {
      const many = Math.floor((n * (row + 1)) / rows) - Math.floor((n * row) / rows);
      const wide = size / many;
      for (let j = 0; j < many; j++, i++) {
        const x = (j + 0.5 + (row % 2 ? 0.25 : -0.25)) * wide + (hash(i, 2) - 0.5) * wide * 0.1;
        const y = (row + 0.5) * high + (hash(i, 3) - 0.5) * high * 0.12;
        tiled(c, size, x, y, Math.hypot(w, h) * k, () => {
          c.rotate((hash(i, 4) - 0.5) * 2 * TILT);
          c.scale(k, k);
          c.translate(0, h / 2);
          print(c);
        });
      }
    }
  },
});
