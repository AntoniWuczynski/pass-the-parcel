import { HEX } from '../../ink.js';
import { DROP, broken, excerpt, fitted, fromRight, metrics, print, sized } from '../../lettering.js';
import type { Stage } from '../../types.js';

export interface Printed {
  readonly texture: WebGLTexture;
  readonly w: number;
  readonly h: number;
}

/** Pixels for one unit, enough for a sharp letter where one unit is most of a pixel and the screen has two or three to one. */
const FINE = 1.9;

/** The hand that notes and letters are written in. */
const hand = (size: number): string => `italic 500 ${size}px Poltawski, Georgia, serif`;
const ROW = 1.3;

export interface Sheet {
  /** How wide the sheet is, and the empty space at its edges. */
  readonly w: number;
  readonly margin: number;
  /** The largest the hand may be. */
  readonly size: number;
  /** How high the writing may get. It is set smaller until it fits. */
  readonly room?: number;
  /** How high the sheet is. Otherwise as high as it has to be. */
  readonly h?: number;
  /** A line in headline letters above the rest, and something short at the end of it. */
  readonly head?: string;
  readonly tail?: string;
}

/** Something written by hand on ruled paper. */
export const sheet = (stage: Stage, text: string, { w, margin, size: most, room = 1e4, h: high, head = '', tail = '' }: Sheet): Printed => {
  const wide = w - margin * 2;
  const written = (size: number): readonly string[] => broken(text, (line) => metrics(line, hand(size)).width <= wide);
  let size = most;
  let lines = written(size);
  while (lines.length * size * ROW > room && size > most * 0.3) lines = written((size *= 0.95));
  const row = size * ROW;
  const end = sized([excerpt(text || head, '', tail)], size * 1.32);
  const top = head ? fitted(head, wide - (tail ? end.w + size : 0), size * 1.7, size * 1.32, { rows: 1 }) : null;
  const above = top ? margin * 0.75 + top.size * 1.12 : margin * 0.55;
  const h = high ?? Math.max(above + Math.max(lines.length, 1) * row + margin * 0.7, w * 0.34);
  const leftward = fromRight(text || head);
  return {
    w, h,
    texture: stage.picture(Math.round(w * FINE), Math.round(h * FINE), (c) => {
      c.scale(FINE, FINE);
      c.fillStyle = HEX.sky;
      for (let y = above + row; y < h - margin * 0.2; y += row) c.fillRect(0, y + size * 0.02, w, size * 0.055);
      c.fillStyle = HEX.pink;
      c.fillRect(leftward ? w - margin * 0.62 : margin * 0.62, 0, size * 0.06, h);
      if (top) {
        const y = margin * 0.62 + top.size * 0.8;
        const [first, last] = leftward ? [end, top] : [top, end];
        c.fillStyle = HEX.raspberry;
        print(c, first, margin + first.w / 2, y - first.size * DROP);
        print(c, last, w - margin - last.w / 2, y - last.size * DROP);
      }
      c.font = hand(size);
      c.fillStyle = HEX.aubergine;
      c.direction = leftward ? 'rtl' : 'ltr';
      lines.forEach((line, i) => c.fillText(line, leftward ? w - margin : margin, above + (i + 1) * row - size * 0.2));
    }),
  };
};
