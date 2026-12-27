import type { Donkey } from '../../cast.js';
import type { Chapter } from '../../content.js';
import { type Outline, cut, nudge, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { type Point, clamp, follow, lerp, mix3, rng, settle } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Frame, Rect, Stage } from '../../types.js';
import type { Cat } from './cat.js';
import type { Costume } from './costume.js';
import type { Letters } from './letters.js';

export type Rival = Extract<Chapter, { readonly kind: 'rival' }>;
export type Page = Rival['pages'][number];

/** A part of a board: x, y, width, height. */
export type Crop = readonly [x: number, y: number, w: number, h: number];

/** Every picture is composed on a board of its own, about 780 by 790 units with the corner at (0, 0), and hung where the words leave room. */
export interface Board {
  /** Where the corner hangs, in scene units, and how many of those one board unit is. */
  readonly x: number;
  readonly y: number;
  readonly s: number;
  /** Which of its crops was taken, 0 for the whole picture. */
  readonly crop: number;
  /** Where the crop ends on the right, and below, where on a tall screen the picture ends too. */
  readonly end: number;
  readonly hem: number;
  /** The edges of the window. */
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** CSS pixels to one unit. */
  readonly px: number;
  readonly tall: boolean;
}

/** The pointer, in the units of a board. */
export interface Hand {
  readonly x: number;
  readonly y: number;
  readonly here: boolean;
  readonly down: boolean;
}

/** What a page is told for each frame. */
export interface Moment {
  readonly f: Frame;
  readonly b: Board;
  readonly hand: Hand;
  /** From 0 to 1 as the page comes, and again as it goes. */
  readonly come: number;
  readonly go: number;
  /** It is the one being read. */
  readonly now: boolean;
  /** The board of the page after this one. */
  readonly next: Board | undefined;
}

/** One page of the chapter. Drawn while it is up, and while it comes or goes. */
export interface Act {
  /** What has to be seen, from the whole picture down to the one thing it cannot do without. */
  readonly crops: () => readonly Crop[];
  /** How high the pink floor lies, for a picture that needs one. In a crop it hides what is below. */
  readonly floor?: number;
  draw(m: Moment): void;
  tap?(x: number, y: number): boolean;
  grab?(x: number, y: number): boolean;
  /** Its turn has come. */
  begin?(): void;
}

export interface Company {
  readonly stage: Stage;
  readonly env: Env;
  readonly letters: Letters;
  readonly cat: Cat;
  readonly donkey: Donkey;
  readonly costume: Costume;
  readonly rival: string | undefined;
  readonly before: Page | undefined;
  readonly after: Page | undefined;
}

/** A picture may be this much smaller than the width allows before a part of it is shown instead. */
const SMALLEST = 0.66;
/** Beside the words there is often more width than anybody needs. There it is large enough with this many CSS pixels to a unit. */
const PLENTY = 0.6;
/** With fewer than this nobody could read what stands in the whole picture. */
const LEGIBLE = 0.4;

/**
 * Where a picture may be. Above the words there is often so little height that it is better to start below the buttons
 * than to end beside them. They reach 8 pixels further down than the name of the chapter.
 */
export const roomIn = ({ safe, art, view, tall }: Stage): Rect => {
  const down = 8 / view.k;
  return tall && art.w * (safe.h - down) > safe.w * safe.h ? { x: art.x, y: safe.y + down, w: art.w, h: safe.h - down } : safe;
};

/** A crop of this height that is as wide as the room, but not narrower than it has to be. */
export const stretched = (stage: Stage, [x, y, least, h]: Crop): Crop => {
  const room = roomIn(stage);
  return [x, y, Math.max(least, Math.round((room.w / room.h) * h * 0.05) / 0.05), h];
};

const boardAt = ({ hw, hh, view, tall }: Stage, x: number, y: number, s: number, { crop, end, hem }: Pick<Board, 'crop' | 'end' | 'hem'>): Board =>
  ({ x, y, s, crop, end, hem, left: (-hw - x) / s, right: (hw - x) / s, top: (-hh - y) / s, bottom: (hh - y) / s, px: s * view.k, tall });

export const hang = (stage: Stage, crops: readonly Crop[]): Board => {
  const room = roomIn(stage);
  const scale = ([, , w, h]: Crop): number => Math.min(room.w / w, room.h / h);
  const large = crops.findIndex((c, i) => (i > 0 || scale(c) * stage.view.k >= LEGIBLE) && scale(c) >= Math.min((room.w / c[2]) * SMALLEST, stage.tall ? Infinity : PLENTY / stage.view.k));
  const crop = large < 0 ? crops.length - 1 : large;
  const [cx, cy, cw, ch] = crops[crop] ?? [0, 0, 1, 1];
  const s = scale([cx, cy, cw, ch]);
  return boardAt(stage, room.x + (room.w - cw * s) / 2 - cx * s, room.y + room.h - (cy + ch) * s, s, { crop, end: cx + cw, hem: cy + ch });
};

/** Boards glide to a new place, they do not jump. */
export const glided = (stage: Stage, from: Board, to: Board, dt: number): Board =>
  boardAt(stage, follow(from.x, to.x, 9, dt), follow(from.y, to.y, 9, dt), follow(from.s, to.s, 9, dt), to);

