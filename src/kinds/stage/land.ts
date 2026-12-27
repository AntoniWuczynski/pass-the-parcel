import { box, cut, disc, fringe, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { type Point, TAU, clamp, hash, mix3, wobble } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Air } from './light.js';
import { HORIZON, type Scenery, type Sky, curve } from './scenery.js';

/** Hills, a field and a town. */

// ---------------------------------------------------------------- Trees, for more than one of them

/** A tree for the wings, trunk and all, with its middle at x = 0 and its foot at y = 0. */
class Tree {
  private readonly trunk: Shape;
  private readonly crown: Shape;
  private readonly light: Shape;
  private readonly leaves: Shape;

  constructor(atlas: Atlas) {
    this.trunk = curve(atlas, 'M -26 6 C -14 -70 -18 -160 -22 -250 C -26 -300 -50 -330 -70 -360 L -50 -372 C -30 -350 -16 -330 -8 -310 C -2 -350 0 -390 -4 -430 L 20 -430 C 22 -390 22 -350 24 -320 C 40 -340 56 -352 74 -362 L 84 -344 C 58 -326 40 -300 34 -260 C 28 -170 30 -70 46 6 Z', 300, 26, 2);
    this.crown = curve(atlas, 'M -150 -330 C -176 -380 -150 -430 -106 -436 C -110 -496 -50 -540 0 -516 C 40 -556 112 -530 112 -470 C 160 -460 176 -400 146 -364 C 150 -316 100 -290 62 -306 C 30 -276 -20 -280 -44 -304 C -84 -284 -136 -294 -150 -330 Z', 260, 24, 3);
    this.light = curve(atlas, 'M -112 -372 C -120 -412 -80 -428 -58 -412 C -54 -456 0 -478 26 -448 C 60 -470 96 -444 84 -410 C 60 -424 40 -410 34 -392 C 10 -410 -22 -400 -30 -376 C -56 -392 -90 -392 -112 -372 Z', 170, 20, 4);
    this.leaves = curve(atlas, 'M -60 0 C -52 -10 -40 -8 -34 0 C -28 -12 -14 -12 -8 -2 C 0 -12 14 -10 18 0 C 26 -10 42 -8 46 2 C 54 -4 62 0 60 10 L -60 10 Z', 100, 12, 5);
  }

  draw(p: Paper, a: Air, x: number, y: number, s: number, z: number, mirror: boolean, bark: Look, [dark, bright]: readonly [Look, Look]): void {
    p.push(x, y, wobble(a.t * 0.7, z) * 0.006, s);
    p.put(this.trunk, 0, 0, { z, mirror, ...bark });
    p.put(this.crown, 0, 0, { z: z + 3, on: z - 4, mirror, ...dark });
    p.put(this.light, 0, 0, { z: z + 5, on: z + 3, mirror, ...bright });
    p.put(this.leaves, 6, 4, { z: z + 4, mirror, ...dark });
    p.pop();
  }
}

/** How far a tree may come in from the side. On a narrow stage there is only room for the crown. */
const out = (wide: number): number => Math.max(0, wide - 640) * 0.3;

/** Leaves along the top. */
const canopy = (atlas: Atlas): Shape => curve(atlas, 'M -560 -60 L 560 -60 L 560 6 C 540 26 520 10 508 0 C 490 40 456 40 440 10 C 420 34 392 30 380 8 C 356 52 318 46 304 14 C 280 30 260 24 250 6 C 226 36 196 34 180 8 C 150 20 130 10 120 -4 C 80 20 40 4 0 -10 C -40 4 -84 22 -120 -2 C -134 14 -156 22 -180 8 C -198 38 -230 34 -250 6 C -262 26 -284 28 -304 12 C -320 48 -354 50 -380 8 C -394 32 -420 32 -440 10 C -458 42 -490 38 -508 0 C -522 12 -540 24 -560 6 Z', 420, 20, 7);

// ---------------------------------------------------------------- Hills, with a mill

