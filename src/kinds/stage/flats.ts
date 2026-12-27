import { type Outline, boundsOf, move, toPath } from '../../cut.js';
import { HEX } from '../../ink.js';
import { clamp } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Shape } from '../../sdf.js';
import { printed } from '../../things/printed.js';
import { type Thing, Things, isHuman } from '../../things/things.js';
import type { Stage } from '../../types.js';

/** The white left round the edge by whoever did the cutting. */
const EDGE = 6;
/** Pixels along one side of a printed sheet, and between two figures on it. */
const SHEET = 2048;
const GAP = 6;
/** More sheets than this and everything on them gets smaller. */
const SHEETS = 2;
/** The room in the atlas that all outlines together may take up, in texels. */
const BUDGET = 1.5e6;

/** What can be changed about a look from one copy to the next without making a new one. */
export type Loose = { -readonly [K in keyof Look]: Look[K] };

/**
 * A figure for a toy theatre: printed in one piece, pasted on card and cut out along the edge.
 * That makes it one shape, however many parts it was drawn with and however many of it are on the stage.
 */
export class Flat {
  /** How large it is once it has been fitted into a box of 200 units, whatever its maker did with the box. People stay as they are, because a child is smaller than a grown-up. It stands on (0, 0). */
  readonly w: number;
  readonly h: number;
  readonly human: boolean;
  /** How high it will be on the screen, in pixels. */
  pixels = 200;
  private readonly outlines: readonly (readonly Outline[])[];
  private readonly k: number;
  private made: { readonly shape: Shape; readonly sheet: WebGLTexture; readonly side: number; readonly x: number; readonly y: number } | null = null;

  constructor(private readonly thing: Thing, flip: boolean) {
    const outlines = Things.outlines(thing);
    const b = boundsOf(outlines.flat());
    this.human = isHuman(thing);
    this.k = this.human ? 1 : 200 / Math.max(b.h, b.w * 0.8, 1);
    this.w = b.w * this.k;
    this.h = b.h * this.k;
    this.outlines = outlines.map((part) => part.map((o) => {
      const placed = move(o, -(b.x + b.w / 2) * this.k, -(b.y + b.h / 2) * this.k, this.k);
      return flip ? placed.map(([x, y]) => [-x, y] as const) : placed;
    }));
  }

  /** Paints it with its middle at (0, 0), `k` pixels to the unit. */
  paint(c: CanvasRenderingContext2D, k: number): void {
    const transform = c.getTransform();
    Things.drawing(this.thing).parts.forEach((part, i) => {
      const path = toPath(this.outlines[i] ?? []);
      c.save();
      // Each piece still seems to lie on the one below it, with the light from up on the left.
      [c.shadowColor, c.shadowBlur, c.shadowOffsetX, c.shadowOffsetY] = ['rgba(18, 8, 38, .42)', 2.6 * k, 0.9 * k, 1.7 * k];
      c.fillStyle = HEX[part.ink];
      c.fill(path, 'evenodd');
      c.restore();
      c.save();
      c.clip(path, 'evenodd');
      if (part.pattern && part.pattern !== 'plain') {
        c.fillStyle = printed(c, part.pattern, part.ink2 ?? part.ink, (part.repeat ?? 20) * this.k) ?? HEX[part.ink];
        c.fill(path, 'evenodd');
      }
      c.lineWidth = 1.6;
      for (const [ink, by] of [['rgba(255, 255, 255, .3)', 0.7], ['rgba(18, 8, 38, .28)', -0.7]] as const) {
        c.setTransform(transform);
        c.translate(by, by);
        c.strokeStyle = ink;
        c.stroke(path);
      }
      c.restore();
    });
  }

