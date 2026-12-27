import { type Outline, disc, move, pts } from '../../../cut.js';
import { type Point, TAU, clamp, lerp } from '../../../math.js';
import type { Atlas } from '../../../sdf.js';
import type { Drawn, Live, Picture } from '../cuts.js';
import { type Style, hiking, lay } from '../people.js';

/** A road that winds up into the hills, and somebody on it with a stick and a pack. */

/** Down the middle of the road, near end first: across, down, and half its width. */
const BENDS = [
  [210, 1070, 92], [300, 976, 78], [470, 892, 62], [640, 826, 48], [704, 772, 38], [612, 724, 31], [430, 694, 27], [256, 660, 23], [186, 624, 19], [268, 592, 16], [420, 568, 13.5], [546, 546, 11], [582, 526, 9], [530, 508, 7.5], [462, 495, 6], [446, 481, 5], [462, 467, 4], [472, 452, 3],
] as const;

interface Mark {
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

/** Rounds the bends off, in short straight cuts. */
const WAY: readonly Mark[] = BENDS.slice(0, -1).flatMap((from, i): Mark[] => {
  const to = BENDS[i + 1] ?? from;
  const before = BENDS[i - 1] ?? from;
  const after = BENDS[i + 2] ?? to;
  const bend = (k: 0 | 1 | 2, t: number): number => {
    const [a, b, c, d] = [before[k], from[k], to[k], after[k]];
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  };
  return [0, 1 / 3, 2 / 3].map((t) => ({ x: bend(0, t), y: bend(1, t), w: bend(2, t) }));
});

/** The road between two lines along it. -1 is the left side for whoever walks up, 1 is the right. */
const ribbon = (left: number, right: number): Outline => {
  const side = (way: number): Point[] => WAY.map(({ x, y, w }, i) => {
    const [a, b] = [WAY[i - 1] ?? WAY[i], WAY[i + 1] ?? WAY[i]];
    const [dx, dy] = [(b?.x ?? 0) - (a?.x ?? 0), (b?.y ?? 0) - (a?.y ?? 0)];
    const long = Math.hypot(dx, dy) || 1;
    // Seen at a slant, so it is wider across than it is deep.
    return [x - (dy / long) * w * way, y + (dx / long) * w * way * 0.52];
  });
  return [...side(left), ...side(right).reverse()];
};
const ROAD = ribbon(-1, 1);

const CREST = '0,540 80,516 170,500 270,506 360,486 440,456 508,452 566,474 640,498 716,486 800,510';
/** Passes below the signpost, or its boards would have a stripe wherever both hills share a sheet. */
const RISE = '0,840 90,824 200,802 330,758 470,736 590,738 700,762 800,746';
/** Each hill reaches a little way under the next one, no more than a hand would leave. */
const back = (edge: string, by: number): Outline => pts(edge).map(([x, y]) => [x, y + by] as const).reverse();
const PEAKS: Outline = [...pts('0,476 58,384 92,410 150,284 184,332 212,302 276,418 326,390 376,448 430,462 512,462 552,420 588,436 640,316 676,366 710,338 762,420 800,440'), ...back(CREST, 15)];
const SNOW = [pts('150,284 168,309 160,336 146,322 134,346 126,336'), pts('640,316 657,340 650,366 638,350 626,372 618,364'), pts('710,338 726,364 712,374 700,362 694,352'), pts('58,384 72,396 62,412 48,404')];
const MIDDLE: Outline = [...pts(CREST), ...back(RISE, 13)];
const NEAR: Outline = [...pts(RISE), [800, 1000], [0, 1000]];
/** Clouds and the sky around them. */
const SKY = pts('0,0 800,0 800,262 728,290 640,282 560,300 470,290 380,306 280,292 190,300 90,282 0,296');
const CLOUDS = [pts('70,150 96,122 130,128 156,102 196,112 214,138 254,142 262,168 70,170'), pts('560,96 590,72 630,82 662,62 700,84 736,90 744,116 562,118'), pts('270,64 292,46 324,54 348,46 370,66 372,80 272,82')];
const SUN = [474, 352] as const;
/** Only as many as stand clear of the hills. */
const RAYS = Array.from({ length: 11 }, (_, i): Outline => {
  const a = TAU / 2 - 0.22 + (i / 10) * (TAU / 2 + 0.44);
  const at = (r: number, by: number): Point => [SUN[0] + Math.cos(a + by) * r, SUN[1] + Math.sin(a + by) * r];
  return [at(150, -0.09), at(i % 2 ? 196 : 226, -0.015), at(i % 2 ? 196 : 226, 0.015), at(150, 0.09)];
});

/** A fir, a poplar and a bush, whatever grows there. */
const tree = (x: number, y: number, s: number, i: number): Outline => move(i % 3 === 0
  ? pts('-5,0 -5,-14 -34,-14 -18,-44 -28,-44 -12,-76 -20,-76 0,-118 20,-76 12,-76 28,-44 18,-44 34,-14 5,-14 5,0')
  : i % 3 === 1 ? pts('-4,0 -4,-16 -18,-34 -20,-70 -9,-112 0,-128 9,-110 19,-70 18,-34 4,-16 4,0')
    : pts('-4,0 -5,-18 -32,-24 -40,-48 -24,-74 2,-82 28,-72 40,-46 30,-22 5,-18 4,0'), x, y, s);
const wood = (list: readonly (readonly [number, number, number])[]): readonly Outline[] => list.map(([x, y, s], i) => tree(x, y, s, i));
const FAR_WOOD = wood([[330, 640, 0.44], [360, 646, 0.5], [660, 640, 0.5], [692, 646, 0.6], [628, 648, 0.44], [104, 566, 0.34], [78, 572, 0.4], [690, 540, 0.3], [712, 544, 0.36], [340, 540, 0.24], [358, 543, 0.2], [60, 690, 0.66], [22, 700, 0.6], [742, 700, 0.7], [776, 708, 0.62]]);
const NEAR_WOOD = wood([[690, 954, 0.9], [738, 966, 1.12], [786, 958, 0.98], [404, 836, 0.5], [382, 842, 0.6]]);

const SIGN = {
  post: [pts('88,612 110,610 113,1000 81,1000')],
  boards: [pts('200,646 58,636 18,668 54,704 198,698'), pts('12,730 152,722 192,755 150,790 14,782')],
  nails: [move(disc(5, 6, 0.1, 2), 99, 668), move(disc(5, 6, 0.1, 3), 98, 755)],
};

const LEAVES = 2.2;
const CLIMB = 27;
const GONE = 3;
const FIRST = 4;
const START: Mark = { x: 300, y: 976, w: 78 };

const draw = (atlas: Atlas, style: Style): Picture => {
  const { steps, hail } = hiking(atlas, style);
  // The further away, the slower it looks.
  let along = 0;
  const clock = WAY.map((m, i) => (along += i > FIRST ? Math.hypot(m.x - (WAY[i - 1]?.x ?? m.x), m.y - (WAY[i - 1]?.y ?? m.y)) / m.w : 0));
  const placed = (at: number): Mark & { readonly left: boolean } => {
    const i = clamp(clock.findIndex((c) => c > at), FIRST + 1, WAY.length - 1);
    const [a, b] = [WAY[i - 1] ?? START, WAY[i] ?? START];
    const u = clamp((at - (clock[i - 1] ?? 0)) / ((clock[i] ?? 1) - (clock[i - 1] ?? 0) || 1));
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), w: lerp(a.w, b.w, u), left: b.x < a.x };
  };

  const walker = (f: Live): void => {
    const t = Math.floor(f.t * 12) / 12;
    const now = Math.max(0, t - LEAVES) % (CLIMB + GONE);
    if (now > CLIMB) return;
    const { x, y, w, left } = placed((now / CLIMB) * along);
    const s = w / 80;
    const called = f.touched < 2 && s > 0.16;
    const figure = called ? hail : steps[t < LEAVES ? 0 : Math.floor(now * 4.4) % steps.length];
    if (figure) lay(f, figure, x, y + w * 0.12, { s, flip: left });
  };

  return {
    bits: [
      { rank: 4, into: 2, once: [{ add: [SKY], out: [...CLOUDS, ...RAYS] }] },
      { rank: 1, once: [{ add: [move(disc(138, 17, 0.014, 8), SUN[0], SUN[1]), ...RAYS] }] },
      { rank: 2, once: [{ add: [PEAKS], out: SNOW }] },
      { rank: 3, into: 2, once: [{ add: [MIDDLE], out: [ROAD] }], twice: [{ add: FAR_WOOD, out: [ROAD] }] },
      { rank: 5, into: 3, once: [{ add: [NEAR], out: [ROAD] }], twice: [{ add: NEAR_WOOD, out: [ROAD] }] },
      { rank: 6, once: [{ add: [ROAD] }], twice: [{ add: [ribbon(0.84, 1), ribbon(-1, -0.84)] }] },
      { rank: 7, into: 0, once: [{ add: SIGN.post }, { add: SIGN.boards, gap: 5, out: SIGN.nails }] },
      { rank: 0, live: walker },
    ],
    goose: (t) => ({ x: 98, y: 614, size: 150, how: { pose: 'stand', flip: Math.floor(t / 3.4) % 2 === 0, z: 4 } }),
    light: (t) => [{ x: SUN[0], y: SUN[1], r: 420, ink: 'marigold', a: 0.17 + Math.sin(t * 0.7) * 0.05 }],
  };
};

export const road: Drawn = { inks: ['raspberry', 'marigold', 'cornflower', 'leaf', 'lilac', 'mint', 'straw', 'poppy'], draw };
