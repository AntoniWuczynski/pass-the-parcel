import { type Outline, disc, move, pts, star } from '../../../cut.js';
import { STYLES } from '../../../looks.js';
import { type Point, TAU, clamp, hash } from '../../../math.js';
import type { Atlas } from '../../../sdf.js';
import { type Drawn, type Live, type Picture, type Snip, loose } from '../cuts.js';
import { type Style, figure, guest, lay } from '../people.js';

/** A long table laid for many people, seen from the end where one chair is still free. */

/** Everything runs towards this point. The table top lies 550 below the eye, and one step into the depth is 825 long. */
const [EX, EY, EYE, DEEP] = [400, 316, 560, 825];
const FAR = 4.1;
const HALF = 282;

/** A place in the room: how far to the right, how deep, and how high above the table. */
const at = (x: number, z: number, up = 0): Point => [EX + x / z, EY + (EYE - up) / z];
/** Something standing on the table or beside it, drawn at its full size. */
const stand = (outline: Outline, x: number, z: number, up = 0, flip = false): Outline => {
  const [px, py] = at(x, z, up);
  return outline.map(([ox, oy]) => [px + ((flip ? -1 : 1) * ox) / z, py + oy / z]);
};
/** A flat round thing on the table. */
const round = (x: number, z: number, r: number, seed = 1): Outline => {
  const [px, py] = at(x, z);
  return disc(1, 13, 0.02, seed).map(([ox, oy]) => [px + (ox * r) / z, py + (oy * r * EYE) / DEEP / z ** 2]);
};
const strip = (from: number, to: number): Outline => [at(from, 1), at(from, FAR), at(to, FAR), at(to, 1)];

/** Where one stripe of the cloth ends and the next one begins. The outermost ones are red. */
const SEAMS = [-HALF, -222, -160, -84, 84, 160, 222, HALF] as const;
const STRIPES = SEAMS.slice(1).map((to, i) => [SEAMS[i] ?? to, to] as const);
const RED = STRIPES.filter((_, i) => i % 2 === 0);
const FALL = 92;
/** The cloth hangs over the end of the table, with a zigzag cut along it. */
const hanging = (from: number, to: number, fold = 7): Outline => {
  const [x0, y0] = at(from, 1);
  const [x1] = at(to, 1);
  const teeth = Math.round((x1 - x0) / 38);
  const edge = Array.from({ length: teeth * 2 + 1 }, (_, i): Point => [x1 - ((x1 - x0) * i) / (teeth * 2), y0 + FALL + (i % 2 ? 16 : 0)]);
  return [[x0, y0 + fold], [x1, y0 + fold], ...edge];
};

const SEATS = [1.2, 1.62, 2.1, 2.66, 3.3] as const;
const PLATES = SEATS.flatMap((z) => [-191, 191].map((x) => ({ x, z: z + 0.04 })));
const LAMPS = [1.34, 1.72, 2.2, 2.8, 3.55].flatMap((z, i) => [-1, 1].map((way) => ({ x: way * 424, z: z + (way > 0 ? 0.1 : 0), i })));
const HANGS = 936;
const lampAt = ({ x, z }: { readonly x: number; readonly z: number }): Point => at(x, z, HANGS);

const row = (way: 1 | -1, seed: number): { readonly once: readonly Snip[]; readonly twice: readonly Snip[] } => {
  const arms = ['resting', 'toasting', 'chatting'] as const;
  // The furthest first, so that everybody stands out from whoever sits behind them.
  const people = SEATS.map((z, i) => ({ z, who: guest(STYLES[(i * 5 + seed) % STYLES.length] ?? 'short', arms[(i + seed) % 3] ?? 'resting', i ? 240 : 460) })).reverse();
  const placed = (list: readonly Outline[], z: number): readonly Outline[] => list.map((o) => stand(move(o, 0, -132, 1.32), way * -(HALF + 74), z, 0, way < 0));
  return {
    once: people.flatMap(({ z, who }) => [who.body, who.arm].map((list): Snip => ({ add: placed(list, z), gap: 6 / z }))),
    twice: people.flatMap(({ z, who }) => [{ out: placed([...who.body, ...who.arm], z) }, { add: placed(who.hair, z), out: placed(who.arm, z) }]),
  };
};

