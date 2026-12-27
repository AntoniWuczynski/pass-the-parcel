import { INK } from '../../ink.js';
import { clamp, hash, leave, lerp, smooth, span } from '../../math.js';
import { type Crew, FLAP, type Now, SLOT, jolt, twos } from './house.js';

/** The first evening: put out of the house, with a present. The house keeps the present. */

/** Seconds into the page. */
const SLAM = 1;
const FIRST = 1.4;
const NEXT = 0.17;
const EYES = 3.3;
const HUNGRY = 6.2;
const EATEN = HUNGRY + 2.9;

interface FirstNight {
  /** Tells what can be heard. */
  sounds(at: (when: number, kind: 'stamp' | 'click' | 'flutter') => void): void;
  /** How far the door has still to fall shut, in radians. */
  swing(bt: number): number;
  /** Whether the n-th lock from the top has been locked yet, 0 to 1. */
  shut(n: number, bt: number): number;
  /** How far the letterbox and the cat flap are lifted. */
  slot(now: Now): number;
  cat(now: Now): number;
  eyes(now: Now): void;
  goose(now: Now): void;
  /** Has the door been shut? Then somebody can knock. */
  closed(bt: number): boolean;
  slammed(bt: number): number;
  parcel(now: Now, x: number, gone: number): void;
  /** The donkey's ears lie flat until somebody looks out. */
  watched(bt: number): number;
}

export const firstNight = ({ stage, p, limbs }: Crew, locks: number): FirstNight => {
  const { paper, still } = stage;
  const looks = (bt: number): number => (still ? 1 : smooth(bt, EYES + 0.6, EYES + 1.4));
  return {
    sounds: (at) => {
      at(SLAM, 'stamp');
      for (let i = 0; i < locks; i++) at(FIRST + i * NEXT + 0.1, 'click');
      at(HUNGRY, 'flutter');
      at(EATEN, 'click');
    },
    swing: (bt) => (still ? 0 : lerp(1.2, 0, leave(span(bt, SLAM - 0.24, SLAM)))),
    shut: (n, bt) => (still ? 1 : leave(span(bt, FIRST + n * NEXT, FIRST + n * NEXT + 0.13))),
    slot: ({ f, bt, angle }) => (angle > 0.02 || f.beat < 0 ? 0 : still ? 1 : span(bt, EYES, EYES + 0.18) * (1 - 0.12 * Math.sin(f.t * 0.7))),
    cat: ({ bt }) => looks(bt),
    eyes: ({ f, bt }) => {
      if (!still && bt > HUNGRY + 0.15 && bt < EATEN) return;
      const { pointer } = f;
      const to = pointer.here ? clamp(pointer.x / 300 - 0.7, -1, 1) : Math.sin(twos(f.t) * 0.5) > -0.4 ? 1 : -0.9;
      const blink = !still && hash(Math.floor(f.t * 1.6), 5) > 0.86;
      limbs.eyes(paper, SLOT.x, SLOT.y + 3, 23, { to: [to, 0.3], shut: blink ? 1 : 0.34, skin: INK.tissue, z: 7 });
    },
    goose: ({ bt }) => stage.goose(FLAP.x + 26, 34 + (1 - looks(bt)) * 90, 128, { pose: 'peek', z: 7 }),
    closed: (bt) => still || bt > SLAM,
    slammed: (bt) => (still ? 0 : jolt(bt - SLAM)),
    watched: (bt) => smooth(bt, EYES, EYES + 0.5),
    parcel: ({ f, bt }, x, gone) => {
      const eaten = still ? 0 : span(bt, HUNGRY, EATEN);
      if (gone >= 1 || eaten >= 1) return;
      // It flies to the letterbox, and then it is pulled in, one tug after the other.
      const fly = smooth(eaten, 0, 0.16);
      const tug = Math.floor(span(eaten, 0.18, 1) * 9);
      const w = lerp(214, 262, smooth(tug / 9, 0, 0.6)) * (1 - 0.35 * smooth(tug / 9, 0.7, 1));
      const h = lerp(164, 20, smooth(tug / 9, 0.1, 1));
      const z = lerp(30, 24, fly) + Math.sin(fly * Math.PI) * 90;
      const r = fly < 1 ? lerp(-0.06, 0, fly) : (tug % 2 ? 1 : -1) * 0.07;
      paper.push(lerp(lerp(x + 22, SLOT.x, fly), 330, gone), lerp(-236, SLOT.y, fly) - Math.sin(fly * Math.PI) * 120 + (still ? 0 : Math.sin(twos(f.t) * 1.3) * 1.5), r, 1 - gone);
      paper.rect(0, 0, w, h, { c: INK.pink, c2: INK.white, pattern: 'gingham', repeat: 38, z, on: 6, off: 5, seed: 3 });
      paper.rect(w * 0.12, 0, 24, h + 2, { c: INK.poppy, z: z + 1, on: z, off: 2 });
      paper.rect(0, -h * 0.05, w + 2, 22, { c: INK.poppy, z: z + 1, on: z, off: 2 });
      if (h > 50) for (const m of [-1, 1]) paper.put(p.heart, w * 0.12 + m * 24, -h / 2 - 14, { c: INK.poppy, z: z + 6, on: z, s: 0.5, r: m * 1.2 });
      paper.pop();
    },
  };
};
