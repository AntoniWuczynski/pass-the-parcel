import { type Outline, disc, move, nudge, pts } from '../../../cut.js';
import { type Point, TAU, lerp, smooth } from '../../../math.js';
import type { Atlas } from '../../../sdf.js';
import { type Drawn, type Live, type Picture, loose } from '../cuts.js';
import { type Figure, type Style, figure, lay, striding } from '../people.js';

/** A door that opens on a park, and somebody walking out of it. */

/** The top of the hill, from the left edge of the sheet to the right one. */
const CREST = pts('0,676 96,664 190,660 288,650 372,632 436,604 486,574 530,563 610,556 690,554 748,563 800,580');
const crestAt = (x: number): number => {
  for (let i = 1; i < CREST.length; i++) {
    const [x0, y0] = CREST[i - 1] ?? [0, 0];
    const [x1, y1] = CREST[i] ?? [0, 0];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return 580;
};

/** The road, far end first: height on the picture, left edge, right edge. */
const ROAD = [
  [566, 506, 523], [577, 494, 520], [588, 478, 512], [600, 468, 512], [612, 472, 528], [626, 474, 546], [642, 456, 552], [660, 416, 540], [680, 370, 520], [702, 326, 500], [732, 288, 492], [772, 256, 502], [820, 228, 552], [874, 196, 606],
] as const;
const ribbon = (left: number, right: number): Outline => [
  ...ROAD.map(([y, a, b]) => [a + (b - a) * left, y] as const),
  ...ROAD.map(([y, a, b]) => [a + (b - a) * right, y] as const).reverse(),
];

/** Middle of the road at a height on the picture. */
const roadAt = (y: number): number => {
  for (let i = 1; i < ROAD.length; i++) {
    const [y0, a0, b0] = ROAD[i - 1] ?? [0, 0, 0];
    const [y1, a1, b1] = ROAD[i] ?? [0, 0, 0];
    if (y <= y1) return (a0 + b0 + ((a1 + b1 - a0 - b0) * (y - y0)) / (y1 - y0)) / 2;
  }
  return 401;
};

/** The painted line down the middle, longer and wider as it comes nearer. */
const dashes = (): readonly Outline[] => {
  const out: Outline[] = [];
  for (let y = 866, i = 0; y > 575; i++) {
    const long = 6 + ((y - 566) / 300) ** 1.5 * 46;
    const w = 1.6 + ((y - 566) / 300) * 8;
    if (i % 2 === 0) out.push([[roadAt(y) - w, y], [roadAt(y - long) - w * 0.8, y - long], [roadAt(y - long) + w * 0.8, y - long], [roadAt(y) + w, y]]);
    y -= long;
  }
  return out;
};

export const crescent = (x: number, y: number, r: number): Outline => {
  const out: Point[] = [];
  for (let i = 0; i <= 11; i++) {
    const a = -2.25 + (i / 11) * 4.5;
    out.push([-Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let i = 1; i < 8; i++) {
    const a = 1.72 - (i / 8) * 3.44;
    out.push([r * 0.56 - Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.79]);
  }
  return move(nudge(out, 1.2, 5), x, y, 1, 0.42);
};

const pane = (x: number, y: number, w: number, h: number): Outline => [[x, y], [x + w, y + 1], [x + w - 1, y + h], [x, y + h]];
const TOWN: Outline = [
  ...pts('60,574 84,574 84,548 96,548 96,574 112,574 112,612 138,582 160,606 160,560 176,560 176,540 184,540 193,452 202,540 210,540 210,600 232,574 242,584 242,566 250,566 250,592 262,606 262,622 300,620 300,634 338,634'),
  [338, crestAt(338)], [288, crestAt(288)], [190, crestAt(190)], [60, crestAt(60)],
];
const LIT = [pane(189, 556, 9, 16), pane(227, 602, 10, 12), pane(134, 610, 9, 12), pane(80, 592, 9, 11), pane(168, 616, 8, 11), pane(276, 632, 9, 8)];

/** A tree whose crown is one leaf. */
const linden = (): { readonly crown: Outline; readonly veins: readonly Outline[]; readonly trunk: Outline } => {
  const [x, low, wide, high] = [676, 562, 112, 362];
  // Half the leaf, from the tip down round the lobe and back up to the stalk.
  const half = pts('0,1 .07,.9 .15,.83 .33,.78 .34,.75 .55,.67 .55,.63 .74,.53 .73,.49 .89,.37 .87,.33 .99,.2 .96,.16 1.02,.03 .97,.0 .94,-.1 .86,-.1 .74,-.18 .66,-.15 .5,-.17 .4,-.12 .26,-.11 .14,-.03 .05,.05');
  const at = (way: number) => ([u, v]: Point): Point => [x + way * u * wide + (v - 0.4) * 14, low - v * high + (way > 0 ? u * 10 : 0)];
  const vein = (v: number, reach: number, w: number, way: number): Outline => {
    const [bx, by] = [reach * 0.55, v + 0.07];
    const across: readonly Point[] = [[0.09, v + w / 2], [bx, by + w * 0.45], [reach, v + 0.2], [bx, by - w * 0.45], [0.09, v - w / 2]];
    return across.map(at(way));
  };
  const rows = [[0.0, 0.85, 0.028], [0.14, 0.78, 0.028], [0.28, 0.65, 0.026], [0.42, 0.48, 0.023], [0.56, 0.29, 0.019]] as const;
  return {
    crown: [...half.map(at(1)), ...half.slice(1).map(at(-1)).reverse()],
    veins: rows.flatMap(([v, reach, w]) => [vein(v, reach, w, -1), vein(v + 0.025, reach, w, 1)]),
    trunk: pts('680,250 685,400 687,560 689,650 700,686 716,702 646,702 662,686 668,650 666,560 672,400'),
  };
};

/** A table and two chairs, with nobody there yet. */
const picnic = (x: number, y: number, size: number): readonly Outline[] => {
  const at = (list: string): Outline => move(pts(list), x, y, size);
  return [
    at('-38,-52 40,-54 40,-46 -38,-44'), at('-28,-48 -21,-48 -27,0 -32,0'), at('24,-48 31,-48 36,0 31,0'),
    at('-80,-82 -73,-83 -66,-34 -44,-35 -44,-28 -73,-27'), at('-72,-30 -66,-30 -70,2 -75,2'), at('-52,-30 -46,-30 -44,1 -49,1'),
    at('82,-84 75,-84 66,-36 46,-36 46,-29 73,-28'), at('72,-30 66,-30 71,1 76,1'), at('53,-30 47,-30 44,1 49,1'),
  ];
};

/** Slippers, seen from above, toes to the wall. */
const slipper = (x: number, y: number, turn: number): { readonly sole: Outline; readonly strap: Outline } => ({
  sole: move(pts('-15,-46 -4,-54 9,-52 18,-40 17,-16 12,6 15,28 9,44 -4,48 -14,40 -15,18 -13,0 -18,-24'), x, y, 0.86, turn),
  strap: move(pts('-19,-34 19,-32 18,-10 -17,-12'), x, y, 0.86, turn),
});

/** A swallow, wings up and wings down. Middle at (0, 0). */
const SWALLOW = [
  pts('-46,2 -34,-8 -20,-9 -6,-12 -2,-34 26,-66 20,-34 16,-10 34,-4 74,-14 48,4 78,20 34,10 4,12 -20,8 -34,3'),
  pts('-46,2 -34,-8 -20,-9 -2,-9 16,-8 34,-4 74,-14 48,4 78,20 34,10 20,14 36,40 32,66 6,34 -6,12 -20,8 -34,3'),
] as const;

const WHOLE = pts('0,0 800,0 800,1000 0,1000');
const DOOR = pts('172,92 692,80 700,862 166,868');
const KNOB = move(disc(11, 8, 0.05, 4), 52, 516);

/** When things happen after the picture is whole, in seconds. */
const LEAVES = 2.4;
const TOP = LEAVES + 17;
const GONE = TOP + 7.4;
const BACK = GONE + 9;
const OUT = 6.5;
const ROUND = BACK + OUT - LEAVES;

const START = 836;
const SUMMIT = 571;
const sizeAt = (y: number): number => 0.15 + 0.85 * ((y - SUMMIT) / (START - SUMMIT)) ** 1.12;
const twos = (t: number): number => Math.floor(t * 12) / 12;

interface Walk {
  readonly figure: Figure;
  readonly x: number;
  readonly y: number;
  readonly s: number;
  /** Nothing is seen of the walker below this line. */
  readonly under?: number;
}

const draw = (atlas: Atlas, style: Style): Picture => {
  const { crown, veins, trunk } = linden();
  const table = picnic(606, 768, 1.12);
  const road = ribbon(0, 1);
  const steps = striding(atlas, style);
  const rest = figure(atlas, style, { left: 0.8, arms: [[0.5, 0.2], [1.5, 1.85]], hem: -5, scarf: true });
  const still = [[0.3, 0.1], [0.34, 0.12]] as const;
  const look = figure(atlas, style, { arms: still, head: 'back', scarf: true });
  const wave = figure(atlas, style, { arms: [still[0], [2.6, 2.95]], head: 'back', scarf: true });
  const wings = SWALLOW.map((s) => loose(atlas, [{ add: [s] }], 90));
  const slippers = [slipper(262, 942, -0.2), slipper(312, 936, 0.06)];

  /** Goes up the road, over the hill, and in time comes out of the door again. */
  const walking = (t: number): Walk | null => {
    const first: Walk = { figure: rest, x: roadAt(START) - 32, y: START, s: 1 };
    if (t < LEAVES) return first;
    const now = twos(LEAVES + ((t - LEAVES) % ROUND));
    const step = steps[Math.floor(now * 5) % steps.length] ?? rest;
    if (now < TOP) {
      const y = SUMMIT + (START - SUMMIT) * (1 - (now - LEAVES) / (TOP - LEAVES)) ** 1.55;
      const s = sizeAt(y);
      return { figure: step, x: roadAt(y) - 32 * s, y, s };
    }
    if (now < GONE) {
      const since = now - TOP;
      const top: Walk = { figure: look, x: roadAt(SUMMIT) - 4, y: SUMMIT, s: sizeAt(SUMMIT), under: SUMMIT + 1 };
      if (since < 0.7) return { ...top, figure: steps[1] ?? look };
      if (since < 1.7) return top;
      if (since < 3.9) return { ...top, figure: wave };
      if (since < 4.5) return top;
      return { ...top, figure: step, y: SUMMIT + (since - 4.5) * 16 };
    }
    if (now < BACK) return null;
    const u = (now - BACK) / OUT;
    return { figure: step, x: lerp(500, first.x, smooth(u)), y: lerp(1390, START, u), s: lerp(1.75, 1, u) };
  };

  const walker = (f: Live): void => {
    const now = walking(f.t);
    if (!now) return;
    if (now.under) f.under(now.under);
    // Whoever is called turns round.
    const called = f.touched < 2.2 && now.s > 0.3;
    lay(f, called ? (f.touched % 0.6 < 0.3 ? wave : look) : now.figure, now.x, now.y, { s: now.s });
    if (now.under) f.under();
  };

  const swallow = ({ t, put }: Live): void => {
    const a = TAU / 4 + t * 0.5;
    const heading = Math.atan2(Math.sin(a - TAU / 4), Math.cos(a - TAU / 4));
    // Never edge on: like a cut-out that is flipped over between two pictures.
    const turn = Math.sign(heading) * (Math.abs(heading) < TAU / 4 ? Math.min(Math.abs(heading), 1.1) : Math.max(Math.abs(heading), Math.PI - 1.1));
    const wing = wings[t === 0 || twos(t) % 3.4 > 1.3 || Math.floor(t * 8) % 2 === 0 ? 0 : 1];
    if (wing) put(wing, 540 + Math.cos(a) * 104, 222 + Math.sin(a) * 34, t > 0 ? { ry: turn, r: Math.sin(a) * 0.08 } : {});
  };

  return {
    bits: [
      { rank: 4, into: 2, once: [{ add: [pts('0,0 800,0 800,92 716,118 620,140 530,172 440,214 360,270 290,340 226,424 150,506 70,560 0,590')], out: [crescent(286, 180, 60)] }], twice: [{ add: [TOWN], out: LIT }], fine: 0.62 },
      { rank: 1, once: [{ add: [move(disc(222, 23, 0.012, 6), 424, 436)] }] },
      { rank: 5, once: [{ add: [road], out: dashes() }], twice: [{ add: [ribbon(0, 0.05)] }] },
      { rank: 3, into: 2, once: [{ add: [[...CREST, [800, 874], [0, 874]]], out: [road, ...table] }], fine: 0.62 },
      { rank: 1, once: [{ add: table }], fine: 0.62 },
      { rank: 6, into: 3, once: [{ add: [crown], out: veins }], twice: [{ add: [trunk] }], fine: 0.62, over: true },
      { rank: 7, into: 0, once: [{ add: ([[330, 334, 0.5, 0.2], [270, 296, 0.36, -0.1], [380, 268, 0.3, 0.1], [600, 190, 0.42, -0.2]] as const).map(([x, y, s, r], i) => move(SWALLOW[i % 2 ? 1 : 0], x, y, s, r)) }], live: swallow },
      { rank: 0, live: walker },
      {
        rank: 2, over: true, fine: 0.7,
        once: [{ add: [WHOLE], out: [DOOR, pts('212,888 668,882 760,1000 92,1000'), KNOB, pts('192,58 720,46 720,53 192,65'), pts('723,48 731,48 738,866 730,866'), pts('8,0 16,0 16,1000 8,1000')] }, { add: slippers.map((s) => s.sole) }],
        twice: [{ add: [pts('150,86 150,872 24,1010 24,-30')], out: [pts('128,142 128,424 48,414 48,84'), pts('128,500 128,816 78,860 78,500'), KNOB] }, { add: slippers.map((s) => s.strap) }],
      },
    ],
    goose: (t) => {
      const along = ((t - 1.5) % 40) / 26;
      if (t < 1.5 || along > 1) return null;
      return { x: lerp(740, 130, along), y: 326 - along * 44 + Math.sin(t * 0.9) * 5, size: 86, how: { pose: 'fly', z: 3, r: 0.05 }, within: [170, 696] };
    },
    light: (t) => [{ x: 424, y: 420, r: 390, ink: 'marigold', a: 0.17 + Math.sin(t * 0.7) * 0.07 }],
  };
};

export const outside: Drawn = { inks: ['raspberry', 'marigold', 'cornflower', 'leaf', 'lilac', 'sky', 'bottle', 'poppy'], draw };
