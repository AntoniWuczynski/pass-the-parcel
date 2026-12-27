import { INK } from '../../ink.js';
import { type Point, type RGB, TAU, lerp, mix3 } from '../../math.js';
import type { Paper } from '../../paper.js';
import { type Leaf, type Parts, rope } from './parts.js';

/** Nine ways to keep somebody out. */

interface LockState {
  /** For each lock, 0 shut and 1 open. */
  readonly open: Float32Array;
  /** For each lock, 0 to 1 while it is pointed at. */
  readonly lift: Float32Array;
  /** 0 across the door, 1 hanging from its left bracket. */
  readonly barDown: number;
  /** 1 when the chain has been taken off its rail. */
  readonly chainOff: number;
  /** Small swing of whatever hangs, in radians. */
  readonly sway: number;
  /** The door's end of the chain, in the plane of the wall. */
  readonly chainAt: Point;
}

interface Tools {
  readonly paper: Paper;
  readonly leaf: Leaf;
  readonly p: Parts;
  readonly state: LockState;
}

const STEEL: RGB = INK.snow;
const BRASS: RGB = INK.marigold;
const IRON: RGB = INK.aubergine;

/** A padlock on its staple. Open, the shackle jumps up and everything hangs crooked. */
const hang = ({ paper, p, state: { sway } }: Tools, x: number, y: number, size: number, lean: number, open: number, up: number, body: () => void): void => {
  paper.push(x, y, open * lean + sway * open, size);
  paper.push(open * 7, 32 - open * 18, open * 0.42);
  paper.put(p.shackle, 0, 0, { c: INK.sky, z: 12 + up, on: 6 });
  paper.pop();
  paper.push(0, 92);
  body();
  paper.put(p.keyhole, 0, 0, { c: IRON, z: 20.5 + up, on: 20, s: 0.95 });
  paper.pop();
  paper.pop();
};

interface Lock {
  /** Where it can be tapped: middle, width, height. */
  readonly at: readonly [x: number, y: number, w: number, h: number];
  /** Which one it is to be put on, if there are fewer than nine. */
  readonly nth: number;
  /** `up` is how far it is lifted from the door. */
  readonly draw: (t: Tools, open: number, up: number) => void;
}