const LOAF = pts('-74,0 -80,-26 -66,-50 -34,-62 8,-64 44,-58 70,-42 80,-18 72,0');
const SLITS = [pts('-46,-44 -38,-50 -22,-20 -30,-16'), pts('-10,-50 -1,-52 12,-22 4,-18'), pts('28,-48 36,-46 46,-20 38,-16')];
const CANDLE = pts('-9,0 -8,-96 8,-97 9,0');
const FOOT = pts('-26,0 -22,-10 22,-11 27,0');
const FLAMES = [pts('0,-104 -12,-122 -2,-152 9,-138 12,-118'), pts('1,-104 -11,-118 -7,-134 5,-150 11,-124')];
const FRUIT = [[-34, -52, 20], [0, -58, 22], [34, -50, 19], [16, -78, 18], [-18, -80, 17]].map(([x = 0, y = 0, r = 1], i) => move(disc(r, 9, 0.05, i + 2), x, y));
const BOWL = pts('-66,-44 66,-46 54,-14 30,0 -30,0 -55,-14');

/** The free chair, seen from behind. */
const CHAIR = {
  posts: [pts('250,770 272,766 282,1000 254,1000'), pts('528,766 550,770 546,1000 518,1000'), pts('246,756 262,742 276,752 274,772 248,774'), pts('524,752 538,742 554,756 552,774 526,772')],
  slats: [pts('268,796 330,784 400,780 470,784 532,796 530,832 470,822 400,818 330,822 270,832'), pts('270,868 400,856 530,868 528,900 400,890 272,900'), pts('272,936 400,926 528,936 526,966 400,958 274,966')],
};

/** Two hills with a gap between them, so that the light falls on whoever stands there. */
const HILLS = pts('0,322 60,306 130,308 196,330 250,366 292,408 326,436 400,446 474,436 512,404 548,358 604,322 670,300 740,298 800,312');
const TREES = [
  pts('0,120 30,98 66,112 98,100 124,130 160,136 164,176 188,200 170,236 178,270 142,284 120,314 86,304 60,322 34,306 0,318'), pts('30,300 54,298 62,470 20,470'),
  pts('800,176 772,152 744,168 712,164 694,194 664,206 672,244 654,270 680,296 704,294 726,318 754,308 778,322 800,308'), pts('744,304 764,306 772,470 736,470'),
];
/** The far end of the string is small, the near end is large. */
const burst = ([x, y]: Point, z: number, seed: number): Outline => move(star(9, 62 / z, 40 / z, 0.05, seed), x, y);

