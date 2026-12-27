import { type Outline, disc, move, pts } from '../../../cut.js';
import { type Point, lerp } from '../../../math.js';
import type { Atlas } from '../../../sdf.js';
import { type Drawn, type Picture, loose } from '../cuts.js';
import { PROFILE, SIDE_HAIR, type Style } from '../people.js';

/** A hammock between two trees, and somebody in it who has nothing to do. */

/** The hammock hangs from this line, and everything in it is measured from its middle. */
const LINE = 384;

/** The upper and the lower edge of the cloth. */
const EDGES = [pts('-228,26 -186,92 -132,138 -66,166 0,174 66,166 132,140 186,94 228,26'), pts('-228,34 -200,130 -148,200 -78,246 0,260 78,246 148,200 200,130 228,34')] as const;
const between = (v: number): Point[] => EDGES[0].map(([x, y], i) => [lerp(x, EDGES[1][i]?.[0] ?? x, v), lerp(y, EDGES[1][i]?.[1] ?? y, v)]);
const band = (from: number, to: number): Outline => [...between(from), ...between(to).reverse()];
const STRIPES = [band(0, 0.2), band(0.4, 0.6), band(0.8, 1)];
const TASSELS = between(1).slice(1, -1).flatMap(([x, y], i, all) => {
  const [nx, ny] = all[i + 1] ?? [x, y];
  return [0, 1 / 3, 2 / 3].slice(0, i === all.length - 1 ? 1 : 3).map((t): Outline => move(pts('-5,-8 5,-8 9,24 3,18 0,28 -4,18 -9,24'), lerp(x, nx, t), lerp(y, ny, t) + 6));
});
const ropes = (way: 1 | -1): readonly Outline[] => [26, 42, 60, 80].map((y, i): Outline => {
  const [x0, x1] = [way * 282, way * (228 - i * 9)];
  return [[x0, -14], [x1, y - 2.4 + i * 3], [x1, y + 2.4 + i * 3], [x0, -8]];
});

/** On their back, with the head against the left end and a hat over the eyes. */
const lying = (o: Outline): Outline => move(o, -130, 92, 0.96, -0.84);
const HAT = [pts('38,24 48,27 57,-12 84,-18 92,-27 94,-70 86,-80 58,-84 50,-122 40,-120 46,-84 48,-50 46,-14')].map(lying);
const RIBBON = lying(pts('60,-88 68,-88 68,-14 60,-12'));
const BODY = pts('-168,120 -146,84 -122,70 -96,82 -62,102 -24,126 14,140 80,130 130,104 170,64 206,70 182,140 100,210 0,230 -120,200');
const FOOT = pts('166,74 174,30 178,2 190,-8 204,0 206,26 200,58 192,84');
const KNEE = pts('-22,176 -2,136 50,74 72,54 94,52 110,68 138,132 152,164 112,176 92,112 82,102 44,176');
const ARM = pts('-120,92 -96,92 -82,108 -80,150 -72,200 -66,244 -58,262 -62,284 -70,276 -74,294 -82,280 -90,292 -94,272 -90,246 -98,202 -108,152 -120,116');

const TREES = {
  trunks: [
    pts('54,1000 82,930 96,800 98,640 90,480 96,330 82,180 132,176 140,330 136,480 146,640 150,800 164,930 196,1000 150,990 126,1000 98,988'),
    pts('746,1000 718,930 704,800 702,640 710,480 704,330 718,180 668,176 660,330 664,480 654,640 650,800 636,930 604,1000 650,990 674,1000 702,988'),
  ],
  crown: pts('0,0 800,0 800,266 764,292 736,266 700,300 664,272 630,286 606,248 572,256 556,214 520,218 502,176 462,182 440,146 400,160 362,144 338,182 298,176 280,218 244,214 228,256 194,248 170,286 136,272 100,300 64,266 36,292 0,266'),
};
/** The sky begins a little way behind the leaves. */
const SKY: Outline = [...TREES.crown.slice(2).map(([x, y]) => [x, y - 13] as const), [0, 560], [120, 540], [260, 474], [400, 432], [560, 400], [800, 330]];
const LEAVES = Array.from({ length: 34 }, (_, i): Outline => {
  const x = 24 + ((i * 137) % 760);
  const deep = 60 + Math.abs(x - 400) * 0.42;
  return move(pts('0,-24 9,-8 7,10 0,24 -7,10 -9,-8'), x, 18 + ((i * 53) % 100) / 100 * deep, 0.9, ((i * 71) % 100) / 50 - 1);
});
const FRUIT = ([[46, 206, 17], [150, 216, 18], [206, 198, 16], [106, 104, 18], [236, 112, 17], [330, 66, 16], [470, 74, 18], [560, 128, 17], [614, 200, 18], [728, 226, 17], [664, 118, 19], [770, 168, 17], [738, 62, 16], [34, 72, 15]] as const).map(([x, y, r], i) => move(disc(r, 9, 0.06, i + 1, 1.12), x, y));