/** From the top to the bottom. Whatever is screwed to the frame stays where it is when the door opens. */
export const LOCKS: readonly Lock[] = [
  {
    at: [326, -656, 236, 62], nth: 7,
    draw: ({ paper, leaf }, open, up) => {
      leaf.rect(304, -655, 156, 54, { c: STEEL, z: 6 });
      leaf.rect(326 - 80 * open, -655, 226, 21, { c: BRASS, z: 11 + up, on: 6 });
      leaf.rect(262, -655, 22, 64, { c: IRON, z: 13, on: 8 });
      leaf.rect(352, -655, 22, 64, { c: IRON, z: 13, on: 8 });
      leaf.rect(304 - 80 * open, -640, 25, 46, { c: BRASS, z: 14 + up, on: 8, r: 0.12 });
      paper.rect(424, -655, 32, 70, { c: INK.lilac, z: 13, on: 6, off: 3, seed: 2 });
    },
  }, {
    at: [274, -588, 330, 58], nth: 2,
    draw: ({ paper, leaf, p, state: s }, open, up) => {
      leaf.rect(178, -590, 116, 30, { c: BRASS, z: 6, seed: 5 });
      leaf.rect(178, -590, 96, 9, { c: IRON, z: 7, on: 6 });
      const post: Point = [424, -596];
      const loose = Math.max(s.chainOff, open * 0.55);
      const end: Point = [lerp(s.chainAt[0], 432 + s.sway * 130, loose), lerp(s.chainAt[1], -420, loose)];
      const slack = Math.max(16, 262 - Math.hypot(end[0] - post[0], end[1] - post[1])) * (1 - s.chainOff) * 0.75;
      rope(11, post, [lerp(post[0], end[0], 0.3), lerp(post[1], end[1], 0.3) + slack], [lerp(post[0], end[0], 0.7), lerp(post[1], end[1], 0.7) + slack], end, (x, y, r, l, i) => {
        if (i % 2) paper.put(p.link, x, y, { c: STEEL, z: 13 + up, on: 5, r, s: 1.3 });
        else paper.rect(x, y, l + 10, 11, { c: mix3(STEEL, INK.lilac, 0.55), z: 15 + up, on: 8, r, off: 1 });
      });
      paper.rect(424, -596, 30, 46, { c: BRASS, z: 14, on: 6, off: 3, seed: 7 });
    },
  }, {
    at: [200, -522, 480, 64], nth: 3,
    draw: ({ paper, state: s }, open, up) => {
      const swing = s.barDown * (TAU / 4 + s.sway * 0.5) - open * (1 - s.barDown) * 0.5;
      paper.rect(424, -522, 38, 84, { c: IRON, z: 8, on: 6, off: 3 });
      paper.push(-22, -522, swing);
      paper.rect(222, 0, 500, 60, { c: INK.straw, c2: INK.marigold, pattern: 'wood', repeat: 26, z: 18 + up + open * 20, on: 5, off: 4, seed: 9 });
      paper.pop();
      paper.rect(-22, -522, 38, 84, { c: IRON, z: 21, on: 18, off: 3, seed: 4 });
      if (s.barDown < 0.1) paper.rect(424, -508, 38, 40, { c: IRON, z: 21, on: 18, off: 3, seed: 5 });
    },
  }, {
    at: [412, -404, 156, 170], nth: 1,
    draw: (t, open, up) => {
      t.leaf.rect(346 - open * 8, -474, 100, 32, { c: STEEL, z: 6, seed: 3 });
      t.paper.rect(412, -474, 34, 44, { c: IRON, z: 9, on: 6, off: 2 });
      hang(t, 406, -474, 1.26, -0.36, open, up, () => t.paper.put(t.p.lockBody, 0, 0, { c: BRASS, z: 20 + up, on: 6 }));
    },
  }, {
    at: [104, -426, 142, 142], nth: 4,
    draw: ({ leaf, p }, open, up) => {
      leaf.put(p.wheel, 104, -426, { c: IRON, z: 9 + up });
      leaf.put(p.dial, 104, -426, { c: STEEL, z: 12 + up, on: 9 });
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + open * 4.4 + 0.2;
        const long = i % 5 ? 11 : 20;
        leaf.rect(104 + Math.sin(a) * (46 - long / 2), -426 - Math.cos(a) * (46 - long / 2), i ? 5 : 9, long, { c: i ? IRON : INK.poppy, z: 12.5 + up, on: 12, r: a, off: 0.6 });
      }
      leaf.put(p.hub, 104, -426, { c: INK.poppy, z: 16 + up, on: 12 });
      leaf.rect(104, -480, 12, 20, { c: INK.poppy, z: 14, on: 9 });
    },
  }, {
    at: [340, -276, 146, 92], nth: 6,
    draw: ({ paper, leaf, p }, open, up) => {
      leaf.rect(324, -276, 112, 88, { c: IRON, z: 9 + up, seed: 6, off: 4 });
      leaf.rect(324, -276, 88, 64, { c: INK.lilac, z: 10 + up, on: 9, seed: 8, off: 3 });
      leaf.put(p.keyhole, 314, -276, { c: IRON, z: 10.5 + up, on: 10 });
      leaf.rect(400 - open * 44, -276, 44, 36, { c: STEEL, z: 8, seed: 3 });
      paper.rect(426, -276, 34, 76, { c: IRON, z: 12, on: 6, off: 3, seed: 6 });
    },
  }, {
    at: [54, -254, 180, 58], nth: 8,
    draw: ({ paper, leaf, p, state: { sway } }, open, up) => {
      paper.put(p.ring, -20, -250, { c: BRASS, z: 9, on: 6, s: 0.42 });
      leaf.put(p.hook, 126, -262, { c: STEEL, z: 14 + up, r: -open * (1.35 + sway) });
      leaf.put(p.hub, 126, -262, { c: BRASS, z: 16 + up, on: 12, s: 0.8 });
    },
  }, {
    at: [36, -138, 122, 128], nth: 5,
    draw: (t, open, up) => {
      t.leaf.rect(64, -186, 120, 26, { c: STEEL, z: 6, seed: 12 });
      hang(t, 34, -176, 0.72, 0.24, open, up, () => t.paper.put(t.p.heart, 0, -6, { c: INK.raspberry, z: 18 + up, on: 6, s: 1.25 }));
    },
  }, {
    at: [130, -58, 74, 124], nth: 9,
    draw: ({ leaf }, open, up) => {
      leaf.rect(128, -84, 46, 108, { c: STEEL, z: 6, seed: 13 });
      leaf.rect(128, -34 - open * 56, 19, 130, { c: BRASS, z: 11 + up, on: 6 });
      leaf.rect(128, -114, 58, 18, { c: IRON, z: 13, on: 8 });
      leaf.rect(128, -52, 58, 18, { c: IRON, z: 13, on: 8, seed: 3 });
      leaf.rect(141, -80 - open * 56, 40, 20, { c: BRASS, z: 14 + up, on: 8 });
    },
  },
];

/** `on` says which of them this door has. */
export const drawLocks = (tools: Tools, on: readonly number[]): void => {
  const { open, lift } = tools.state;
  for (const i of on) LOCKS[i]?.draw(tools, open[i] ?? 0, (lift[i] ?? 0) * 12);
};