export const hills = (atlas: Atlas, heaven: () => Sky): Scenery => {
  const sky = heaven();
  const tree = new Tree(atlas);
  const leaves = canopy(atlas);
  const far = curve(atlas, 'M -580 60 C -500 -30 -410 -50 -310 6 C -240 40 -190 20 -110 -44 C -30 -104 60 -80 130 -10 C 190 40 260 -6 330 -60 C 420 -112 500 -50 580 0 L 580 220 L -580 220 Z', 350, 26, 1);
  const near = curve(atlas, 'M -580 30 C -470 -50 -350 -44 -250 14 C -160 56 -60 40 40 -14 C 150 -70 240 -28 330 20 C 420 50 500 20 580 -20 L 580 200 L -580 200 Z', 350, 26, 2);
  const floor = curve(atlas, 'M -580 0 C -400 -28 -200 12 0 -4 C 200 -20 380 18 580 -8 L 580 280 L -580 280 Z', 300, 30, 3);
  const path = curve(atlas, 'M -8 0 C 40 16 -70 44 6 78 C 96 118 -40 160 -110 262 L 70 262 C 90 190 190 130 70 76 C 0 42 70 22 14 0 Z', 260, 18, 4);
  const pine = cut(atlas, [pts('-3,0 -3,-8 -17,-8 -8,-22 -14,-22 -5,-37 -9,-37 0,-56 9,-37 5,-37 14,-22 8,-22 17,-8 3,-8 3,0')], 80);
  const mill = cut(atlas, [pts('-17,0 -11,-62 11,-62 17,0')], 90);
  const hat = curve(atlas, 'M -15 0 C -12 -18 12 -18 15 0 Z', 44, 7, 6);
  const sail = cut(atlas, [pts('-2,4 -2,-52 10,-52 10,-12 2,-12 2,4'), pts('4,-2 52,-2 52,10 12,10 12,2 4,2'), pts('2,-4 2,52 -10,52 -10,12 -2,12 -2,-4'), pts('-4,2 -52,2 -52,-10 -12,-10 -12,-2 -4,-2')], 120);
  const door = curve(atlas, 'M -4 0 L -4 -11 C -3 -16 3 -16 4 -11 L 4 0 Z', 30, 5, 7);
  const tuft = cut(atlas, [pts('-12,2 -10,-9 -6,-1 -2,-15 1,-1 7,-12 7,-1 13,-7 12,2')], 44);
  const fleece = curve(atlas, 'M -20 -8 C -28 -14 -24 -26 -15 -24 C -14 -33 -3 -34 1 -28 C 7 -35 18 -31 17 -23 C 26 -22 27 -10 19 -8 C 14 -2 7 -3 4 -7 C -2 -1 -9 -2 -11 -7 C -14 -4 -18 -4 -20 -8 Z', 80, 6, 8);
  const legs = cut(atlas, [pts('-13,0 -13,-10 -9,-10 -9,0'), pts('9,0 9,-10 13,-10 13,0')], 44);
  const face = curve(atlas, 'M -8 -8 C -10 -16 -4 -20 2 -18 L 9 -20 L 6 -14 C 7 -6 4 2 0 4 C -5 4 -7 -2 -8 -8 Z', 40, 4, 9);
  return {
    lamp: (a) => sky.lamp(a),
    trick: { at: ({ wide }) => ({ x: -wide * 0.1, y: -300, w: wide * 0.34, h: 60 }), sound: 'baa', lasts: 2.6 },
    back: (p, a) => {
      const { tone, lean, t, wide } = a;
      sky.draw(p, a);
      p.put(far, lean * 5, -300, { c: mix3(tone('mint'), a.by(INK.sky, INK.lilac, INK.night), 0.25), z: 8 });
      p.put(near, lean * 9, -262, { c: tone('leaf'), z: 14, on: 8 });
      for (let i = 0; i < 13; i++) {
        const x = (hash(i, 21) - 0.5) * 1000;
        const y = -262 + Math.sin(x * 0.0125 + 1.9) * 30 + hash(i, 22) * 26;
        if (Math.abs(x - wide * 0.24) > 60) p.put(pine, x + lean * 9, y, { c: tone('bottle', i % 3 ? 0 : 0.2), z: 17, on: 14, s: 0.8 + hash(i, 23) * 0.6 });
      }
      const mx = wide * 0.24 + lean * 9;
      const my = -276;
      p.put(mill, mx, my, { c: tone('white'), z: 18, on: 14 });
      p.put(door, mx, my, { c: a.mood.day > 0.5 ? tone('beetroot') : INK.straw, z: 19, on: 18 });
      p.put(hat, mx, my - 60, { c: tone('poppy'), z: 20, on: 18 });
      p.put(sail, mx, my - 64, { c: tone('straw'), z: 24, on: 18, r: t * 0.5 });
      [-0.24, -0.15, -0.06, 0.05].forEach((f, i) => {
        // One after the other, for anybody who is counting them.
        const over = Math.min(1, Math.max(0, a.trick * 2.6 - i * 0.5));
        p.push(f * wide + lean * 9 + over * 12 * Math.sin(over * Math.PI), -278 + Math.abs(i - 1.2) * 5 - Math.sin(over * Math.PI) * 58, Math.sin(over * TAU) * -0.2, 1.05);
        const graze = over ? 0 : 0.5 + wobble(t * 0.5, i) * 0.3;
        p.put(legs, 0, 0, { c: tone('aubergine'), z: 18, on: 14 });
        p.put(fleece, 0, 0, { c: tone('white'), z: 20, on: 14 });
        p.put(face, -20, -17 + graze * 7, { c: tone('aubergine'), z: 22, on: 14, r: graze * -0.4 });
        p.pop();
      });
      p.put(floor, 0, HORIZON, { c: tone('leaf', 0.12), z: 20, on: 14 });
      p.put(path, 20, HORIZON + 4, { c: mix3(tone('straw'), tone('marigold'), 0.3), z: 21, on: 20, shade: 0.5 });
      for (let i = 0; i < 16; i++) p.put(tuft, (hash(i, 31) - 0.5) * wide, HORIZON + 40 + hash(i, 32) * 190, { c: tone('bottle'), z: 22, on: 20, s: 0.7 + hash(i, 33) * 0.6, shade: 0.5 });
    },
    wing: (p, a, pair, side) => {
      const x = side * (a.wide / 2 + 34 - out(a.wide) - (pair ? 0 : 22)) - a.lean * (pair ? 9 : 5);
      tree.draw(p, a, x, pair ? 18 : -150, pair ? 1.08 : 0.86, pair ? 34 : 24, side > 0 !== Boolean(pair), { c: a.tone('beetroot', 0.2) }, pair ? [{ c: a.tone('marigold') }, { c: a.tone('straw') }] : [{ c: a.tone('poppy', 0.1) }, { c: a.tone('marigold') }]);
    },
    border: (p, a) => p.put(leaves, -a.lean * 8, -552, { c: a.tone('poppy', 0.25), z: 34, on: 10 }),
  };
};

