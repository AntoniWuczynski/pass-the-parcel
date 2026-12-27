import { type Point, clamp, hash, lerp } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Stage } from '../../types.js';

/** Stop motion: figures change twelve times a second. */
export const twos = (t: number): number => Math.floor(t * 12) / 12;

/** Where something is, and how large one of its own units is there. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly s: number;
}

export const between = (a: Place, b: Place, t: number): Place => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), s: lerp(a.s, b.s, t) });

/** How far one page is on the stage. Any page may be the first, and any may be missing. */
export interface Turn {
  /** 0 before the page, 1 once it is there. The first page of the chapter is there from the start. */
  readonly come: number;
  /** 0 until the next page begins, 1 once that has taken over. */
  readonly gone: number;
  /** It is the page being read. */
  readonly now: boolean;
}

/** The window as this chapter sees it. `s` is 1 where the pictures were drawn. */
export const room = (stage: Stage) => {
  const { art, safe, hw, hh, tall } = stage;
  return { art, safe, hw, hh, tall, s: Math.min(art.w / 770, art.h / 900, safe.h / 700), cx: art.x + art.w / 2 };
};
export type Room = ReturnType<typeof room>;

/** Where the page's own buttons begin, at the top on the right. */
export const tools = ({ hw }: Room, stage: Stage): number => hw - 240 / stage.view.k;

/** Where a moth waits until it is needed: above the window, and not over the buttons, or it would come down behind them. */
export const aloft = (room: Room, stage: Stage, i: number): Point => [lerp(room.cx - room.art.w * 0.65, tools(room, stage), hash(i, 16)), -room.hh - 160 - hash(i, 17) * 200];

/** A straight strip of paper from one point to another. */
export const limb = (paper: Paper, x0: number, y0: number, x1: number, y1: number, w: number, look: Look): void =>
  paper.rect((x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) + w * 0.5, w, { ...look, r: Math.atan2(y1 - y0, x1 - x0), off: 2 });

/** The middle of something `w` wide, moved just enough to stay between two edges. */
export const within = (at: number, w: number, from: number, long: number): number => (w > long ? from + long / 2 : clamp(at, from + w / 2, from + long - w / 2));

/** Lets the pointer through the buttons, and tells them apart from it. */
export interface Touch {
  /** The picture hears of every tap by itself, so a button only has to act when nobody touched anything. */
  readonly key: (act: () => void) => () => void;
  readonly tapped: () => void;
  readonly stop: () => void;
}

/**
 * Buttons lie over the picture and would swallow every drag that begins on one. This hands each press on to the picture,
 * so that a chapter can be pulled, stroked and tapped to the pixel, while the buttons stay there for the keyboard.
 */
export const passOn = (stage: Stage): Touch => {
  const { canvas } = stage.gl;
  let last = -1e4;
  const press = (e: PointerEvent): void => {
    const spot = e.target instanceof Element ? e.target.closest<HTMLElement>('.spot:not(.goose)') : null;
    if (!spot || !(canvas instanceof HTMLCanvasElement)) return;
    spot.dataset['drag'] = '1';
    canvas.dispatchEvent(new PointerEvent('pointerdown', e));
  };
  stage.props.addEventListener('pointerdown', press);
  return {
    key: (act) => () => { if (performance.now() - last > 500) act(); },
    tapped: () => { last = performance.now(); },
    stop: () => stage.props.removeEventListener('pointerdown', press),
  };
};
