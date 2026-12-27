import { type Outline, along, box, cut, disc, fringe, mirror, move, pts, star } from '../../cut.js';
import { type Point, TAU, lerp } from '../../math.js';
import type { Atlas, Shape } from '../../sdf.js';

/** Every piece a folk-art puppet theatre is glued together from. */

/** Half the width of the stage, the top of the belt, the edge in front of it and the top of the arch. */
export const STAGE = { half: 232, road: -184, floor: -112, top: -486 } as const;

/** A pointed arch standing on (0, 0). `rise` is the height of the curved part. */
const lancet = (w: number, h: number, rise = w * 0.72): Outline => {
  const side: readonly Point[] = [[0.5, 0], [0.47, 0.36], [0.37, 0.67], [0.2, 0.89]];
  const right = side.map(([x, y]): Point => [x * w, rise - h - y * rise]);
  return [[-w / 2, 0], ...mirror(right), [0, -h], ...right.toReversed(), [w / 2, 0]];
};

/** The wide opening of the stage, its foot at `foot`. `lobes` gives it a scalloped edge. */
const opening = (half: number, spring: number, top: number, foot: number, lobes = 0): Outline => {
  const n = lobes ? lobes * 4 : 15;
  const arc = Array.from({ length: n + 1 }, (_, i): Point => {
    const a = Math.PI * (1 - i / n);
    const bite = lobes ? [0, 9, 12, 9][i % 4] ?? 0 : 0;
    const peak = 1 + 0.07 * (1 - Math.abs(Math.cos(a))) ** 3;
    const inset = lobes ? bite - 12 : 0;
    return [Math.cos(a) * (half + inset), spring - Math.sin(a) * (spring - top + inset) * (peak / 1.07)];
  });
  return [[-half, foot], [-half, spring], ...arc.slice(1, -1), [half, spring], [half, foot]];
};

/** Half of a symmetrical silhouette, from the foot upwards, folded over. */
const folded = (list: string, k = 1): Outline => {
  const right = pts(list).map(([x, y]): Point => [x * k, y]);
  return [...mirror(right), ...right.toReversed()];
};

const petals = (n: number, long: number, wide: number, from: number): Outline[] =>
  Array.from({ length: n }, (_, i) => move([[from, 0], [lerp(from, long, 0.45), -wide], [long * 0.93, -wide * 0.5], [long, 0], [long * 0.93, wide * 0.5], [lerp(from, long, 0.45), wide]], 0, 0, 1, (i / n) * TAU - TAU / 4));

/** The wall that hides the foot of a roof. Every second merlon is taller. */
const battlement = (w: number, h: number, n: number): Outline => {
  const step = w / (n * 2 - 1);
  const out: Point[] = [[-w / 2, 0]];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + i * 2 * step;
    const top = -h * (i % 2 ? 0.82 : 1);
    out.push([x, top + 4], [x + step / 2, top - 3], [x + step, top + 4]);
    if (i < n - 1) out.push([x + step, -h * 0.45], [x + step * 2, -h * 0.45]);
  }
  out.push([w / 2, 0]);
  return out;
};

const ONION = '30,0 47,-14 53,-32 44,-50 25,-64 12,-78 5,-100 0,-116';
const BULB = '46,0 64,-14 68,-34 56,-54 32,-68 20,-80';
const SPIRE = '50,0 40,-26 31,-70 21,-130 11,-190 0,-246';