// ---------------------------------------------------------------- A field, or a lawn

export const field = (atlas: Atlas, heaven: () => Sky): Scenery => {
  const sky = heaven();
  const tree = new Tree(atlas);
  const wood = curve(atlas, 'M -580 60 L -580 0 C -560 -30 -520 -30 -506 -6 C -490 -40 -440 -44 -424 -10 C -400 -30 -366 -24 -356 2 C -330 -14 -300 -10 -290 8 C -250 -16 -210 -10 -196 10 C -160 0 -120 4 -100 16 L 90 16 C 116 0 150 -4 176 10 C 196 -18 236 -16 250 8 C 268 -34 320 -36 334 0 C 352 -40 412 -46 430 -6 C 450 -26 484 -24 496 0 C 520 -28 566 -24 580 0 L 580 60 Z', 380, 18, 1);
  const hill = curve(atlas, 'M -580 70 C -420 10 -260 0 -80 22 C 100 40 300 -20 580 20 L 580 120 L -580 120 Z', 300, 32, 2);
  const point: Point = [0, HORIZON - 96];
  // Mown up and down, up and down.
  const mown = cut(atlas, Array.from({ length: 6 }, (_, i) => {
    const at = (j: number, y: number): Point => [((i * 2 - 6 + j) * 124 * (y - point[1])) / (20 - point[1]), y];
    return [at(0, HORIZON), at(1, HORIZON), at(1, 20), at(0, 20)];
  }), 420);
  const picket = cut(atlas, [pts('-6,0 -6,-46 0,-56 6,-46 6,0')], 60);
  const stalk = curve(atlas, 'M -2 0 C 2 -30 -4 -50 0 -78 L 3 -78 C 1 -50 6 -30 2 0 Z', 90, 12, 5);
  const petals = curve(atlas, 'M -17 -4 C -22 -20 -6 -26 0 -18 C 6 -26 22 -20 17 -4 C 12 10 -12 10 -17 -4 Z', 46, 7, 6);
  const heart = cut(atlas, [disc(5, 7, 0.08, 7)], 24);
  const grass = cut(atlas, [pts('-40,4 -36,-26 -30,-4 -26,-46 -18,-6 -10,-34 -8,-4 0,-58 6,-6 14,-38 16,-4 26,-50 28,-4 38,-24 40,4')], 100);
  const bird = curve(atlas, 'M -11 -2 C -10 -11 -2 -14 3 -10 C 5 -16 12 -17 14 -12 L 19 -11 L 14 -9 C 14 -2 6 3 -1 2 L -16 8 Z', 50, 5, 8);
  const mound = curve(atlas, 'M -44 8 C -40 -6 -26 -10 -20 -22 C -10 -34 12 -34 20 -22 C 28 -10 40 -6 46 8 Z', 90, 8, 9);
  const crumbs = cut(atlas, [pts('-54,8 -48,2 -42,8'), pts('44,8 52,0 58,8'), pts('-20,-12 -12,-18 -6,-11'), pts('10,-6 18,-14 24,-5')], 80);
  const mole = curve(atlas, 'M -22 10 C -26 -24 -20 -48 0 -50 C 20 -48 26 -24 22 10 Z', 80, 7, 10);
  const paw = curve(atlas, 'M -10 2 L -13 -10 L -7 -5 L -4 -14 L 0 -6 L 5 -13 L 6 -4 L 12 -8 L 9 3 Z', 40, 5, 11);
  const snout = cut(atlas, [disc(7, 9, 0.06, 12, 0.8)], 28);
  const HILL = -0.29;
  return {
    lamp: (a) => sky.lamp(a),
    trick: { at: ({ wide }) => ({ x: HILL * wide, y: -58, w: 104, h: 56 }), sound: 'drop', lasts: 3.4 },
    near: (p, a) => {
      const { tone, t, trick, wide } = a;
      const up = clamp(Math.min(trick / 0.12, (1 - trick) / 0.1));
      p.push(HILL * wide, -52);
      if (up > 0) {
        // Up, a look to both sides, and nothing here for a mole.
        const look = Math.sin(trick * 14) * up;
        const y = -14 + (1 - up) * 46;
        p.put(mole, 0, y, { c: tone('night'), z: 27, on: 18, r: look * 0.08 });
        p.put(snout, look * 7, y - 28, { c: tone('raspberry'), z: 30, on: 27 });
        for (const side of [-1, 1]) {
          p.put(heart, look * 5 + side * 9, y - 39, { c: tone('white'), z: 28, on: 27, s: 0.5, shade: 0 });
          p.put(paw, side * 21, -20 + (1 - up) * 24, { c: tone('pink'), z: 31, on: 27, mirror: side > 0, r: side * 0.2 + Math.sin(t * 8 + side) * 0.08 });
        }
      }
      p.put(mound, 0, 0, { c: tone('beetroot', 0.35), z: 32, on: 18 });
      p.put(crumbs, 0, 0, { c: tone('beetroot', 0.1), z: 33, on: 32, shade: 0.6 });
      p.pop();
    },
    back: (p, a) => {
      const { tone, lean, wide } = a;
      sky.draw(p, a);
      p.put(hill, lean * 4, -300, { c: mix3(tone('mint'), a.by(INK.sky, INK.lilac, INK.night), 0.2), z: 8 });
      p.put(wood, lean * 6, -262, { c: tone('leaf', 0.18), z: 12, on: 8 });
      p.put(wood, lean * 8, -250, { c: tone('bottle'), z: 16, on: 12, mirror: true });
      p.rect(0, HORIZON / 2 + 10, wide + 60, -HORIZON + 20, { c: tone('leaf'), z: 18, on: 16 });
      p.put(mown, 0, 0, { c: mix3(tone('leaf'), tone('mint'), 0.34), z: 18.5, shade: 0 });
      const many = Math.floor(wide / 26);
      for (const y of [-248, -230]) p.rect(0, y, wide, 5, { c: tone('white'), z: 20, on: 18 });
      for (let i = 0; i < many; i++) p.put(picket, (i - (many - 1) / 2) * 26, -212, { c: tone('white'), z: 21, on: 18, s: 0.9, r: (hash(i, 3) - 0.5) * 0.05 });
    },
    wing: (p, a, pair, side) => {
      const x = side * (a.wide / 2 - (pair ? 10 : out(a.wide) - 26)) - a.lean * (pair ? 9 : 5);
      if (!pair) {
        tree.draw(p, a, x, -150, 0.88, 26, side > 0, { c: a.tone('white'), c2: a.tone('aubergine'), pattern: 'wood', repeat: 60 }, [{ c: a.tone('leaf') }, { c: mix3(a.tone('leaf'), a.tone('mint'), 0.4) }]);
        return;
      }
      for (let i = 0; i < 3; i++) p.put(grass, x + side * (i * 30 - 18), 12, { c: a.tone('bottle', i * 0.12), z: 36 + i, on: 18, s: 1.5 - i * 0.12, r: Math.sin(a.t * 0.9 + i) * 0.05 });
      for (let i = 0; i < 5; i++) {
        const [fx, high, r] = [x - side * (i * 17 - 24), 1 + hash(i + side, 41) * 0.75, Math.sin(a.t * 0.9 + i * 0.8) * 0.07 + side * -0.05 * i];
        p.push(fx, 14, r, high);
        p.put(stalk, 0, 0, { c: a.tone('bottle'), z: 38 });
        p.put(petals, 1, -80, { c: a.tone(i % 3 === 1 ? 'white' : 'poppy'), z: 41, on: 36 });
        p.put(heart, 1, -83, { c: a.tone(i % 3 === 1 ? 'marigold' : 'aubergine'), z: 42, on: 41 });
        p.pop();
      }
    },
    // A wire, and the usual people on it.
    border: (p, a) => {
      const dark = mix3(a.tone('aubergine'), INK.night, 0.3);
      const sag = (x: number): number => -508 - 26 * (x / (a.wide / 2)) ** 2;
      const step = a.wide / 10;
      for (let i = 0; i < 10; i++) {
        const [x0, x1] = [-a.wide / 2 + i * step, -a.wide / 2 + (i + 1) * step];
        p.rect((x0 + x1) / 2, (sag(x0) + sag(x1)) / 2, Math.hypot(step, sag(x1) - sag(x0)) + 1, 2.4, { c: dark, z: 24, r: Math.atan2(sag(x1) - sag(x0), step) });
      }
      [-0.3, -0.25, -0.17, 0.08, 0.31].forEach((f, i) => {
        const x = f * a.wide;
        const hop = hash(Math.floor(a.t * 1.6) + i * 17, 6) > 0.9 ? 5 : 0;
        p.put(bird, x, sag(x) - 4 - hop, { c: dark, z: 27, on: 10, mirror: hash(Math.floor(a.t * 0.4) + i * 5, 7) > 0.5, s: 1.1 });
      });
    },
  };
};

