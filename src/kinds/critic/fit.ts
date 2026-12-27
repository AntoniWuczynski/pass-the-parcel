import { EM, headline, metrics, wide } from '../../lettering.js';

/** How far the ink of a line reaches to all sides of the point it is written from, in ems. */
export const reach = (text: string): { readonly up: number; readonly down: number; readonly left: number; readonly right: number } => {
  const m = metrics(text, headline(true));
  return { up: m.actualBoundingBoxAscent / EM, down: m.actualBoundingBoxDescent / EM, left: m.actualBoundingBoxLeft / EM, right: wide(text) + (m.actualBoundingBoxRight - m.width) / EM };
};