const SEA = pts('0,622 800,616 800,752 700,760 560,748 420,762 280,750 120,762 0,752');
const WAVES = [[60, 652, 1], [230, 664, 0.8], [330, 646, 0.8], [588, 662, 0.9], [742, 648, 1], [250, 712, 1.3], [430, 716, 1.2], [560, 706, 1.4], [752, 706, 1.2], [44, 712, 1.2]].map(([x = 0, y = 0, s = 1]) => move(pts('-34,0 -18,-6 0,-2 16,-7 34,-1 16,-2 0,4 -18,-1'), x, y, s));
const BOAT = [pts('548,612 630,610 616,634 562,635'), pts('586,606 588,526 628,600'), pts('580,604 580,540 552,600')];
const CLOUDS = [pts('168,372 196,350 226,356 250,334 284,342 300,364 330,370 336,386 170,388'), pts('500,300 526,280 560,288 588,272 620,288 640,308 640,320 502,320')];

const GLASS = [pts('466,872 514,870 506,940 475,941'), pts('498,868 516,826 540,820 542,827 521,833 506,870')];
const DRINK = pts('470,892 511,890 505,934 476,935');
const SHOE = [pts('0,-6 1,-30 13,-35 24,-26 38,-18 58,-13 66,-6'), pts('0,-2 67,-2 66,6 1,7')];
const SHOES = [...SHOE.map((o) => move(o, 548, 930, 1.05, -0.05)), ...SHOE.map((o) => move(o, 566, 966, 1.12, 0.06))];
/** It has slipped out of the hand. */
const BOOK = [pts('-3,8 -14,0 -40,-6 -74,-2 -66,-34 -36,-39 -12,-33 -3,-26'), pts('3,8 14,0 40,-6 74,-2 66,-34 36,-39 12,-33 3,-26')].map((o) => move(o, 304, 880, 1, -0.06));
const LINES = [-28, -20, -12].flatMap((y) => [-1, 1].map((way): Outline => move([[way * 18, y + 1], [way * 58, y - 5], [way * 59, y - 2], [way * 18, y + 4]], 304, 880, 1, -0.06)));
const BIRDS = [[336, 292, 0.5], [376, 268, 0.4], [456, 330, 0.44]].map(([x = 0, y = 0, s = 1]) => move(pts('-46,-18 -22,-24 0,-4 22,-24 46,-18 22,-15 0,8 -22,-15'), x, y, s));

/** How far it swings towards you and away again. A push sets it going. */
const swing = (t: number, touched: number): number => {
  if (t <= 0) return 0;
  const push = 0.62 * Math.exp(-touched * 0.22) * Math.min(1, touched * 2);
  return Math.sin((Math.floor(t * 12) / 12) * 1.9) * (0.12 + push);
};

const draw = (atlas: Atlas, style: Style): Picture => {
  const hair = SIDE_HAIR[style].map(lying);
  const cloth = loose(atlas, [{ add: [...STRIPES, ...TASSELS, ...ropes(-1), ...ropes(1)] }, { gap: 6, add: [ARM], out: [ARM] }], 440);
  const sleeper = loose(atlas, [{ add: [BODY, FOOT, lying(PROFILE), ...hair] }, { add: [KNEE], gap: 5 }, { out: [band(0, 1)] }, { add: [ARM], gap: 6 }, { add: HAT, gap: 5, out: [RIBBON] }], 380);
  const dark = loose(atlas, [{ add: [...hair, FOOT], out: [band(0, 1), ARM, ...HAT] }, { add: HAT, out: [RIBBON] }], 260);
  let now = 0;

  return {
    bits: [
      { rank: 4, once: [{ add: [SKY], out: CLOUDS }] },
      { rank: 1, once: [{ add: [move(disc(190, 21, 0.012, 9), 400, 414), ...FRUIT, DRINK] }] },
      { rank: 6, into: 2, once: [{ add: [SEA], out: WAVES }, { add: BOAT, gap: 4 }] },
      { rank: 5, into: 2, once: [{ add: [pts('0,746 90,738 220,750 360,736 500,748 640,734 800,746 800,1000 0,1000')], out: [...GLASS, ...SHOES, ...BOOK] }] },
      { rank: 2, once: [{ add: [...TREES.trunks, TREES.crown], out: FRUIT }], twice: [{ add: LEAVES, out: FRUIT }] },
      { rank: 7, into: 0, once: [{ add: [...GLASS, ...SHOES, ...BOOK, ...BIRDS], out: [DRINK, ...LINES] }] },
      { rank: 3, into: 0, live: ({ t, touched, put }) => put(cloth, 400, LINE, { rx: swing(t, touched) }) },
      {
        rank: 0,
        live: ({ t, touched, put }) => {
          now = swing(t, touched);
          put(sleeper, 400, LINE, { rx: now });
          put(dark, 400, LINE, { rx: now, twice: true });
        },
      },
    ],
    goose: () => ({ x: 392, y: LINE + 138 * Math.cos(now), size: 132, how: { pose: 'sleep', z: 5 } }),
    light: (t) => [{ x: 400, y: 414, r: 420, ink: 'marigold', a: 0.15 + Math.sin(t * 0.6) * 0.04 }],
  };
};

export const hammock: Drawn = { inks: ['raspberry', 'marigold', 'bottle', 'cornflower', 'pink', 'leaf', 'sky', 'lilac'], draw };