  /** Cuts it out of a sheet on which its middle is at (px, py), `k` pixels to the unit. */
  cut({ atlas }: Stage, sheet: WebGLTexture, px: number, py: number, k: number, texels: number): void {
    // A print is laid on a shape by the shape's own units, so the shape is cut where the print is.
    const [x, y] = [(px - SHEET / 2) / k, (py - SHEET / 2) / k];
    const { w, h } = this;
    const shape = atlas.draw((c) => {
      c.translate(x, y);
      c.lineWidth = EDGE * 2;
      c.lineJoin = 'bevel';
      for (const p of this.outlines.map(toPath)) {
        c.fill(p);
        c.stroke(p);
      }
    }, { x: x - w / 2 - EDGE, y: y - h / 2 - EDGE, w: w + EDGE * 2, h: h + EDGE * 2 }, texels);
    this.made = { shape, sheet, side: SHEET / k, x, y };
  }

  /** Stands it on (x, y), leaning over by `r`, with everything else already in the look. */
  put(paper: Paper, x: number, y: number, s: number, r: number, look: Loose): void {
    if (!this.made) return;
    const { shape, sheet, side, x: ox, y: oy } = this.made;
    const [cos, sin] = [Math.cos(r) * s, Math.sin(r) * s];
    const dx = look.mirror ? -ox : ox;
    const dy = oy + this.h / 2;
    look.s = s;
    look.r = r;
    look.print = sheet;
    look.repeat = side;
    paper.put(shape, x - (dx * cos - dy * sin), y - (dx * sin + dy * cos), look);
  }

  /** Whether a finger at (x, y) is on the figure, or misses it by so little, and is not just somewhere in its box. Measured from where it stands. */
  under(x: number, y: number, miss: number): boolean {
    const c = document.createElement('canvas').getContext('2d');
    if (!c) return true;
    c.lineWidth = (EDGE + miss) * 2;
    return this.outlines.map(toPath).some((p) => c.isPointInPath(p, x, y + this.h / 2, 'evenodd') || c.isPointInStroke(p, x, y + this.h / 2));
  }
}

/** Prints all of them on as few sheets as possible, so that a crowd of different figures can be laid down in one go, and cuts them out. */
export const printAll = (stage: Stage, flats: readonly Flat[]): void => {
  const margin = (k: number): number => (EDGE + 1) * 2 * k + GAP;
  const area = flats.reduce((sum, f) => sum + (f.pixels * 1.12) ** 2 * (f.w / f.h), 0);
  const less = Math.min(1, Math.sqrt((SHEET * SHEET * SHEETS * 0.72) / Math.max(1, area)));
  const cells = flats.map((flat) => {
    const k = (Math.min(flat.pixels, 900) * less) / flat.h;
    return { flat, k, w: flat.w * k + margin(k), h: flat.h * k + margin(k) };
  }).sort((a, b) => b.h - a.h);
  const sheets: (readonly { readonly cell: (typeof cells)[number]; readonly x: number; readonly y: number }[])[] = [];
  let [x, y, row] = [0, 0, 0];
  for (const cell of cells) {
    if (x + cell.w > SHEET) [x, y, row] = [0, y + row, 0];
    if (!sheets.length || y + cell.h > SHEET) {
      sheets.push([]);
      [x, y, row] = [0, 0, 0];
    }
    sheets.push([...(sheets.pop() ?? []), { cell, x: x + cell.w / 2, y: y + cell.h / 2 }]);
    x += cell.w;
    row = Math.max(row, cell.h);
  }
  const sharp = (f: Flat): number => clamp(f.pixels * Math.max(1, f.w / f.h), 110, 380);
  const wanted = flats.reduce((sum, f) => sum + (sharp(f) * 1.4) ** 2 * Math.min(f.w / f.h, f.h / f.w), 0);
  const fair = Math.min(1, Math.sqrt(BUDGET / Math.max(1, wanted)));
  for (const all of sheets) {
    const sheet = stage.picture(SHEET, SHEET, (c) => {
      for (const { cell: { flat, k, w, h }, x: px, y: py } of all) {
        c.save();
        c.beginPath();
        c.rect(px - w / 2 + 1, py - h / 2 + 1, w - 2, h - 2);
        c.clip();
        c.setTransform(k, 0, 0, k, px, py);
        flat.paint(c, k);
        c.restore();
      }
    });
    for (const { cell: { flat, k }, x: px, y: py } of all) flat.cut(stage, sheet, px, py, k, Math.max(64, sharp(flat) * fair));
  }
};
