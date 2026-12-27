import { type Outline, disc, move, pts } from '../../cut.js';
import type { STYLES } from '../../looks.js';
import type { Point } from '../../math.js';
import type { Atlas, Shape } from '../../sdf.js';
import { type Lie, type Live, loose } from './cuts.js';

export type Style = (typeof STYLES)[number];

type Way = -1 | 1;

export interface Step {
  /** How far each foot is off the ground, 0 to 1. */
  readonly left?: number;
  readonly right?: number;
  /** Shoulder and elbow of each arm, in radians. 0 hangs straight down, positive goes away from the body. */
  readonly arms: readonly [readonly [number, number], readonly [number, number]];
  /** From behind, looking back over a shoulder, or facing you. */
  readonly head?: 'behind' | 'back' | 'front';
  /** Which way the hem swings. */
  readonly hem?: number;
  /** A scarf in the wind. */
  readonly scarf?: boolean;
}

const curls = (list: readonly (readonly [number, number, number])[]): readonly Outline[] => list.map(([x, y, r], i) => move(disc(r, 9, 0.08, i + 1), x, y));

/** Heads from behind, on a neck at (0, 0). The skull is about 72 wide and 82 high. */
const HAIR: Readonly<Record<Style, readonly Outline[]>> = {
  short: [pts('-24,-8 -34,-22 -41,-40 -38,-60 -28,-76 -10,-86 -2,-80 8,-88 20,-79 32,-70 38,-56 42,-38 34,-20 24,-8 8,-3 -10,-4')],
  long: [pts('-36,-34 -40,-56 -30,-76 -12,-87 10,-88 29,-78 40,-58 38,-32 44,0 50,34 42,58 30,48 20,66 4,56 -12,68 -24,54 -40,60 -50,30 -42,-2')],
  bun: [pts('-24,-8 -36,-26 -39,-48 -30,-68 -12,-79 12,-79 30,-68 39,-48 36,-26 24,-8 0,-2'), move(disc(20, 10, 0.06, 4), 0, -92)],
  curls: curls([[0, -76, 22], [-22, -68, 20], [22, -68, 20], [-36, -48, 19], [37, -48, 19], [-32, -26, 18], [33, -26, 18], [-14, -16, 17], [14, -16, 17], [0, -44, 32]]),
  bald: [],
  headscarf: [pts('-34,-20 -40,-44 -34,-68 -14,-84 12,-85 33,-70 41,-46 36,-20 46,4 40,24 14,20 4,46 -8,22 -38,26 -46,6')],
};
const SKULL = pts('-24,-6 -35,-24 -37,-48 -28,-70 -10,-81 12,-81 29,-70 38,-48 35,-24 24,-6 14,2 14,16 -14,16 -14,2');
const EARS = [pts('-47,-46 -36,-50 -34,-28 -43,-28'), pts('48,-46 37,-50 35,-28 44,-28')];
/** Turned to the right far enough for a nose. */
const FACE = pts('-2,-80 32,-74 34,-54 49,-39 36,-34 34,-14 14,-4 2,-8');
const FRONT = pts('-24,-54 -8,-60 14,-58 26,-50 27,-28 17,-10 0,-3 -17,-10 -27,-28');

const headOf = (style: Style, head: NonNullable<Step['head']>): { readonly skin: readonly Outline[]; readonly hair: readonly Outline[]; readonly face?: Outline } => {
  const hair = HAIR[style];
  if (head === 'front') return { skin: [SKULL], hair, face: FRONT };
  if (head === 'back') return { skin: [SKULL, FACE], hair: hair.map((o) => o.map(([x, y]) => [Math.min(x * 0.9 - 6, y < -62 ? 40 : 8 + (y + 62) * 0.1), y] as const)) };
  return { skin: [SKULL, ...EARS], hair };
};