/** On a tall screen nothing of the picture hangs down into the words, and a crop ends where it ends. */
export const trim = (paper: Paper, b: Board): void => {
  if (b.tall || b.crop) paper.clip(b.left, b.top, b.right - b.left, b.hem + (b.crop ? 0 : 26) - b.top);
  else paper.clip();
};

/** How much higher something may hang if a tall screen has wall to spare. */
export const spare = (b: Board): number => (b.crop ? 0 : clamp(-b.top - 130, 0, 260) * 0.45);

/** A place on one board as a place on another. */
export const across = (from: Board, to: Board, x: number, y: number): Point => [(from.x + x * from.s - to.x) / to.s, (from.y + y * from.s - to.y) / to.s];

/** A button laid over a part of a board, middle and size in its units. */
export const button = (stage: Stage, b: Board, id: string, label: string, x: number, y: number, w: number, h: number, act: () => void): boolean =>
  stage.spot(id, label, b.x + x * b.s, b.y + y * b.s, w * b.s, h * b.s, act);

/** The same for the keyboard only. A hand takes hold of the paper itself. */
export const keyed = (stage: Stage, b: Board, id: string, label: string, x: number, y: number, w: number, h: number, act: () => void): boolean => {
  const hot = button(stage, b, id, label, x, y, w, h, act);
  const node = stage.props.querySelector<HTMLElement>(`.${id}`);
  if (node && !node.style.pointerEvents) node.style.pointerEvents = 'none';
  return hot;
};

/** A slip of paper with what somebody says. In a low room it would cover the whole picture, so it hangs below it. */
export const says = (stage: Stage, b: Board, low: boolean, text: string, x: number, y: number, width: number): void => {
  if (low) stage.slip(text, b.x + x * b.s, b.y + b.hem * b.s + 46 / stage.view.k, { width, side: 'right' });
  else stage.slip(text, b.x + x * b.s, b.y + y * b.s, { width });
};

/** How far piece `i` of a page has landed, a few hundredths of a second after the one before. */
export const landed = (on: number, i: number, gap = 0.05): number => settle((on - i * gap) / 0.62);

export const twos = (t: number): number => Math.floor(t * 12) / 12;
/** A drop under its own weight, 0 at rest. */
export const fall = (t: number): number => clamp(t) ** 2;
export const inBox = (x: number, y: number, x0: number, y0: number, x1: number, y1: number): boolean => x > x0 && x < x1 && y > y0 && y < y1;
/** Now and then the eyes shut for a moment. */
export const blink = (t: number, rate: number, seed = 0): number => (Math.sin(twos(t) * rate + seed) > 0.985 ? 1 : 0);

export const WOOD = INK.marigold;
export const WOOD_EDGE = mix3(INK.marigold, INK.beetroot, 0.42);
export const WOOD_GRAIN = mix3(INK.marigold, INK.poppy, 0.3);

export const HEART: Outline = pts('0,-9 7,-17 17,-16 21,-6 15,7 1,21 -14,8 -21,-4 -18,-15 -8,-17');
/** An outline as a path, for whatever wants a drawing. */
export const pathOf = (points: Outline): string => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')} Z`;
export const heartShape = (atlas: Atlas, res = 64): Shape => cut(atlas, [HEART], res);

/** Torn off a roll in a hurry. */
export const tapeShape = (atlas: Atlas, seed: number): Shape => cut(atlas, [nudge(pts('-100,-20 100,-22 94,-14 101,-7 95,1 102,8 96,15 101,22 -99,21 -94,13 -101,6 -95,-1 -102,-8 -96,-14'), 1.4, seed)], 150);
export const TAPE: Look = { c: mix3(INK.white, INK.straw, 0.5), a: 0.66, shade: 0.7 };

/** Signed by somebody who cannot write. */
export const pawShape = (atlas: Atlas): Shape => cut(atlas, [pts('-15,4 -9,-7 1,-11 11,-6 16,5 11,14 0,11 -11,15'), pts('-24,-8 -18,-14 -12,-9 -15,0 -22,0'), pts('-12,-19 -5,-24 1,-17 -3,-10 -10,-11'), pts('4,-17 11,-23 17,-17 13,-9 6,-10'), pts('16,-8 22,-12 27,-5 22,3 16,0')], 60);

export const hoofShape = (atlas: Atlas): Shape => cut(atlas, [pts('-13,14 -16,-2 -9,-14 0,-18 9,-14 16,-2 13,14 5,13 7,0 3,-7 -3,-7 -7,0 -5,13')], 50);

/** A cord over a nail, 124 units across, and the nail. */
export const cordShape = (atlas: Atlas): Shape => cut(atlas, [pts('-60,26 -2,-2 2,-2 62,25 59,28 0,2 -57,29')], 90);
export const nailShape = (atlas: Atlas): Shape => cut(atlas, [pts('-4,-3 1,-5 5,0 1,5 -4,3')], 20);

/** Paper torn by hand: many short uneven steps between the given points. */
export const torn = (points: Outline, step: number, rough: number, seed: number): Outline => {
  const random = rng(seed);
  const out: Point[] = [];
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length] ?? [x0, y0];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 0; k < n; k++) out.push([lerp(x0, x1, k / n) + (random() - 0.5) * 2 * rough, lerp(y0, y1, k / n) + (random() - 0.5) * 2 * rough]);
  });
  return out;
};