const draw = (atlas: Atlas, style: Style): Picture => {
  const wires = [-1, 1].flatMap((way) => {
    const points = [{ x: way * 424, z: 1.06 }, ...LAMPS.filter((l) => Math.sign(l.x) === way)];
    return points.slice(1).map((to, i): Outline => {
      const from = points[i] ?? to;
      const [a, b] = [lampAt(from), lampAt(to)];
      const sag: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 26 / to.z];
      const w = 3.4 / to.z + 0.8;
      return [[a[0], a[1] - w], [sag[0], sag[1] - w], [b[0], b[1] - w], [b[0], b[1] + w], [sag[0], sag[1] + w], [a[0], a[1] + w]];
    });
  });
  const glows = LAMPS.map((l, i) => burst(lampAt(l), l.z, i + 3));
  const bulb = loose(atlas, [{ add: [move(disc(27, 9, 0.05, 2), 0, 0), pts('-9,-40 9,-41 10,-22 -10,-22')] }], 64);
  const flames = FLAMES.map((f) => loose(atlas, [{ add: [f] }], 48));
  const arms = { open: [[1.5, 1.95], [1.5, 1.95]], up: [[1.9, 2.7], [1.9, 2.7]], wave: [[2.1, 2.5], [2.1, 3.3]] } as const;
  const host = { rest: figure(atlas, style, { arms: arms.open, head: 'front' }), up: figure(atlas, style, { arms: arms.up, head: 'front' }), wave: figure(atlas, style, { arms: arms.wave, head: 'front' }) };
  const [left, right] = [row(1, 0), row(-1, 2)];
  const dishes = [round(0, 1.5, 104, 4), round(0, 2.75, 96, 5)];

  const candles = [2.06] as const;
  const lights = (f: Live): void => {
    // Whoever touches the picture sends the light once along the string.
    LAMPS.forEach((l, i) => {
      const since = f.touched - l.i * 0.14;
      const [x, y] = lampAt(l);
      if (since > 0 && since < 0.32) return;
      f.put(bulb, x, y, { s: 1.12 / l.z, r: f.t > 0 ? Math.sin(f.t * 1.4 + i) * 0.12 : 0 });
    });
    candles.forEach((z, i) => {
      const flame = flames[Math.floor(f.t * 6 + i) % 2];
      const [x, y] = at(0, z);
      if (flame) f.put(flame, x, y, { s: 1 / z });
    });
  };
  const hosting = (f: Live): void => {
    const [x, y] = at(0, FAR + 0.12, -430);
    const t = f.t % 9;
    const pose = f.touched < 2.4 ? (f.touched % 0.6 < 0.3 ? host.up : host.wave) : t > 3 && t < 5.4 ? (t % 0.8 < 0.4 ? host.wave : host.up) : host.rest;
    f.under(at(0, FAR)[1] + 1);
    lay(f, pose, x, y, { s: 0.74 });
    f.under();
  };

  return {
    bits: [
      { rank: 1, once: [{ add: [move(disc(178, 19, 0.014, 6), 400, 318)] }] },
      { rank: 4, into: 2, once: [{ add: [pts('0,0 800,0 800,120 716,142 640,150 560,176 470,204 400,238 330,286 270,344 200,372 110,378 0,386')], out: [...glows, ...wires] }] },
      { rank: 6, into: 3, once: [{ add: TREES, out: [...glows, ...wires] }] },
      { rank: 3, once: [{ add: [[...HILLS, [800, 1000], [0, 1000]]], out: [strip(-HALF, HALF), ...STRIPES.map(([a, b]) => hanging(a, b, 0))] }] },
      { rank: 5, into: 0, live: hosting },
      { rank: 5, into: 2, once: right.once, twice: right.twice, fine: 0.62 },
      { rank: 2, once: left.once, twice: left.twice, fine: 0.62 },
      {
        rank: 0, fine: 0.62,
        once: [{ add: RED.flatMap(([a, b]) => [strip(a, b), hanging(a, b)]), out: [...PLATES.map((p, i) => round(p.x, p.z, 74, i)), ...dishes] }, { add: PLATES.map((p, i) => round(p.x, p.z, 64, i + 20)), out: PLATES.map((p, i) => round(p.x, p.z, 52, i + 40)) }, { add: dishes, out: [round(0, 1.5, 92, 6), round(0, 2.75, 84, 7)] }],
      },
      {
        rank: 1, live: lights, fine: 0.62,
        once: [{ add: [stand(LOAF, 0, 1.5), ...candles.flatMap((z) => [stand(CANDLE, 0, z), stand(FOOT, 0, z)]), stand(BOWL, 0, 2.75), ...FRUIT.map((f) => stand(f, 0, 2.75))], out: SLITS.map((s) => stand(s, 0, 1.5)) }],
      },
      { rank: 7, into: 2, over: true, once: [{ add: [...CHAIR.posts, ...CHAIR.slats] }] },
    ],
    goose: (t) => {
      const up = clamp((t - 1.6) / 0.7) ** 0.5;
      if (up <= 0) return null;
      return { x: 440, y: 1012 + (1 - up) * 330, size: 292, how: { pose: 'peek', z: 3, r: Math.sin(t * 0.8) * 0.03 } };
    },
    light: (t) => [
      { x: 400, y: 330, r: 330, ink: 'marigold', a: 0.14 + Math.sin(t * 0.7) * 0.05 },
      ...LAMPS.filter((l) => l.z < 3).map((l, i) => { const [x, y] = lampAt(l); return { x, y, r: 150 / l.z, ink: 'straw' as const, a: 0.16 + 0.05 * Math.sin(t * 2 + hash(i) * TAU) }; }),
    ],
  };
};

export const table: Drawn = { inks: ['poppy', 'marigold', 'cornflower', 'mint', 'lilac', 'raspberry', 'leaf', 'petrol'], draw };