// ---------------------------------------------------------------- A town

export const town = (atlas: Atlas, heaven: () => Sky): Scenery => {
  const sky = heaven();
  const skyline = cut(atlas, [pts('-580,200 -580,20 -540,20 -540,-14 -520,-34 -500,-14 -500,30 -440,30 -440,-6 -400,-6 -400,40 -350,40 -350,6 -322,-22 -294,6 -294,44 -230,44 -230,14 -190,14 -190,-40 -178,-74 -166,-40 -166,40 -110,40 -110,18 -60,18 -60,46 0,46 0,4 30,-26 60,4 60,40 120,40 120,-8 170,-8 170,34 222,34 222,-30 240,-78 258,-30 258,40 320,40 320,10 360,10 360,-16 400,-16 400,36 456,36 456,0 484,-28 512,0 512,30 580,30 580,200', 1.4, 2)], 480);
  const fronts = [
    pts('-44,0 -44,-120 -26,-120 -26,-136 -12,-136 -12,-150 12,-150 12,-136 26,-136 26,-120 44,-120 44,0', 1, 3),
    pts('-40,0 -40,-100 0,-146 40,-100 40,0', 1, 4),
    pts('-52,0 -52,-128 52,-128 52,0', 1, 5),
    pts('-38,0 -38,-150 -30,-150 -30,-162 30,-162 30,-150 38,-150 38,0', 1, 6),
  ].map((o) => cut(atlas, [o], 170));
  const roof = cut(atlas, [pts('-58,0 -46,-34 46,-34 58,0', 1, 7)], 120);
  const pane = cut(atlas, [box(13, 19, 0.6, 8)], 34);
  const door = curve(atlas, 'M -9 0 L -9 -24 C -7 -34 7 -34 9 -24 L 9 0 Z', 44, 8, 9);
  const chimney = cut(atlas, [pts('-6,0 -6,-20 -8,-20 -8,-26 8,-26 8,-20 6,-20 6,0')], 40);
  const puff = cut(atlas, [disc(9, 9, 0.1, 10)], 40);
  const facade = cut(atlas, [pts('-90,10 -90,-560 30,-560 30,-540 40,-540 40,-522 30,-522 30,10', 0.8, 11)], 260);
  const awning = cut(atlas, [fringe(110, 44, 6, 14, true)], 130);
  const window = curve(atlas, 'M -20 34 L -20 -20 C -16 -38 16 -38 20 -20 L 20 34 Z', 70, 10, 12);
  const sill = cut(atlas, [box(54, 9, 0.5, 13)], 60);
  const post = cut(atlas, [pts('-9,6 -9,-4 -4,-8 -3,-206 3,-206 4,-8 9,-4 9,6')], 200);
  const glass = cut(atlas, [pts('-14,0 -20,-34 20,-34 14,0')], 60);
  const lid = cut(atlas, [pts('-24,0 -10,-14 10,-14 24,0')], 60);
  const flag = cut(atlas, [pts('-13,0 13,0 0,30')], 46);
  const belfry = cut(atlas, [pts('-31,0 -31,-214 -39,-218 -39,-228 39,-228 39,-218 31,-214 31,0', 0.6, 14)], 190);
  const spire = cut(atlas, [pts('-36,-228 -12,-262 0,-318 12,-262 36,-228', 0.6, 15)], 100);
  const dial = cut(atlas, [disc(23, 16, 0.02, 16)], 70);
  const pointer = cut(atlas, [pts('-2,3 -1.8,-17 1.8,-17 2,3')], 34);
  const pigeon = curve(atlas, 'M -16 0 C -12 -7 -2 -8 5 -5 L 13 -9 L 12 -3 L 20 0 C 10 4 -4 6 -16 0 Z M -3 -4 C 0 -18 8 -24 16 -26 C 14 -16 10 -8 6 -3 Z', 50, 4, 17);
  const TOWER = 0.31;
  const ROW = [['pink', 0, 1], ['straw', 1, 0], ['cornflower', 2, 1], ['white', 3, 0], ['poppy', 1, 0], ['mint', 0, 1], ['lilac', 2, 1], ['marigold', 3, 0], ['tissue', 1, 0], ['leaf', 0, 1], ['sky', 2, 1]] as const;
  const lit = (a: Air, n: number): boolean => a.mood.day < 0.5 && hash(n + Math.floor(a.t / 5 + hash(n, 9)) * 57, 8) > 0.36;
  return {
    lamp: (a) => sky.lamp(a),
    trick: { at: ({ wide }) => ({ x: TOWER * wide, y: HORIZON - 182, w: 84, h: 110 }), sound: 'bell', lasts: 2.8 },
    back: (p, a) => {
      const { tone, lean, wide, t } = a;
      sky.draw(p, a);
      p.put(skyline, lean * 4, -330, { c: mix3(tone('lilac'), a.by(INK.sky, INK.lilac, INK.night), 0.3), z: 9 });
      const [bx, by0] = [TOWER * wide + lean * 6, HORIZON + 4];
      const swing = Math.sin(a.trick * 40) * (a.trick ? 1 - a.trick : 0);
      p.put(belfry, bx, by0, { c: tone('straw'), z: 12, on: 7 });
      p.put(spire, bx, by0, { c: tone('bottle'), z: 14, on: 12 });
      p.put(dial, bx, by0 - 182, { c: a.mood.day > 0.5 ? tone('white') : INK.straw, z: 14, on: 12, r: swing * 0.12 });
      p.put(pointer, bx, by0 - 182, { c: INK.night, z: 15, on: 14, r: t * 0.06 + 0.6 });
      p.put(pointer, bx, by0 - 182, { c: INK.night, z: 15, on: 14, r: t * 0.72, s: 1.1 });
      if (a.trick) for (let i = 0; i < 7; i++) {
        const u = clamp(a.trick * 1.3 - i * 0.05);
        const way = i % 2 ? 1 : -1;
        const [fx, fy] = [bx + way * (14 + u * (150 + hash(i, 61) * 330)), by0 - 226 - Math.sin(u * 2) * (70 + hash(i, 62) * 90)];
        if (u > 0 && u < 1) p.put(pigeon, fx, fy, { c: tone(i % 3 ? 'snow' : 'lilac'), z: 28, on: 8, mirror: way < 0, rx: Math.sin(Math.floor(t * 12) * 1.9 + i) * 0.8, s: 1.1 });
      }
      ROW.forEach(([ink, kind, topped], i) => {
        const x = (i - 5) * 88 + (hash(i, 51) - 0.5) * 8 + lean * 8;
        if (Math.abs(x) > wide / 2 + 60) return;
        const [front, s] = [fronts[kind], 0.98 + hash(i, 52) * 0.22];
        const y = HORIZON + 6;
        const z = 15 + (i % 2) * 3;
        const top = [150, 124, 128, 162][kind] ?? 130;
        if (i % 3 === 0) {
          p.put(chimney, x + 24 * s, y - (top - 14) * s, { c: tone('beetroot'), z: z - 1, on: 9 });
          for (let k = 0; k < 3; k++) {
            const u = (t * 0.24 + k / 3 + hash(i, 5)) % 1;
            p.put(puff, x + 24 * s + u * 22 + Math.sin(u * 7) * 5, y - (top + 14) * s - u * 62, { c: a.by(INK.white, INK.tissue, mix3(INK.petrol, INK.lilac, 0.4)), z: 12, s: 0.6 + u, a: 1 - u ** 3 });
          }
        }
        if (front) p.put(front, x, y, { c: tone(ink), z, on: 9, s });
        if (topped && kind === 2) p.put(roof, x, y - 127 * s, { c: tone('beetroot'), z: z + 2, on: z, s });
        for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c++) {
          if ((r === 2 && c === 0) || (kind === 1 && r === 0 && c)) continue;
          p.put(pane, x + c * 24 * s, y + (-104 + r * 34) * s, { c: lit(a, i * 11 + r * 3 + c) ? INK.straw : a.by(INK.petrol, mix3(INK.petrol, INK.lilac, 0.3), INK.night), z: z + 1, on: z, shade: 0.4, s });
        }
        p.put(door, x, y, { c: tone(ink === 'poppy' ? 'night' : 'beetroot'), z: z + 1, on: z, s });
      });
      p.rect(0, HORIZON / 2 + 10, wide + 60, -HORIZON + 20, { c: tone('lilac', 0.34), c2: tone('lilac', 0.5), pattern: 'bricks', repeat: 26, z: 22, on: 15 });
      p.rect(0, HORIZON + 9, wide + 60, 15, { c: tone('snow'), z: 23, on: 20 });
    },
    wing: (p, a, pair, side) => {
      const x = side * (a.wide / 2 + (pair ? 34 : 6)) - a.lean * (pair ? 9 : 5);
      const [z, s, y] = pair ? [36, 1.05, 20] : [26, 0.92, -140];
      const m = side > 0;
      p.push(x, y, 0, s);
      p.put(facade, 0, 0, { c: a.tone(pair ? (m ? 'petrol' : 'raspberry') : m ? 'marigold' : 'cornflower'), z, on: 10, mirror: m });
      for (let i = 0; i < 3; i++) {
        p.put(window, side * 18 - side * 14, -470 + i * 130, { c: lit(a, i * 5 + side + pair * 3) ? INK.straw : a.by(INK.petrol, INK.night, INK.night), z: z + 1, on: z });
        p.put(sill, side * 4, -432 + i * 130, { c: a.tone('white'), z: z + 4, on: z });
      }
      p.put(awning, -side * 2, -118, { c: a.tone('white'), c2: a.tone(m ? 'leaf' : 'poppy'), pattern: 'stripes', repeat: 34, z: z + 9, on: z });
      p.pop();
      if (pair || !m) return;
      const lx = x - side * 62;
      p.put(post, lx, -112, { c: a.tone('night'), z: 30, on: 20 });
      p.put(glass, lx, -318, { c: a.mood.day > 0.5 ? a.tone('sky') : INK.straw, z: 31, on: 20 });
      p.put(lid, lx, -350, { c: a.tone('night'), z: 32, on: 20 });
    },
    // Somebody has something to celebrate, or never took it down.
    border: (p, a) => {
      const many = Math.round(a.wide / 40);
      const inks = ['poppy', 'white', 'straw', 'cornflower', 'pink', 'leaf'] as const;
      for (let i = 0; i <= many; i++) {
        const f = i / many - 0.5;
        const y = -536 + 44 * Math.cos(f * Math.PI);
        p.put(flag, f * a.wide, y, { c: a.tone(inks[i % inks.length] ?? 'white'), z: 28, on: 10, r: Math.sin(a.t * 1.3 + i * 0.9) * 0.14 + f * -0.4 });
      }
    },
  };
};