export const make = (atlas: Atlas) => {
  const one = (o: Outline, res: number): Shape => cut(atlas, [o], res);
  const curve = (d: string, res: number, step = 9): Shape => cut(atlas, along(d, step, 0.5, 5), res);
  const glass = (w: number, h: number) => {
    const light = lancet(w * 0.36, h * 0.6);
    return {
      w, h,
      frame: one(lancet(w + 18, h + 15), 150),
      pane: one(lancet(w * 0.42, h * 0.64), 90),
      eye: one(disc(w * 0.19, 8, 0.02, 4), 40),
      tracery: cut(atlas, [lancet(w, h), move(light, -w * 0.225, -5), move(light, w * 0.225, -5), move(disc(w * 0.145, 8, 0.02, 4), 0, -h * 0.745)], 170),
    };
  };
  const lace = (() => {
    const w = 740;
    const holes: Outline[] = [];
    for (const side of [-1, 1]) {
      let x = 62;
      for (const [i, step] of [58, 40, 58, 40, 58, 40].entries()) {
        const at = side * (x + step / 2);
        if (i % 2) holes.push(move(pts('0,-19 8,-7 2,0 8,7 0,19 -8,7 -2,0 -8,-7'), at, 0));
        else {
          holes.push(move(pts('0,19 -13,13 -21,-1 -19,-17 -8,-6 0,-19 8,-6 19,-17 21,-1 13,13'), at, 0));
        }
        x += step;
      }
    }
    return [box(w, 50), ...holes];
  })();
  const { half } = STAGE;
  const front = (inner: number, top: number, lobes = 0): Outline[] => [box(536, 416).map(([x, y]): Point => [x, y - 316]), opening(inner, -364, top, STAGE.floor - 0.5, lobes)];
  return {
    face: cut(atlas, front(half + 17, -498), 560),
    dark: cut(atlas, front(half + 9, -492), 460),
    lobed: cut(atlas, front(half, STAGE.top, 11), 560),
    swag: one(pts('-62,-6 62,-6 58,10 44,30 22,42 0,46 -22,42 -44,30 -58,10'), 120),
    swagTrim: one(pts('-62,2 -58,12 -44,32 -22,44 0,48 22,44 44,32 58,12 62,2 66,12 50,40 26,55 0,60 -26,55 -50,40 -66,12'), 130),
    drape: one(pts('-26,0 30,0 26,60 14,120 0,168 -4,184 6,204 14,250 16,316 -26,316'), 220),
    knot: one(pts('-24,-8 8,-9 14,0 7,9 -24,8'), 50),
    tassel: one(pts('-3,-14 3,-14 5,-2 9,16 -9,16 -5,-2'), 36),

    large: glass(76, 144),
    small: { frame: one(lancet(40, 78), 90), pane: one(lancet(27, 66), 80) },
    slit: one(lancet(15, 32), 44),
    niche: one(lancet(88, 124, 52), 150),
    nicheFrame: one(lancet(108, 141, 62), 170),
    shutter: one([...lancet(88, 124, 52).filter(([x]) => x <= 0).map(([x, y]): Point => [x + 44, y]), [44, 0]], 130),
    fringe1: one(fringe(158, 24, 9, 14), 170),
    fringe2: one(fringe(146, 24, 7, 15, true), 170),
    fringe3: one(fringe(124, 20, 9, 12), 140),
    gallery: one(battlement(140, 26, 7), 160),
    crest: one(battlement(150, 20, 9), 160),

    spire: one(folded(SPIRE), 270),
    spireMid: one(folded(SPIRE, 0.56), 250),
    spireThin: one(folded(SPIRE, 0.16), 240),
    crown: one(pts('-33,0 -39,-26 -26,-14 -18,-34 -8,-15 0,-40 8,-15 18,-34 26,-14 39,-26 33,0'), 100),
    turretRoof: one(folded('15,0 9,-22 4,-48 0,-74'), 90),
    bulb: one([...folded(BULB)], 170),
    bulbMid: one([...folded(BULB, 0.58)], 140),
    bulbThin: one([...folded(BULB, 0.18)], 130),
    onion: one(folded(ONION), 170),
    onionMid: one(folded(ONION, 0.58), 150),
    onionThin: one(folded(ONION, 0.18), 140),
    ball: one(disc(8, 8, 0.04, 3), 30),
    pennant: one(pts('0,-9 44,-6 31,0 45,7 0,9'), 60),

    gable: one(folded('250,0 250,-22 222,-22 222,-44 190,-50 172,-74 176,-92 158,-104 140,-96 134,-78 112,-74 84,-92 70,-124 74,-146 62,-150'), 420),
    gableTrim: cut(atlas, [folded('236,-8 236,-14 212,-16 210,-34 182,-40 164,-66 148,-86 128,-68 106,-62 76,-82 60,-116 60,-140 58,-142'), folded('214,-8 200,-28 176,-32 156,-54 146,-68 124,-58 102,-50 68,-72 50,-104 50,-130 40,-131')], 420),
    arcade: cut(atlas, [box(112, 92).map(([x, y]): Point => [x, y - 46]), move(lancet(56, 74, 40), 0, -7)], 150),
    arcadeBack: one(lancet(66, 80, 44), 90),
    bell: one(folded('26,0 23,-7 17,-17 15,-32 9,-41 3,-44'), 80),
    clapper: one(disc(6, 7, 0.05, 6), 24),
    star: one(star(8, 48, 21, 0.02, 2), 130),
    starMid: one(star(8, 34, 15, 0.02, 3), 100),
    starEye: one(disc(11, 8, 0.05, 5), 34),

    dial: one(disc(47, 16, 0.02, 3), 130),
    dialFace: one(disc(38, 14, 0.02, 5), 110),
    dialRays: cut(atlas, petals(12, 56, 9, 38), 170),
    zone: one(pts('-9,-34 -5,-36 5,-36 9,-34 6,-23 -6,-23'), 40),
    needle: one(pts('-4,8 4,8 1.8,-24 0,-31 -1.8,-24'), 46),

    cock: curve('M 22 -92 C 32 -100 45 -94 47 -84 L 61 -77 L 47 -73 C 46 -62 54 -52 50 -36 C 45 -18 26 -8 4 -11 C -16 -14 -29 -26 -31 -44 C -15 -42 0 -48 8 -60 C 14 -70 12 -84 22 -92 Z', 170, 7),
    comb: one(pts('16,-90 12,-104 21,-100 24,-113 32,-102 40,-110 42,-97 47,-92 30,-88'), 60),
    wattle: one(pts('42,-72 49,-72 50,-60 44,-54 40,-62'), 30),
    wing: cut(atlas, [pts('30,-46 26,-28 8,-20 -14,-24 -30,-40 -12,-40 4,-46 16,-56'), pts('20,-40 8,-28 -8,-31 6,-38')], 90),
    plume: curve('M 4 6 C -14 -20 -34 -44 -72 -48 C -78 -40 -78 -32 -72 -24 C -48 -24 -26 -8 -4 14 Z', 110, 8),
    legs: one(pts('-3,-14 3,-14 3,-2 14,-2 14,2 -8,2 -8,-2 -3,-2'), 40),

    bloom: cut(atlas, petals(8, 32, 8, 7), 110),
    bloomMid: cut(atlas, petals(8, 21, 5, 4), 80),
    leaf: cut(atlas, [pts('0,0 10,-16 34,-28 62,-26 50,-8 26,4'), pts('14,-8 34,-18 48,-19 30,-7')], 90),

    lace: cut(atlas, lace, 760),
    skirt: one(fringe(772, 34, 22, 18, true), 620),
    heart: one(pts('0,30 -30,4 -34,-14 -22,-26 -8,-24 0,-12 8,-24 22,-26 34,-14 30,4'), 90),
    heartMid: one(pts('0,18 -17,2 -19,-9 -12,-15 -4,-13 0,-6 4,-13 12,-15 19,-9 17,2'), 60),
    wheel: one(disc(35, 14, 0.02, 8), 110),
    spokes: cut(atlas, petals(6, 28, 8, 7), 90),
    hub: one(disc(8, 7, 0.05, 9), 30),
    trumpet: one(pts('0,-2.5 34,-3 44,-9 47,0 44,9 34,3 0,2.5'), 60),
  };
};

export type Parts = ReturnType<typeof make>;