const arm = (way: Way, [shoulder, elbow]: readonly [number, number]): readonly Outline[] => {
  const [x0, y0] = [way * 40, -248];
  const [x1, y1] = [x0 + way * Math.sin(shoulder) * 56, y0 + Math.cos(shoulder) * 56];
  const [x2, y2] = [x1 + way * Math.sin(elbow) * 52, y1 + Math.cos(elbow) * 52];
  const across = (x: number, y: number, a: number, w: number) => [[x + Math.cos(a) * w * way, y - Math.sin(a) * w], [x - Math.cos(a) * w * way, y + Math.sin(a) * w]] as const;
  const [a, b] = across(x0, y0, shoulder, 17);
  const [c, d] = across(x1, y1, (shoulder + elbow) / 2, 15);
  const [e, f] = across(x2, y2, elbow, 14);
  const hand = move([[-9, 5], [9, 5], [13, 18], [8, 32], [2, 24], [-3, 34], [-10, 20]], x2, y2, 1, -elbow * way);
  return [[a, c, e, f, d, b], hand];
};

const leg = (way: Way, up: number): { readonly trouser: Outline; readonly boot: Outline } => {
  const x = way * 21;
  if (up < 0.25) return { trouser: [[x - 16, -112], [x + 16, -112], [x + 13, -26], [x - 13, -26]], boot: [[x - 13, -46], [x + 14, -46], [x + 15 + way * 5, 0], [x - 15 + way * 5, 1]] };
  const y = -34 - up * 30;
  return { trouser: [[x - 16, -112], [x + 16, -112], [x + 14, y - 6], [x - 14, y - 6]], boot: [[x - 14, y - 22], [x + 13, y - 22], [x + 14, y - 9], [x + 18, y + 16], [x + 9, y + 34], [x - 9, y + 35], [x - 18, y + 15]] };
};

export interface Figure {
  readonly once: Shape;
  readonly twice: Shape;
}

const SCARF = [pts('-35,-290 34,-291 40,-268 22,-258 -20,-256 -40,-266'), pts('-30,-284 -66,-300 -104,-294 -146,-312 -140,-300 -152,-296 -140,-288 -146,-278 -106,-268 -68,-274 -28,-260'), pts('2,-264 26,-266 34,-196 26,-202 20,-190 14,-200 6,-190')];
const STRIPES = [pts('-64,-304 -54,-300 -56,-268 -66,-270'), pts('-98,-300 -88,-302 -90,-264 -100,-262'), pts('-128,-308 -119,-304 -121,-268 -131,-272'), pts('0,-222 34,-226 35,-218 0,-214'), pts('0,-244 34,-248 35,-240 0,-236')];
const BELT = [pts('-30,-190 30,-192 30,-188 -30,-186'), pts('-30,-172 30,-174 30,-170 -30,-168')];

/** Whoever the parcel is for, in a coat, feet at (0, 0) and about 350 high. */
export const figure = (atlas: Atlas, style: Style, { left = 0, right = 0, arms, head = 'behind', hem = 0, scarf = false }: Step): Figure => {
  const coat = pts(`-18,-276 -40,-268 -57,-248 -60,-222 -50,-182 -70,-124 ${-92 + hem},-72 ${-8 + hem},-62 1,-142 ${9 + hem},-62 ${86 + hem},-74 60,-130 49,-184 60,-222 57,-248 40,-268 18,-276`);
  const legs = [leg(-1, left), leg(1, right)];
  const boots = legs.map((l) => l.boot);
  const treads = ([[-1, left], [1, right]] as const).flatMap(([way, up]) => (up < 0.25 ? [] : [0, 11, 24].map((d): Outline => {
    const [x, y] = [way * 21, d - 30 - up * 30];
    return [[x - 11, y - 2], [x + 10, y - 3], [x + 9, y + 2], [x - 10, y + 3]];
  })));
  const { skin, hair, face } = headOf(style, head);
  const onNeck = (o: Outline): Outline => move(o, 0, -276, 0.94);
  const cloth = scarf ? SCARF : [];
  const solid = [coat, ...legs.map((l) => l.trouser), ...boots, ...arm(-1, arms[0]), ...arm(1, arms[1]), ...skin.map(onNeck), ...hair.map(onNeck), ...cloth];
  const dark: readonly Outline[] = [...hair.map(onNeck), ...cloth, ...boots];
  return {
    once: loose(atlas, [{ add: solid, out: [...BELT, ...treads] }], 280),
    twice: loose(atlas, [{ add: dark, out: [...(face ? [onNeck(face)] : []), ...(scarf ? STRIPES : []), ...treads] }], 280),
  };
};

