import type { Room, Turn } from '../../turning.js';
import type { Frame, Stage } from '../../types.js';

export interface Picture {
  readonly draw: (f: Frame, turn: Turn) => void;
  readonly grab?: (x: number, y: number) => boolean;
  /** A tap that hit no button. True if it was wanted. */
  readonly tap?: (x: number, y: number) => boolean;
  /** Called once when somebody turns to another page. Held still, it is not drawn any more. */
  readonly left?: () => void;
}

/** Lays a picture out again only when there is more or less room for it than before. */
export const kept = <Plan>(stage: Stage, lay: (room: Room) => Plan): ((room: Room) => Plan) => {
  let key = '';
  let plan: Plan | undefined;
  return (room) => {
    const now = [...Object.values(room.art), ...Object.values(room.safe), stage.width, stage.height].map(Math.round).join();
    if (plan === undefined || now !== key) [plan, key] = [lay(room), now];
    return plan;
  };
};
