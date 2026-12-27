import type { Look, Paper } from '../../paper.js';
import type { Atlas } from '../../sdf.js';
import { Glyphs } from '../../text.js';
import type { Lettering } from '../../types.js';

/** How much coarser than a headline. */
const COARSE = 0.45;

/** The same atlas, cut into with less care. */
const coarse = (atlas: Atlas): Atlas => {
  const draw: Atlas['draw'] = (paint, bounds, res = 160) => atlas.draw(paint, bounds, Math.round(res * COARSE));
  return new Proxy(atlas, { get: (whole, key: keyof Atlas) => (key === 'draw' ? draw : whole[key]) });
};

/**
 * Small lettering, all of it narrow. Letters for `stage.write` are cut finely enough for a headline,
 * and twelve labels in Japanese cut like that would fill the atlas on their own.
 */
export class Letters {
  private readonly glyphs: Glyphs;

  constructor(atlas: Atlas, private readonly paper: Paper) {
    this.glyphs = new Glyphs(coarse(atlas));
  }

  write(text: string, x: number, y: number, size: number, look: Look, align: Lettering['align'] = 'left'): void {
    this.glyphs.write(this.paper, text, x, y, size, look, { align, narrow: true });
  }
}