/** Four pictures of somebody walking away. */
export const striding = (atlas: Atlas, style: Style): readonly Figure[] => ([
  { left: 0.8, arms: [[0.42, 0.1], [0.62, 0.5]], hem: -5 },
  { left: 0.1, right: 0.1, arms: [[0.32, 0.1], [0.34, 0.12]] },
  { right: 0.8, arms: [[0.62, 0.5], [0.42, 0.1]], hem: 5 },
  { left: 0.1, right: 0.1, arms: [[0.36, 0.14], [0.3, 0.1]], hem: 1 },
] as const).map((step) => figure(atlas, style, { ...step, scarf: true }));

export const lay = ({ put }: Live, { once, twice }: Figure, x: number, y: number, how: Lie = {}): void => {
  put(once, x, y, how);
  put(twice, x, y, { ...how, twice: true });
};

/** Heads from the side, looking right, on a neck at (0, 0). */
export const PROFILE = pts('-20,4 -18,-14 -30,-26 -38,-44 -37,-64 -28,-82 -10,-92 12,-91 28,-82 36,-68 35,-54 48,-37 35,-31 36,-16 28,-6 14,-4 13,6 22,14 -26,14');
export const SIDE_HAIR: Readonly<Record<Style, readonly Outline[]>> = {
  short: [pts('36,-70 22,-74 14,-66 -2,-68 -10,-56 -8,-42 -18,-32 -22,-18 -32,-24 -42,-44 -42,-68 -32,-88 -12,-100 14,-99 32,-88')],
  long: [pts('36,-72 20,-78 6,-70 -2,-54 -2,-34 6,-14 2,14 -8,38 -30,48 -48,36 -46,8 -52,-16 -46,-40 -46,-68 -34,-90 -12,-101 14,-100 32,-90')],
  bun: [pts('36,-70 18,-76 2,-68 -8,-48 -14,-28 -26,-18 -38,-34 -42,-58 -34,-84 -12,-99 14,-98 32,-88'), move(disc(18, 9, 0.07, 3), -36, -98)],
  curls: curls([[26, -86, 14], [6, -96, 17], [-16, -92, 17], [-34, -76, 16], [-42, -56, 15], [-40, -34, 14], [-28, -20, 12], [-10, -72, 22], [-24, -48, 20], [38, -76, 9]]),
  bald: [],
  headscarf: [pts('37,-72 24,-78 12,-70 6,-52 4,-28 10,-10 28,2 30,16 6,30 -30,32 -48,12 -46,-14 -48,-44 -42,-74 -26,-94 0,-103 22,-98')],
};
const torso = (down: number): Outline => [...pts('18,-2 -24,-2 -46,8 -64,34 -72,76 -76,150'), [-72, down], [44, down], ...pts('52,130 46,60 34,14')];
const ARMS = {
  resting: pts('-34,28 -14,14 8,24 24,64 38,96 92,104 116,102 128,112 120,124 92,126 20,124 -6,104 -28,62'),
  toasting: pts('-34,28 -14,14 6,24 22,58 46,82 72,40 78,16 92,14 98,30 92,50 66,112 42,116 6,102 -20,74'),
  chatting: pts('-34,28 -14,14 6,26 18,64 34,96 60,70 74,64 88,40 98,46 94,66 86,86 48,126 18,124 -10,100 -28,62'),
} as const;
const GLASS = pts('70,-22 100,-24 98,2 90,12 92,20 80,20 82,12 73,4');

interface Guest {
  readonly body: readonly Outline[];
  readonly hair: readonly Outline[];
  readonly arm: readonly Outline[];
}

