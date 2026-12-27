import type { Frame, Rect, Stage } from './types.js';

/** For a chapter in which every page has a picture of its own: whose turn it is, and how much room there is for it. */

/** The space a picture was given. It keeps it when the words of the next page want another one. */
export interface Room {
  readonly art: Rect;
  readonly safe: Rect;
}

export interface Turn {
  readonly room: Room;
  /** From 0 to 1 while the page arrives. */
  readonly here: number;
  /** From 0 to 1 while the next one takes over. */
  readonly gone: number;
  /** This is the page that is up. */
  readonly up: boolean;
}

/** Changes whenever the window does. */
export const paneOf = ({ width, height }: Stage): string => `${width} ${height}`;

/** Tells each of `n` pages whose turn it is and how much room it has. */
export const turning = (stage: Stage, n: number): ((f: Frame) => readonly Turn[]) => {
  const rooms: Room[] = [];
  /** The pages whose room has stopped moving once, in this window. */
  const known = new Set<number>();
  let pane = '';
  let last = { up: -1, art: stage.art, calm: 0 };
  return (f) => {
    const { art, safe } = stage;
    const up = Math.max(0, f.beat);
    if (pane !== paneOf(stage)) known.clear();
    pane = paneOf(stage);
    const moved = Math.abs(art.x - last.art.x) + Math.abs(art.y - last.art.y) + Math.abs(art.w - last.art.w) + Math.abs(art.h - last.art.h);
    last = { up, art, calm: up === last.up && moved < 0.2 ? last.calm + 1 : 0 };
    // Back on an earlier page the room is still on its way, but where to is no secret.
    if (last.calm > 1 || !known.has(up)) rooms[up] = { art, safe };
    if (last.calm > 1) known.add(up);
    const now: Room = { art, safe };
    return Array.from({ length: n }, (_, i) => ({ room: rooms[i] ?? now, here: f.on[i] ?? 0, gone: f.on[i + 1] ?? 0, up: i === up }));
  };
};
