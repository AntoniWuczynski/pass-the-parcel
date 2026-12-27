import { type Outline, disc, move, pts } from '../../../cut.js';
import type { Atlas } from '../../../sdf.js';
import { type Drawn, type Live, type Picture, type Snip, loose } from '../cuts.js';
import { type Style, figure, guest, lay } from '../people.js';
import { crescent } from './outside.js';

/** A tall house in the evening, with a light in every window and somebody at the door. */

const block = (x: number, y: number, w: number, h: number): Outline => [[x, y + 1], [x + w, y], [x + w - 1, y + h], [x + 1, y + h - 1]];

const ACROSS = [245, 400, 555] as const;
const WINDOWS = [
  ...[422, 578].flatMap((y) => ACROSS.map((x) => ({ x, y, w: 88, h: 112 }))),
  ...[245, 555].map((x) => ({ x, y: 736, w: 88, h: 100 })),
];
/** Half of the front, with whatever windows are in it. A hole with one upright and one across is a window. */
const wall = (outline: Outline, inside: (x: number) => boolean): readonly Snip[] => {
  const mine = WINDOWS.filter((w) => inside(w.x));
  return [
    { add: [outline], out: [...mine.map(({ x, y, w, h }) => block(x - w / 2, y, w, h)), ATTIC, DOOR] },
    { add: mine.flatMap(({ x, y, w, h }) => [block(x - 3, y, 6, h), block(x - w / 2, y + h * 0.38, w, 6)]) },
  ];
};
const sills = WINDOWS.map(({ x, y, w, h }) => block(x - w / 2 - 9, y + h + 5, w + 18, 9));
const ATTIC = pts('360,346 360,306 372,286 392,276 410,276 429,287 440,307 440,346');
const DOOR = block(346, 716, 108, 170);

/** The two halves lie over each other in the middle, where the door is. */
const LEFT = pts('150,884 150,398 400,166 450,212 448,884');
const RIGHT = pts('352,884 350,212 400,166 650,398 650,884');
const ROOF = pts('112,398 400,132 688,398 660,424 400,186 140,424');
const CHIMNEYS = [pts('520,196 580,195 580,314 520,256'), pts('510,184 590,182 590,204 510,205'), pts('244,214 284,212 284,258 244,296'), pts('236,202 292,200 292,218 236,220')];
/** The open door, swung to the right. */
const LEAF = pts('458,712 508,694 508,904 458,888');
const PANE = pts('468,732 498,722 498,790 468,794');

const PATH = pts('342,884 458,884 512,926 604,1000 210,1000 300,926');
const GLOW = pts('352,890 448,890 494,936 530,1000 288,1000 316,936');
const SMOKE = pts('256,196 246,170 264,150 292,140 300,118 280,100 288,72 320,60 352,66 378,48 372,24 396,10 392,34 412,50 396,74 362,86 334,82 312,92 326,114 322,140 296,158 276,168 272,196');
const STARS = ([[90, 300, 7], [60, 90, 6], [132, 236, 5], [470, 66, 7], [640, 70, 6], [726, 150, 8], [690, 262, 5], [610, 150, 5], [750, 330, 6], [40, 400, 5], [330, 200, 4], [452, 120, 4]] as const).map(([x, y, r], i) => move(disc(r, 5, 0.1, i + 1), x, y));

const TREE = [pts('-20,560 14,520 52,532 86,506 124,528 160,524 176,562 206,590 190,628 204,668 172,696 152,734 112,726 78,750 46,730 10,742 -20,716'), pts('78,700 106,698 114,892 70,892')];
const POPLAR = [pts('716,392 738,440 752,506 768,560 772,640 782,700 770,770 748,822 716,836 686,820 664,768 656,700 666,640 670,560 688,500 698,440'), pts('706,800 726,800 732,896 700,896')];
const FENCE = [...[14, 62, 110, 158, 206, 612, 660, 708, 756].map((x, i): Outline => [[x, 912 + (i % 2) * 3], [x + 12, 896 + (i % 3) * 2], [x + 25, 912], [x + 24, 984], [x + 1, 985]]), pts('0,928 236,926 236,938 0,940'), pts('0,960 236,958 236,969 0,972'), pts('604,926 800,928 800,940 604,938'), pts('604,958 800,960 800,971 604,969')];