/** Somebody sitting at a table to the right, with the top of the table 125 below the neck. They end `down` below it. */
export const guest = (style: Style, arm: keyof typeof ARMS, down = 240): Guest => ({
  body: [torso(down), PROFILE, ...SIDE_HAIR[style]],
  hair: SIDE_HAIR[style],
  arm: arm === 'toasting' ? [ARMS[arm], GLASS] : [ARMS[arm]],
});

/** Somebody on a long walk, from the side, feet at (0, 0) and about 350 high, with everything they need on their back. */
const COAT = pts('-22,-278 -44,-264 -52,-226 -48,-170 -58,-110 -64,-80 8,-72 46,-84 42,-130 40,-180 44,-232 32,-264 14,-280');
const PACK = [pts('-42,-266 -80,-268 -106,-246 -112,-190 -106,-140 -74,-128 -48,-138'), pts('-108,-292 -48,-298 -42,-276 -106,-270')];
const STRAPS = [pts('-104,-214 -50,-222 -50,-215 -104,-207'), pts('-84,-296 -76,-297 -74,-272 -82,-271')];
const shank = (hip: number, knee: Point, foot: Point): readonly Outline[] => [
  [[hip - 15, -92], [hip + 17, -92], [knee[0] + 14, knee[1]], [foot[0] + 11, foot[1] - 16], [foot[0] - 12, foot[1] - 16], [knee[0] - 15, knee[1]]],
  [[foot[0] - 14, foot[1] - 26], [foot[0] + 11, foot[1] - 26], [foot[0] + 13, foot[1] - 14], [foot[0] + 32, foot[1] - 8], [foot[0] + 32, foot[1]], [foot[0] - 14, foot[1]]],
];
const STICK = (top: number, end: number): Outline => [[top - 4, -238], [top + 4, -238], [end + 3, 0], [end - 3, 0]];
const REACH = pts('-22,-262 2,-262 22,-232 32,-204 62,-196 72,-202 80,-190 70,-178 34,-176 12,-184 -10,-214');
const HAIL = pts('-22,-262 4,-262 40,-292 60,-344 58,-362 68,-372 80,-358 76,-338 54,-272 14,-228 -10,-226');
const GAITS: readonly { readonly legs: readonly (readonly [number, Point, Point])[]; readonly stick: readonly [number, number] }[] = [
  { legs: [[-10, [-22, -48], [-66, -10]], [4, [32, -52], [44, 0]]], stick: [70, 92] },
  { legs: [[-8, [18, -54], [-14, -24]], [2, [6, -48], [6, 0]]], stick: [70, 62] },
  { legs: [[-10, [24, -52], [38, 0]], [4, [-14, -48], [-58, -10]]], stick: [70, 38] },
  { legs: [[-8, [4, -48], [2, 0]], [2, [26, -54], [-6, -24]]], stick: [70, 78] },
];

const hiker = (atlas: Atlas, style: Style, step: number, hailing = false): Figure => {
  const { legs, stick } = GAITS[step % GAITS.length] ?? { legs: [], stick: [70, 80] as const };
  const onNeck = (o: Outline): Outline => move(o, 0, -276, 0.94);
  const limbs = legs.flatMap(([hip, knee, foot]) => shank(hip, knee, foot));
  const hair = SIDE_HAIR[style].map(onNeck);
  return {
    once: loose(atlas, [{ add: [...limbs, COAT, onNeck(PROFILE), ...hair] }, { add: PACK, gap: 5 }, { add: [hailing ? HAIL : REACH], gap: 5 }, { add: hailing ? [] : [STICK(...stick)] }], 280),
    twice: loose(atlas, [{ add: [...hair, ...PACK, ...limbs.filter((_, i) => i % 2)], out: STRAPS }], 280),
  };
};

export const hiking = (atlas: Atlas, style: Style): { readonly steps: readonly Figure[]; readonly hail: Figure } => ({
  steps: GAITS.map((_, i) => hiker(atlas, style, i)),
  hail: hiker(atlas, style, 1, true),
});
