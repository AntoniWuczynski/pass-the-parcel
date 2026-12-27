import { HEX } from '../../ink.js';
import { type Point, hash } from '../../math.js';
import type { Wrapping } from '../../types.js';
import { fillPoints, tiled } from '../../wrap.js';

/** A wall of keyholes. Behind some of them there is a light on: one for each lock on the door. */

const ROWS = 8;
/** Pixels of the paper to a unit of the drawing below. */
const SCALE = 1.5;
const HOLE: readonly Point[] = [[-7, 2], [-15, -6], [-16, -18], [-8, -28], [5, -29], [15, -20], [15, -7], [7, 2], [15, 29], [-14, 28]];
const LIGHT: readonly Point[] = [[-3, 0], [-9, -9], [-4, -21], [10, -21], [11, -9], [4, 0], [11, 25], [-4, 25]];
const across = (row: number): number => (row % 2 ? 10 : 11);
const ALL = Array.from({ length: ROWS }, (_, row) => across(row)).reduce((a, b) => a + b, 0);

export const wrapping = (locks: number): Omit<Wrapping, 'tag'> => {
  // Spread out by the golden section, so that no two of them are ever neighbours.
  const lit = new Set(Array.from({ length: locks }, (_, i) => Math.floor(((0.31 + i * 0.618034) % 1) * ALL)));
  return {
    face: 'marigold',
    back: 'snow',
    tagInk: 'beetroot',
    meaning: 'Keyholes. The light is on behind one of them for each lock on the door.',
    paint: (c, size) => {
      let n = 0;
      for (let row = 0; row < ROWS; row++)
        for (let i = 0; i < across(row); i++, n++) {
          const h = (salt: number): number => hash(n, salt) - 0.5;
          tiled(c, size, ((i + 0.5 + h(1) * 0.12) / across(row)) * size, ((row + 0.5 + h(2) * 0.12) / ROWS) * size, 60 * SCALE, () => {
            c.rotate(h(3) * 0.2);
            c.scale(SCALE * (1 + h(4) * 0.22), SCALE * (1 + h(4) * 0.22));
            c.fillStyle = HEX.aubergine;
            fillPoints(c, HOLE);
            if (!lit.has(n)) return;
            c.fillStyle = HEX.white;
            fillPoints(c, LIGHT);
          });
        }
    },
  };
};