/** What can be seen behind the panes. */
const indoors = (): readonly Snip[] => {
  const pot = (x: number, y: number): readonly Outline[] => [
    pts('-17,0 -21,-28 21,-29 17,0'), pts('-3,-26 -14,-54 -34,-66 -14,-66 -2,-46'), pts('1,-26 -2,-62 6,-92 14,-60 6,-36'), pts('4,-28 18,-52 38,-58 24,-44 10,-26'),
  ].map((o) => move(o, x, y));
  const lamp = (x: number, y: number): readonly Outline[] => [block(x - 1.5, y, 3, 26), [[x - 7, y + 24], [x + 7, y + 24], [x + 22, y + 48], [x - 22, y + 48]]];
  const books = (x: number, y: number): readonly Outline[] => [[-34, 9, 46], [-24, 8, 54], [-15, 10, 42], [-3, 9, 50], [8, 12, 38]].map(([dx = 0, w = 1, h = 1]) => block(x + dx, y - h, w, h));
  const leaning = pts('0,0 7,-44 15,-43 9,1');
  const drinker = guest('bun', 'toasting');
  const talker = guest('curls', 'chatting');
  const at = (list: readonly Outline[], x: number, y: number, flip = false): readonly Outline[] => list.map((o) => o.map(([px, py]) => [x + (flip ? -px : px) * 0.36, y + py * 0.36] as const));
  return [
    { add: pot(245, 534) },
    { add: lamp(400, 422) },
    { add: [...books(555, 534), move(leaning, 577, 534)] },
    { add: [...at(drinker.body, 232, 620), ...at(drinker.arm, 232, 620)] },
    { add: [...at(talker.body, 570, 624, true), ...at(talker.arm, 570, 624, true)] },
    { add: [...lamp(400, 578), block(366, 650, 70, 6), block(372, 656, 5, 34), block(424, 656, 5, 34)] },
    { add: lamp(245, 736) },
    { add: pot(560, 836) },
  ];
};

const draw = (atlas: Atlas, style: Style): Picture => {
  const lit = WINDOWS.map(({ w, h }) => loose(atlas, [{ add: [block(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8)] }], 70));
  const attic = loose(atlas, [{ add: [move(move(ATTIC, -400, -312), 0, 0, 1.1)] }], 60);
  const rest = figure(atlas, style, { arms: [[0.25, 0.1], [0.3, 0.1]], head: 'front' });
  const hello = [figure(atlas, style, { arms: [[0.25, 0.1], [2.3, 2.6]], head: 'front' }), figure(atlas, style, { arms: [[0.25, 0.1], [2.3, 3.3]], head: 'front' })];

  /** Now and then somebody goes to bed, and somebody else gets up. A touch sends the dark once through the house. */
  const dark = ({ t, touched }: Live, i: number): boolean => {
    const since = touched - i * 0.11;
    if (since > 0 && since < 0.5) return true;
    return t > 4 && Math.floor(t / 3.1) % (WINDOWS.length + 4) === (i * 5) % (WINDOWS.length + 4);
  };
  /** The light is on one sheet and the night on another, so each fills in the windows the other leaves out. */
  const windows = (night: boolean) => (f: Live): void => {
    WINDOWS.forEach(({ x, y, h }, i) => {
      const shape = lit[i];
      if (shape && dark(f, i) === night) f.put(shape, x, y + h / 2);
    });
    if (dark(f, WINDOWS.length) === night) f.put(attic, 400, 312);
  };
  const waiting = (f: Live): void => {
    const t = f.t % 11;
    const waves = f.touched < 2.4 || (t > 4 && t < 6.6);
    lay(f, waves ? hello[Math.floor(f.t * 3.4) % 2] ?? rest : rest, 400, 884, { s: 0.44 });
  };

  const moon = crescent(168, 150, 62);
  return {
    bits: [
      { rank: 2, once: [{ add: [pts('0,0 800,0 800,884 0,884')], out: [moon, SMOKE, ...STARS] }, { out: [pts('194,884 194,412 400,186 400,132 688,398 660,424 650,424 650,884'), pts('112,398 400,132 400,186 140,424'), ...CHIMNEYS] }], live: windows(true) },
      { rank: 1, once: [{ add: [moon, DOOR, GLOW] }], live: windows(false) },
      { rank: 0, once: wall(LEFT, (x) => x < 450), fine: 0.62 },
      { rank: 5, into: 0, once: wall(RIGHT, (x) => x > 350), fine: 0.62 },
      { rank: 4, into: 0, once: [{ add: [...CHIMNEYS, ROOF, ...sills] }, { add: [LEAF], out: [PANE] }], fine: 0.62 },
      { rank: 6, into: 0, once: indoors(), fine: 0.8 },
      { rank: 0, live: waiting },
      { rank: 3, into: 2, once: [{ add: [pts('0,868 90,874 180,866 300,876 400,872 520,878 640,866 740,874 800,866 800,1000 0,1000')], out: [PATH] }, { add: TREE }] },
      { rank: 7, into: 3, once: [{ add: POPLAR }, { add: FENCE }] },
    ],
    goose: (t) => ({ x: 556, y: 186, size: 150, how: { pose: 'sleep', z: 4, r: Math.sin(t * 0.6) * 0.015 } }),
    light: (t) => [
      { x: 400, y: 800, r: 300, ink: 'marigold', a: 0.14 + Math.sin(t * 0.9) * 0.04 },
      { x: 400, y: 540, r: 330, ink: 'straw', a: 0.1 },
    ],
  };
};

export const home: Drawn = { inks: ['poppy', 'marigold', 'cornflower', 'leaf', 'beetroot', 'pink', 'petrol', 'bottle'], draw };
