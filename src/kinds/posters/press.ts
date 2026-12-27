import { type Outline, along, areaOf, box, nudge, toPath } from '../../cut.js';
import { HEX, type InkName } from '../../ink.js';
import { type Point, rng } from '../../math.js';
import { type Thing, Things } from '../../things/things.js';
import { type Pen, rowOf, set } from './letters.js';

/** The printer's shop: what every poster is drawn with. All of them are 720 by 1000. */
export const W = 720;
export const H = 1000;

export const paint = (c: Pen, ink: InkName, ...outlines: readonly Outline[]): void => {
  c.fillStyle = HEX[ink];
  c.fill(toPath(outlines), 'evenodd');
};

/** Several pieces of the same paper. Where they overlap they simply lie on each other. */
export const stack = (c: Pen, ink: InkName, ...outlines: readonly Outline[]): void => {
  for (const o of outlines) paint(c, ink, o);
};

export const curve = (c: Pen, ink: InkName, d: string, step = 16, seed = 1): void => paint(c, ink, ...along(d, step, step * 0.05, seed));
export const ground = (c: Pen, ink: InkName): void => paint(c, ink, box(W * 2.2, H * 2.2));

/** Everything drawn inside is moved, turned and scaled together. */
export const placed = (c: Pen, x: number, y: number, turn: number, scale: number | readonly [number, number], draw: () => void): void => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  if (typeof scale === 'number') c.scale(scale, scale);
  else c.scale(...scale);
  draw();
  c.restore();
};

/** Draws only inside these outlines. */
export const within = (c: Pen, outlines: readonly Outline[], draw: () => void): void => {
  c.save();
  c.clip(toPath(outlines), 'evenodd');
  draw();
  c.restore();
};

/** Paints on a sheet of its own and lays that on top, so that things can be cut out of each other first. */
export const apartFrom = (c: Pen, draw: (own: Pen) => void): void => {
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [c.canvas.width, c.canvas.height];
  const own = sheet.getContext('2d');
  if (!own) return;
  own.setTransform(c.getTransform());
  draw(own);
  c.save();
  c.resetTransform();
  c.drawImage(sheet, 0, 0);
  c.restore();
};

/** A straight line of thread or wire. */
export const thread = (c: Pen, ink: InkName, [x0, y0]: Point, [x1, y1]: Point, wide = 4): void => {
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [nx, ny] = [(-(y1 - y0) / l) * (wide / 2), ((x1 - x0) / l) * (wide / 2)];
  paint(c, ink, [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]);
};

/** When it was said, small enough to be found last. */
export const dated = (c: Pen, when: string | undefined, x: number, y: number, ink: InkName, align: 'left' | 'middle' | 'right' = 'left', rim?: InkName): void => {
  if (when) set(c, rowOf(when, true), x, y, 27, { ink, align, loose: 0.02, ...(rim && { rim: [rim, 10] as const }) });
};

// ---------------------------------------------------------------- Things

/** The outlines of each piece of a thing, standing on (x, y) with its middle over x. Whatever is as thin as a string is left out. */
export const outline = (thing: Thing, x: number, y: number, k: number): readonly (readonly Outline[])[] => {
  const b = Things.box(thing);
  const round = (o: Outline): number => o.reduce((sum, [px, py], i) => sum + Math.hypot((o[(i + 1) % o.length]?.[0] ?? 0) - px, (o[(i + 1) % o.length]?.[1] ?? 0) - py), 0);
  return Things.outlines(thing).map((piece) => piece.filter((o) => areaOf(o) / round(o) > 2.2).map((o) => o.map(([px, py]): Point => [x + (px - b.x - b.w / 2) * k, y + (py - b.y - b.h) * k])));
};

/** How high up a shape reaches at this x. */
export const crest = (outlines: readonly Outline[], x: number): number =>
  Math.min(...outlines.flatMap((o) => o.flatMap(([ax, ay], i) => {
    const [bx, by] = o[(i + 1) % o.length] ?? [ax, ay];
    return ax !== bx && (x - ax) * (x - bx) <= 0 ? [ay + ((by - ay) * (x - ax)) / (bx - ax)] : [];
  })));

// ---------------------------------------------------------------- The scissors

type Corner = 'top left' | 'top right' | 'bottom right' | 'bottom left';
/** Which corner somebody has pulled at, and how far it came. */
export type Tear = readonly [Corner, across: number, up: number];

/** Cuts the sheet out by eye and pulls off a corner, which leaves the white heart of the paper showing. */
export const trimmed = (c: Pen, [corner, across, up]: Tear, seed: number): void => {
  const random = rng(seed + 40);
  const [cx, cy] = [corner.endsWith('left') ? 0 : W, corner.startsWith('top') ? 0 : H];
  const [ix, iy] = [cx ? -1 : 1, cy ? -1 : 1];
  const rip = Array.from({ length: 9 }, (_, i) => {
    const u = i / 8;
    const bite = Math.sin(u * Math.PI) * -0.16 + (random() - 0.5) * 0.16;
    return [cx + ix * across * (1 - u + bite), cy + iy * up * (u + bite)] as const;
  });
  const corners = nudge([[7, 7], [W - 7, 7], [W - 7, H - 7], [7, H - 7]], 6, seed + 3);
  const gone: Outline = [...rip, [cx - ix * 40, cy + iy * up], [cx - ix * 40, cy - iy * 40], [cx + ix * across, cy - iy * 40]];
  c.strokeStyle = HEX.snow;
  c.lineWidth = 26;
  c.lineJoin = 'bevel';
  c.stroke(toPath([gone]));
  c.globalCompositeOperation = 'destination-out';
  paint(c, 'night', gone);
  c.globalCompositeOperation = 'destination-in';
  paint(c, 'night', corners);
  c.globalCompositeOperation = 'source-over';
};
