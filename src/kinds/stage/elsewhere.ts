import { along, box, cut, disc, fringe, pts, star, together } from '../../cut.js';
import { INK } from '../../ink.js';
import { type RGB, TAU, clamp, hash, lerp, mix3, wobble } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas } from '../../sdf.js';
import type { Air } from './light.js';
import { HORIZON, type Scenery, type Sky, curve, strings } from './scenery.js';

/** The seaside, a room, the moon, and nowhere in particular. */

/** A floor of planks, running away towards the back. */
const boards = (p: Paper, { wide, tone }: Air, z: number, on: number): void => {
  p.rect(0, HORIZON / 2 + 12, wide + 60, -HORIZON + 14, { c: tone('marigold', 0.18), z, on });
  const planks = 14;
  for (let i = 0; i <= planks; i++) {
    const f = i / planks - 0.5;
    const [x0, x1] = [f * wide * 0.92, f * wide * 1.5];
    p.rect((x0 + x1) / 2, HORIZON / 2 + 12, 2.4, Math.hypot(x1 - x0, HORIZON) + 12, { c: tone('beetroot', 0.2), z: z + 0.4, shade: 0, r: Math.atan2(x0 - x1, -HORIZON) });
  }
};

// ---------------------------------------------------------------- The seaside, with waves on a crank

export const sea = (atlas: Atlas, heaven: () => Sky): Scenery => {
  const sky = heaven();
  const PERIOD = 96;
  const wave = curve(atlas, `M -624 0 ${'c 28 0 44 -14 56 -30 c 10 -13 31 -11 33 3 c 1 10 -9 14 -15 9 c 1 11 10 18 22 18 '.repeat(13)} L 624 74 L -624 74 Z`, 700, 7, 1);
  const sand = curve(atlas, 'M -580 14 C -460 -14 -330 6 -200 0 C -60 -8 60 14 200 4 C 340 -8 460 12 580 -6 L 580 180 L -580 180 Z', 300, 26, 2);
  const cliff = curve(atlas, 'M -120 10 L -120 -250 C -96 -262 -84 -236 -62 -240 C -40 -244 -36 -206 -18 -196 C 2 -186 -4 -150 16 -138 C 40 -126 30 -84 52 -70 C 72 -58 64 -24 92 10 Z', 210, 16, 3);
  const chalk = curve(atlas, 'M -120 -250 C -96 -262 -84 -236 -62 -240 C -40 -244 -36 -206 -18 -196 L -34 -180 C -50 -186 -56 -216 -74 -212 C -92 -210 -100 -226 -120 -222 Z', 130, 12, 4);
  const tower = cut(atlas, [pts('-20,0 -13,-128 13,-128 20,0', 0.6, 5)], 150);
  const rail = cut(atlas, [box(40, 7, 0.4, 6)], 44);
  const lantern = cut(atlas, [box(20, 24, 0.4, 7)], 40);
  const dome = curve(atlas, 'M -17 0 C -14 -20 14 -20 17 0 Z', 44, 8, 8);
  const beam = cut(atlas, [pts('0,-3 340,-46 340,46 0,3')], 140);
  const hut = cut(atlas, [pts('-48,0 -48,-150 48,-150 48,0', 0.8, 9)], 130);
  const roof = cut(atlas, [pts('-60,-142 0,-206 60,-142 52,-134 0,-188 -52,-134', 0.8, 10)], 110);
  const gable = cut(atlas, [pts('-50,-146 0,-196 50,-146', 0.6, 11)], 90);
  const door = cut(atlas, [pts('-20,0 -20,-108 20,-108 20,0', 0.6, 12)], 110);
  const heart = curve(atlas, 'M 0 8 C -14 -4 -10 -14 0 -7 C 10 -14 14 -4 0 8 Z', 36, 5, 13);
  const gull = curve(atlas, 'M -44 -8 C -30 -24 -12 -20 0 -4 C 12 -20 30 -24 44 -8 C 28 -14 14 -8 4 6 L -4 6 C -14 -8 -28 -14 -44 -8 Z', 90, 8, 14);
  const fish = curve(atlas, 'M -34 0 C -18 -18 14 -18 28 -2 L 46 -14 L 42 2 L 47 18 L 28 5 C 12 18 -18 16 -34 0 Z', 90, 8, 15);
  const eye = cut(atlas, [disc(3.4, 7, 0.08, 16)], 24);
  const starfish = cut(atlas, [star(5, 13, 5.5, 0.12, 17)], 44);
  const pebble = cut(atlas, [disc(7, 7, 0.14, 18, 0.6)], 30);
  const cloud = curve(atlas, 'M -560 -70 L 560 -70 L 560 -6 C 536 26 496 22 480 -2 C 462 34 406 36 390 4 C 364 30 326 24 314 -4 C 296 18 262 16 250 -8 C 226 22 176 20 162 -8 C 140 12 100 8 88 -12 C 60 8 20 6 0 -14 C -26 10 -66 8 -84 -10 C -104 12 -140 10 -160 -8 C -180 22 -228 22 -250 -6 C -268 18 -300 16 -316 -4 C -332 26 -370 28 -390 4 C -410 36 -462 32 -480 -2 C -500 24 -540 24 -560 -6 Z', 460, 18, 19);
  /** One row on its crank, going round a little. */
  const roll = (t: number, i: number): readonly [number, number] => [Math.cos(t * 0.8 + i * 1.9) * 26 + ((i * 41) % PERIOD), Math.sin(t * 0.8 + i * 1.9) * 5];
  return {
    lamp: (a) => sky.lamp(a),
    trick: { at: ({ wide }) => ({ x: wide * 0.12, y: -196, w: 150, h: 44 }), sound: 'drop', lasts: 1.7 },
    back: (p, a) => {
      const { tone, wide, t, lean, mood, trick } = a;
      sky.draw(p, a);
      const dark = Math.max(mood.evening * 0.7, mood.night);
      p.push(wide / 2 - 92 - lean * 4, -258, 0, 0.62);
      if (dark > 0.1) p.put(beam, 48, -374, { c: INK.straw, a: 0.34 * dark, z: 4, shade: 0, r: Math.PI + Math.sin(t * 0.5) * 0.42, s: 1.9 });
      p.put(cliff, 0, 0, { c: tone('lilac', 0.25), z: 5, mirror: true });
      p.put(chalk, 0, 0, { c: tone('leaf'), z: 6, on: 5, mirror: true });
      p.push(48, -238);
      p.put(tower, 0, 6, { c: tone('white'), c2: tone('poppy'), pattern: 'stripes', repeat: 52, z: 8, on: 5 });
      p.put(lantern, 0, -136, { c: dark > 0.3 ? INK.straw : tone('sky'), z: 9, on: 5 });
      p.put(rail, 0, -122, { c: tone('night'), z: 10, on: 8 });
      p.put(dome, 0, -146, { c: tone('poppy'), z: 11, on: 8 });
      p.pop();
      p.pop();
      p.rect(0, -190, wide + 60, 150, { c: tone('petrol'), z: 9 });
      ([['petrol', -262, 0.62], ['cornflower', -238, 0.76]] as const).forEach(([ink, y, s], i) => {
        const [dx, dy] = roll(t, i);
        p.put(wave, dx * s + lean * (5 + i * 2), y + dy * s, { c: mix3(tone(ink), INK.sky, 0.16 * (1 - i) * (1 - mood.night)), z: 12 + i * 5, on: 6 + i * 5, s, mirror: i % 2 === 1 });
      });
      if (trick > 0) {
        const [u, x0] = [clamp(trick * 1.15 - 0.05), wide * 0.12];
        p.push(x0 + lerp(90, -90, u), -170 - Math.sin(u * Math.PI) * 190, lerp(0.95, -0.95, u));
        p.put(fish, 0, 0, { c: tone('poppy'), c2: tone('marigold'), pattern: 'scales', repeat: 13, z: 26, on: 16, s: 1.5 });
        p.put(eye, -31, -5, { c: INK.night, z: 27, on: 26, s: 1.2 });
        p.pop();
      }
    },
    between: (p, a) => {
      const { tone, t, lean, wide } = a;
      ([['cornflower', -190, 0.84, 0.2], ['petrol', -164, 0.94, 0.1]] as const).forEach(([ink, y, s, pale], i) => {
        const [dx, dy] = roll(t, i + 2);
        p.put(wave, dx * s + lean * (8 + i * 2), y + dy * s, { c: mix3(tone(ink), tone('sky'), pale), z: 24 + i * 4, on: 14, s, mirror: i % 2 === 1 });
      });
      const wash = Math.sin(t * 0.8 + 1) * 7;
      p.put(sand, 0, -146 + wash, { c: tone('white'), z: 30, on: 26, mirror: true });
      p.put(sand, 0, -128 + wash * 0.4, { c: mix3(tone('straw'), tone('marigold'), 0.3), z: 31, on: 30 });
      p.put(sand, 0, -104, { c: tone('straw'), z: 32, on: 31, shade: 0.6, mirror: true });
      for (let i = 0; i < 11; i++) {
        const [x, y] = [(hash(i, 71) - 0.5) * wide, -78 + hash(i, 72) * 74];
        if (i % 4 === 0) p.put(starfish, x, y, { c: tone('poppy'), z: 34, on: 32, r: hash(i, 73) * TAU });
        else p.put(pebble, x, y, { c: tone(i % 2 ? 'white' : 'lilac'), z: 33.5, on: 32, s: 0.8 + hash(i, 74) * 0.5 });
      }
    },
    wing: (p, { tone, lean, wide }, pair, side) => {
      if (!pair) return;
      const ink = side < 0 ? 'poppy' : 'cornflower';
      p.push(side * (wide / 2 - lerp(44, 66, (wide - 500) / 500)) - lean * 9, 10, 0, 1.12);
      p.put(hut, 0, 0, { c: tone('white'), c2: tone(ink), pattern: 'stripes', repeat: 26, z: 36, on: 20 });
      p.put(gable, 0, 0, { c: tone('white'), z: 37, on: 36 });
      p.put(door, -side * 10, 0, { c: tone(ink), z: 38, on: 36 });
      p.put(heart, -side * 10, -84, { c: tone('white'), z: 39, on: 38, s: 1.1 });
      p.put(roof, 0, 0, { c: tone(ink), z: 42, on: 36 });
      p.pop();
    },
    border: (p, a) => {
      const { t, wide, lean } = a;
      [[-0.2, -470, 1], [0.13, -502, 0.8], [0.27, -446, 0.62]].forEach(([fx = 0, y = 0, s = 1], i) => {
        const x = fx * wide + wobble(t * 0.3, i) * 46;
        const by = y + wobble(t * 0.5, i + 4) * 12;
        strings(p, a, x, by, 12 * s, 26);
        p.put(gull, x, by, { c: a.tone('white'), z: 28, on: 8, s, rx: Math.sin(Math.floor(t * 8) * 0.8 + i * 2) * 0.7, r: wobble(t * 0.4, i) * 0.12 });
      });
      p.put(cloud, -lean * 8, -556, { c: a.by(INK.white, mix3(INK.pink, INK.lilac, 0.3), mix3(INK.night, INK.lilac, 0.35)), z: 34, on: 10 });
    },
  };
};

// ---------------------------------------------------------------- A room with an ancestor in it

export const room = (atlas: Atlas): Scenery => {
  const panes = cut(atlas, [box(132, 176, 0.5, 1), box(54, 74, 0.4, 2).map(([x, y]) => [x - 31, y - 42] as const), box(54, 74, 0.4, 3).map(([x, y]) => [x + 31, y - 42] as const), box(54, 74, 0.4, 4).map(([x, y]) => [x - 31, y + 42] as const), box(54, 74, 0.4, 5).map(([x, y]) => [x + 31, y + 42] as const)], 220);
  const drape = curve(atlas, 'M -30 -110 L 34 -110 C 36 -50 20 -10 -2 28 C -10 44 -6 70 -8 108 L -36 104 C -38 20 -34 -40 -30 -110 Z', 160, 14, 6);
  const valance = cut(atlas, [fringe(196, 30, 7, 13, true)], 170);
  const frame = curve(atlas, 'M 0 -84 C 44 -84 64 -50 64 0 C 64 50 44 84 0 84 C -44 84 -64 50 -64 0 C -64 -50 -44 -84 0 -84 Z', 170, 14, 7);
  const oval = curve(atlas, 'M 0 -68 C 34 -68 50 -40 50 0 C 50 40 34 68 0 68 C -34 68 -50 40 -50 0 C -50 -40 -34 -68 0 -68 Z', 130, 14, 8);
  const neck = curve(atlas, 'M -34 62 C -36 34 -18 22 -14 4 C -12 -14 -18 -40 4 -46 C 24 -48 30 -30 24 -14 C 18 4 24 26 38 40 C 42 50 36 58 30 66 C 6 74 -20 72 -34 62 Z', 130, 9, 9);
  const ruff = cut(atlas, [star(13, 27, 21, 0.05, 10)], 90);
  const bill = cut(atlas, [pts('0,-6 -30,3 -29,8 0,7')], 50);
  const dot = cut(atlas, [disc(4, 8, 0.05, 11)], 28);
  const medal = cut(atlas, [star(8, 8, 5, 0.05, 12)], 34);
  const rug = cut(atlas, [disc(200, 26, 0.012, 13, 0.21)], 230);
  const shade = curve(atlas, 'M -20 0 L 20 0 C 30 12 50 26 56 44 L -56 44 C -50 26 -30 12 -20 0 Z', 120, 11, 14);
  const bulb = cut(atlas, [disc(10, 10, 0.04, 15)], 34);
  const cone = cut(atlas, [pts('-46,0 46,0 236,440 -236,440')], 170);
  const shelf = cut(atlas, [box(150, 420, 0.8, 16)], 220);
  const leaf = curve(atlas, 'M 0 0 C -20 -30 -34 -70 -18 -118 C -14 -128 -4 -134 2 -142 C 26 -104 28 -46 6 0 Z', 140, 11, 17);
  const pot = cut(atlas, [pts('-34,-58 34,-58 24,0 -24,0', 0.8, 18)], 80);
  const brim = cut(atlas, [box(80, 16, 0.6, 19)], 80);
  const box1 = cut(atlas, [pts('-36,0 -36,-14 -28,-18 -26,-170 -38,-176 -38,-250 -30,-262 0,-284 30,-262 38,-250 38,-176 26,-170 28,-18 36,-14 36,0', 0.6, 20)], 210);
  const glass = cut(atlas, [box(30, 116, 0.4, 21)], 110);
  const dial = cut(atlas, [disc(27, 18, 0.01, 22)], 80);
  const hand = cut(atlas, [pts('-2,3 -1.6,-20 1.6,-20 2,3')], 40);
  const mouse = curve(atlas, 'M -20 0 C -20 -12 -8 -18 4 -14 C 6 -22 16 -20 14 -12 L 26 -2 L 18 0 Z', 60, 5, 23);
  const tail = curve(atlas, 'M 0 0 C -10 2 -18 -8 -30 -2 L -30 0 C -18 -4 -10 5 0 3 Z', 40, 4, 24);
  const hole = curve(atlas, 'M -13 0 L -13 -10 C -11 -24 11 -24 13 -10 L 13 0 Z', 40, 6, 25);
  const cornice = cut(atlas, [fringe(1160, 60, 29, 14, true)], 480);
  const HOLE = 0.1;
  /** The lamp swings a little, as if somebody upstairs were moving furniture. */
  const swing = (t: number): number => wobble(t * 0.6) * 0.035;
  return {
    lamp: (a) => ({ x: a.lean * -4, y: -470, r: 60 }),
    trick: { at: ({ wide }) => ({ x: wide * HOLE, y: HORIZON - 8, w: 44, h: 36 }), sound: 'tap', lasts: 4.2 },
    back: (p, a) => {
      const { tone, wide, lean, mood, by, t, trick } = a;
      p.rect(0, -320, wide + 80, 640, { c: tone('pink'), c2: mix3(tone('pink'), tone('raspberry'), 0.2), pattern: 'scales', repeat: 26, shade: 0 });
      p.rect(0, HORIZON - 46, wide + 80, 96, { c: tone('white'), z: 3 });
      const panels = Math.round(wide / 92);
      for (let i = 0; i < panels; i++) p.rect((i - (panels - 1) / 2) * (wide / panels), HORIZON - 50, wide / panels - 22, 58, { c: tone('tissue'), z: 4.5, on: 3, seed: i });
      p.rect(0, HORIZON - 95, wide + 80, 9, { c: tone('raspberry'), z: 6, on: 3 });

      // ------------------------------------------------ the window
      const wx = -wide * 0.25 + lean * 3;
      p.rect(wx, -444, 126, 170, { c: by(INK.sky, INK.lilac, INK.night), z: 2, shade: 0 });
      if (mood.night > 0.3) for (let i = 0; i < 5; i++) p.put(medal, wx - 46 + hash(i, 1) * 92, -516 + hash(i, 2) * 130, { c: INK.straw, z: 3, s: 0.6 * mood.night, shade: 0 });
      else p.put(dot, wx + 24, lerp(-490, -410, mood.evening), { c: by(INK.straw, INK.poppy, INK.poppy), z: 3, s: 5, shade: 0 });
      p.put(panes, wx, -444, { c: tone('white'), z: 7, on: 2 });
      p.rect(wx, -352, 160, 13, { c: tone('white'), z: 11, on: 3, seed: 4 });
      for (const side of [-1, 1]) p.put(drape, wx + side * 74, -446, { c: tone('cornflower'), z: 12, on: 4, mirror: side > 0, r: wobble(t * 0.4, side) * 0.012 });
      p.put(valance, wx, -548, { c: tone('straw'), z: 15, on: 6 });

      // ------------------------------------------------ the ancestor
      const px = wide * 0.27 + lean * 3;
      p.put(frame, px, -452, { c: tone('marigold'), z: 9, on: 1, s: 1.04 });
      p.put(oval, px, -452, { c: tone('bottle'), z: 7, on: 7, shade: 0 });
      p.put(neck, px, -452, { c: tone('white'), z: 9, on: 8 });
      p.put(ruff, px + 2, -436, { c: tone('sky'), z: 10, on: 9 });
      p.put(bill, px - 6, -484, { c: tone('marigold'), z: 10, on: 9 });
      p.put(dot, px + 5, -488, { c: tone('white'), z: 10.5, on: 9, s: 1.5, shade: 0.4 });
      p.put(dot, px + 5 + lean * 3.4, -488, { c: INK.night, z: 11, on: 10, s: 0.8, shade: 0 });
      p.put(medal, px + 16, -400, { c: tone('poppy'), z: 11, on: 9, s: 1.2 });

      // ------------------------------------------------ the floor, and who lives behind it
      const hx = wide * HOLE;
      p.rect(0, HORIZON + 2, wide + 80, 15, { c: tone('white'), z: 6, on: 3, seed: 7 });
      p.put(hole, hx, HORIZON + 7, { c: INK.aubergine, z: 7, shade: 0 });
      boards(p, a, 8, 4);
      p.put(rug, 0, -104, { c: tone('raspberry'), z: 10, on: 8, s: clamp(wide / 620, 0.9, 1.4) });
      p.put(rug, 0, -104, { c: tone('straw'), z: 11, on: 10, s: clamp(wide / 620, 0.9, 1.4) * 0.86, shade: 0.4 });
      p.put(rug, 0, -104, { c: tone('raspberry'), z: 11.5, on: 11, s: clamp(wide / 620, 0.9, 1.4) * 0.8, shade: 0.3 });
      const on = Math.max(mood.evening, mood.night);
      if (on > 0.02) {
        p.push(-lean * 4, -640, swing(t));
        p.put(cone, 0, 184, { c: INK.straw, a: 0.2 * on, z: 26, shade: 0 });
        p.pop();
      }
      if (trick > 0) {
        // Out, a look round, and back in with something it had forgotten.
        const far = Math.min(1, trick < 0.45 ? trick / 0.3 : (1 - trick) / 0.3);
        const back = trick > 0.45;
        const mx = hx - far * wide * 0.32;
        const nod = trick > 0.3 && trick < 0.45 ? Math.sin(trick * 90) * 0.12 : Math.sin(trick * 160) * 0.05;
        p.push(mx, HORIZON + 13, nod);
        p.put(tail, back ? -16 : 16, -3, { c: tone('pink'), z: 12, on: 8, mirror: !back });
        p.put(mouse, 0, 0, { c: tone('lilac', 0.35), z: 13, on: 8, mirror: !back });
        p.put(dot, back ? 13 : -13, -8, { c: INK.night, z: 14, on: 13, s: 0.5, shade: 0 });
        p.pop();
      }
    },
    wing: (p, a, pair, side) => {
      const { tone, t, wide, lean } = a;
      const x = side * (wide / 2 - (pair ? 18 : 6)) - lean * (pair ? 9 : 5);
      if (!pair) {
        p.push(x, -150, 0, 0.94);
        p.put(shelf, 0, -200, { c: tone(side < 0 ? 'beetroot' : 'petrol'), z: 20, on: 8 });
        for (let r = 0; r < 4; r++) {
          p.rect(0, -52 - r * 98, 130, 80, { c: tone(side < 0 ? 'beetroot' : 'petrol', 0.55), z: 20.5, shade: 0, seed: r });
          let at = -60;
          for (let i = 0; at < 48; i++) {
            const n = i + r * 11 + (side + 1) * 30;
            const [w, h] = [9 + hash(n, 81) * 9, 46 + hash(n, 82) * 24];
            const lying = hash(n, 84) > 0.9;
            p.rect(at + w / 2, -13 - r * 98 - h / 2, w, h, { c: tone((['poppy', 'straw', 'cornflower', 'mint', 'lilac', 'white', 'leaf', 'marigold'] as const)[Math.floor(hash(n, 83) * 8)] ?? 'white'), z: 22, on: 20, off: 0.5, seed: n, r: lying ? 0.16 : 0 });
            at += w + 1.5 + (lying ? 12 : 0);
          }
          p.rect(0, -10 - r * 98, 142, 7, { c: tone(side < 0 ? 'beetroot' : 'petrol'), z: 24, on: 20, seed: r + 9 });
        }
        p.pop();
        return;
      }
      if (side < 0) {
        const sway = wobble(t * 0.5) * 0.02;
        for (const [r, s, ink] of [[-0.86, 0.9, 'leaf'], [0.92, 0.84, 'leaf'], [-0.42, 1.1, 'mint'], [0.5, 1.02, 'mint'], [0.04, 1.24, 'leaf']] as const)
          p.put(leaf, x + 6, -46, { c: tone(ink), z: 36, on: 22, r: r + sway * (1 + Math.abs(r)), s });
        p.put(pot, x + 6, 12, { c: tone('poppy'), z: 39, on: 30 });
        p.put(brim, x + 6, -46, { c: tone('poppy', 0.12), z: 41, on: 39 });
        return;
      }
      p.push(x + 4, 14, 0, 1.06);
      p.put(box1, 0, 0, { c: tone('beetroot'), z: 36, on: 20 });
      p.put(glass, 0, -92, { c: tone('night'), z: 36.5, on: 36, shade: 0 });
      p.push(0, -142, Math.sin(t * 2.6) * 0.17);
      p.rect(0, 34, 3, 66, { c: tone('straw'), z: 37, on: 36.5 });
      p.put(dot, 0, 70, { c: tone('straw'), z: 38, on: 36.5, s: 2.3 });
      p.pop();
      p.put(dial, 0, -214, { c: tone('white'), z: 39, on: 36 });
      p.put(hand, 0, -214, { c: INK.night, z: 40, on: 39, r: t * 0.4 });
      p.put(hand, 0, -214, { c: INK.night, z: 40, on: 39, r: t * 0.034 + 2, s: 0.7 });
      p.put(medal, 0, -266, { c: tone('straw'), z: 38, on: 36, s: 1.1 });
      p.pop();
    },
    border: (p, a) => {
      const { tone, t, mood, lean } = a;
      const on = Math.max(mood.evening, mood.night);
      p.push(-lean * 4, -640, swing(t));
      p.rect(0, 70, 3, 150, { c: INK.aubergine, z: 26, on: 6 });
      p.put(bulb, 0, 184, { c: on > 0.4 ? INK.straw : tone('white'), z: 27, on: 10 });
      p.put(shade, 0, 140, { c: mix3(tone('poppy'), INK.poppy, on), z: 30, on: 10 });
      p.pop();
      p.put(cornice, 0, -574, { c: tone('white'), z: 32, on: 14 });
    },
  };
};

// ---------------------------------------------------------------- The moon, as it was imagined before anybody went

export const space = (atlas: Atlas, heaven: () => Sky): Scenery => {
  const sky = heaven();
  const globe = cut(atlas, [disc(92, 30, 0.008, 1)], 190);
  const bands = cut(atlas, along('M -88 -28 C -40 -12 40 -16 86 -34 L 90 -18 C 44 0 -44 6 -91 -10 Z M -90 22 C -40 40 44 32 90 12 L 84 34 C 46 54 -34 58 -80 42 Z', 13, 0.5, 2), 200);
  const ring = curve(atlas, 'M -160 -6 C -150 34 -80 48 0 48 C 80 48 150 34 160 -6 C 130 18 70 28 0 28 C -70 28 -130 18 -160 -6 Z', 260, 14, 3);
  const pale = cut(atlas, [disc(34, 16, 0.02, 4)], 90);
  const spot = cut(atlas, [disc(9, 9, 0.08, 5, 0.8)], 34);
  const comet = curve(atlas, 'M -16 0 C -14 -14 6 -16 14 -8 C 40 -14 70 -26 104 -30 C 76 -16 60 -8 50 0 C 70 0 86 4 100 12 C 66 14 38 12 14 10 C 4 16 -14 12 -16 0 Z', 130, 9, 6);
  const range = curve(atlas, 'M -580 60 L -580 -6 L -520 -34 L -470 4 L -430 -50 L -400 -40 L -350 10 L -290 -20 L -240 6 L -190 -56 L -160 -44 L -110 8 L -40 -14 L 20 14 L 80 -40 L 104 -36 L 160 10 L 220 -26 L 270 0 L 320 -64 L 352 -50 L 400 6 L 460 -22 L 520 6 L 580 -24 L 580 60 Z', 380, 22, 7);
  const ground = curve(atlas, 'M -580 4 C -440 -22 -300 10 -140 -4 C 20 -18 160 12 300 -2 C 420 -14 500 6 580 -6 L 580 280 L -580 280 Z', 300, 30, 8);
  const crater = cut(atlas, [disc(40, 17, 0.03, 9, 0.34)], 90);
  const rock = curve(atlas, 'M -90 20 L -96 -60 L -70 -130 L -76 -190 L -40 -290 L -16 -264 L -6 -180 L 16 -160 L 22 -90 L 52 -60 L 60 20 Z', 220, 18, 10);
  const facet = curve(atlas, 'M -40 -290 L -16 -264 L -6 -180 L 16 -160 L 22 -90 L 52 -60 L 60 20 L 20 20 L 4 -60 L -14 -90 L -20 -170 L -44 -210 Z', 200, 18, 11);
  const dish = curve(atlas, 'M -46 -18 C -34 14 34 14 46 -18 C 22 -6 -22 -6 -46 -18 Z', 90, 9, 12);
  const mast = cut(atlas, [pts('-22,0 -4,-96 4,-96 22,0 14,0 0,-70 -14,0')], 100);
  const bobble = cut(atlas, [disc(6, 8, 0.05, 13)], 28);
  const hull = curve(atlas, 'M 0 -96 C 26 -66 32 -30 26 26 L -26 26 C -32 -30 -26 -66 0 -96 Z', 130, 10, 14);
  const nose = curve(atlas, 'M 0 -96 C 14 -80 22 -64 26 -46 L -26 -46 C -22 -64 -14 -80 0 -96 Z', 60, 8, 15);
  const fins = cut(atlas, [pts('-24,-14 -48,34 -22,24 22,24 48,34 24,-14 14,26 -14,26')], 90);
  const flame = curve(atlas, 'M -16 0 C -18 20 -6 28 -8 48 C 0 40 4 44 6 58 C 12 40 20 24 16 0 Z', 60, 7, 16);
  const drop = cut(atlas, [star(5, 15, 6.5, 0.05, 17)], 50);
  const veil = cut(atlas, [fringe(1160, 70, 20, 26)], 440);
  const dark = (a: Air): RGB => a.by(mix3(INK.night, INK.cornflower, 0.5), mix3(INK.night, INK.beetroot, 0.55), INK.night);
  return {
    lamp: (a) => sky.lamp(a),
    trick: { at: ({ wide }) => ({ x: wide * 0.25, y: -430, w: 190, h: 170 }), sound: 'flutter', lasts: 2.6 },
    back: (p, a) => {
      const { wide, t, lean, tone, trick } = a;
      p.rect(0, -320, wide + 80, 640, { c: dark(a), shade: 0 });
      sky.stars(p, a, 34, 1);
      sky.lights(p, a);
      const [x, y] = [wide * 0.25 + lean * 6, -430 + wobble(t * 0.3) * 6];
      strings(p, a, x, y - 60, 40, 6);
      p.put(ring, x, y, { c: tone('straw'), z: 7, r: Math.PI - 0.2 });
      p.put(globe, x, y, { c: tone('poppy'), z: 9, on: 2 });
      p.put(bands, x, y, { c: tone('marigold'), z: 10, on: 9, r: -0.2, shade: 0.5 });
      p.put(ring, x, y, { c: tone('straw'), z: 13, on: 9, r: -0.2 });
      const [mx, my] = [-wide * 0.06 + lean * 4, -372];
      strings(p, a, mx, my - 20, 0, 6);
      p.put(pale, mx, my, { c: tone('mint'), z: 8 });
      for (const [dx, dy, s] of [[-10, -8, 1], [12, 6, 0.7], [-4, 16, 0.5]] as const) p.put(spot, mx + dx, my + dy, { c: tone('leaf'), z: 8.5, on: 8, s, shade: 0.4 });
      const fly = (t * 0.05) % 1.4;
      if (fly < 1) p.put(comet, lerp(wide * 0.6, -wide * 0.62, fly), lerp(-590, -380, fly), { c: tone('white'), z: 7, r: -0.34 });
      if (trick > 0) {
        const u = trick;
        const [rx, ry] = [lerp(-wide * 0.62, wide * 0.62, u), -330 - Math.sin(u * Math.PI) * 170];
        p.push(rx, ry, Math.PI / 2 - Math.cos(u * Math.PI) * 0.62, 0.86);
        for (let i = 0; i < 2; i++) p.put(flame, 0, 24, { c: i ? INK.straw : INK.poppy, z: 27 + i, on: 6, s: (i ? 0.6 : 1) * (0.85 + hash(Math.floor(t * 12), i) * 0.4) });
        p.put(fins, 0, 0, { c: INK.poppy, z: 29, on: 6 });
        p.put(hull, 0, 0, { c: INK.snow, c2: INK.lilac, pattern: 'ruled', repeat: 22, z: 31, on: 6 });
        p.put(nose, 0, 0, { c: INK.poppy, z: 32, on: 31 });
        p.put(spot, 0, -18, { c: INK.sky, z: 33, on: 31, s: 1.2 });
        p.pop();
      }
      p.put(range, lean * 8, -262, { c: tone('lilac', 0.42), z: 14, on: 4 });
      p.put(ground, lean * 10, HORIZON, { c: mix3(tone('snow'), tone('lilac'), 0.34), z: 18, on: 14 });
      p.put(ground, 0, HORIZON + 78, { c: mix3(tone('snow'), tone('lilac'), 0.18), z: 19, on: 18, mirror: true });
      for (const [fx, cy, s] of [[-0.31, -196, 0.9], [0.1, -206, 0.6], [0.36, -152, 1.2], [-0.12, -58, 1.5], [0.28, -34, 1], [-0.4, -92, 1.1]] as const) {
        p.put(crater, fx * wide, cy, { c: tone('white'), z: 20, on: 19, s, shade: 0.6 });
        p.put(crater, fx * wide + 2 * s, cy + 3 * s, { c: tone('lilac', 0.2), z: 20.2, s: s * 0.82, shade: 0 });
      }
    },
    wing: (p, a, pair, side) => {
      const { tone, wide, lean, t } = a;
      const x = side * (wide / 2 - (pair ? 6 : 16)) - lean * (pair ? 9 : 5);
      const [z, s, y] = pair ? [36, 0.86, 14] : [24, 1.16, -140];
      const m = side < 0;
      p.put(rock, x + side * 16, y, { c: tone(pair ? 'petrol' : 'lilac', pair ? 0 : 0.2), z, on: 14, s, mirror: m });
      p.put(facet, x + side * 16, y, { c: tone(pair ? 'petrol' : 'lilac', pair ? 0.4 : 0.45), z: z + 1.5, on: z, s, mirror: m });
      if (!pair || m) return;
      const dx = x - 92;
      p.put(mast, dx, 8, { c: tone('white'), z: 38, on: 20 });
      p.push(dx, -88, Math.sin(t * 0.7) * 0.55);
      p.rect(0, -22, 3, 34, { c: tone('poppy'), z: 39, on: 20 });
      p.put(dish, 0, 2, { c: tone('straw'), z: 41, on: 20 });
      p.put(bobble, 0, -40, { c: tone('poppy'), z: 42, on: 20 });
      p.pop();
    },
    border: (p, a) => {
      const { t, wide, tone, lean } = a;
      const many = Math.round(wide / 84);
      for (let i = 0; i < many; i++) {
        const [x, y] = [((i + 0.5) / many - 0.5) * wide + (hash(i, 91) - 0.5) * 20 + lean * 10, -540 + hash(i, 92) * 58 + 24 * Math.abs((i + 0.5) / many - 0.5) * 2];
        strings(p, a, x, y, 0, 27);
        p.put(drop, x, y, { c: tone((['straw', 'white', 'pink'] as const)[i % 3] ?? 'white'), z: 28, on: 6, ry: Math.sin(t * 0.9 + i * 1.7) * 0.9, r: 0.1, s: 0.9 + hash(i, 93) * 0.5 });
      }
      p.put(veil, 0, -578, { c: tone('lilac', 0.5), z: 34, on: 10 });
    },
  };
};

// ---------------------------------------------------------------- Nowhere in particular: rays behind, and somebody underneath

export const plain = (atlas: Atlas): Scenery => {
  const RAYS = 13;
  const fan = together(atlas, Array.from({ length: RAYS }, (_, i) => {
    const [from, to] = [Math.PI + (i * 2 * Math.PI) / (RAYS * 2 - 1), Math.PI + ((i * 2 + 1) * Math.PI) / (RAYS * 2 - 1)];
    return [[0, 0], [Math.cos(from) * 780, Math.sin(from) * 780], [Math.cos(to) * 780, Math.sin(to) * 780]] as const;
  }), 400);
  const sun = cut(atlas, [disc(98, 34, 0.006, 2)], 230);
  const cheek = cut(atlas, [disc(13, 11, 0.05, 3)], 36);
  const lid = curve(atlas, 'M -17 0 C -8 -15 8 -15 17 0 C 8 -5 -8 -5 -17 0 Z', 44, 6, 4);
  const smile = curve(atlas, 'M -30 0 C -14 14 14 14 30 0 C 16 24 -16 24 -30 0 Z', 60, 7, 5);
  const iris = cut(atlas, [disc(6, 9, 0.05, 6)], 30);
  const bank = curve(atlas, 'M -580 0 C -560 -36 -500 -40 -480 -12 C -462 -56 -390 -58 -372 -18 C -350 -44 -300 -40 -290 -10 C -262 -40 -200 -34 -190 0 C -150 -22 -100 -14 -90 12 L 90 12 C 100 -14 150 -22 190 0 C 200 -34 262 -40 290 -10 C 300 -40 350 -44 372 -18 C 390 -58 462 -56 480 -12 C 500 -40 560 -36 580 0 L 580 90 L -580 90 Z', 360, 18, 7);
  const leg = curve(atlas, 'M -70 -640 L 40 -640 C 60 -500 44 -420 6 -330 C -6 -300 -8 -290 -4 -276 C 8 -200 14 -100 10 10 L -70 10 Z', 260, 24, 8);
  const fold = curve(atlas, 'M -30 -640 L -4 -640 C 6 -500 -6 -410 -22 -330 C -30 -300 -30 -290 -26 -276 C -20 -180 -20 -90 -22 10 L -44 10 C -42 -90 -44 -200 -40 -290 C -34 -400 -28 -500 -30 -640 Z', 320, 24, 9);
  const tie = curve(atlas, 'M -72 -14 C -40 -2 -14 -2 8 -14 L 10 2 C -14 14 -44 14 -72 2 Z', 80, 9, 10);
  const swag = curve(atlas, 'M -120 -60 L 120 -60 L 120 -8 C 86 40 40 58 0 58 C -40 58 -86 40 -120 -8 Z', 180, 16, 11);
  const crease = curve(atlas, 'M -104 -22 C -70 16 -36 28 0 28 C 36 28 70 16 104 -22 L 96 -2 C 66 30 34 40 0 40 C -34 40 -66 30 -96 -2 Z', 140, 14, 12);
  const trap = cut(atlas, [pts('-46,0 -38,-26 38,-26 46,0', 0.4, 13)], 90);
  const flap = cut(atlas, [pts('-38,0 -40,-34 40,-34 38,0', 0.4, 14)], 90);
  const knob = cut(atlas, [disc(5, 8, 0.05, 15)], 26);
  const cuff = cut(atlas, [box(34, 13, 0.5, 16)], 40);
  const palm = curve(atlas, 'M -13 4 C -18 -14 -16 -26 -12 -36 C -10 -48 -4 -50 -2 -38 C 0 -54 8 -54 8 -38 C 12 -50 18 -46 16 -32 C 22 -40 26 -34 20 -20 C 18 -8 16 0 13 4 Z', 80, 5, 17);
  const TRAP = -0.3;
  const SUN = -394;
  return {
    lamp: () => ({ x: 0, y: SUN, r: 96 }),
    trick: { at: ({ wide }) => ({ x: wide * TRAP, y: -62, w: 96, h: 44 }), sound: 'tap', lasts: 3.4 },
    back: (p, a) => {
      const { wide, t, by, lean, mood } = a;
      const [ground, ray] = [by(INK.straw, INK.pink, INK.night), by(mix3(INK.straw, INK.marigold, 0.42), mix3(INK.pink, INK.poppy, 0.36), mix3(INK.night, INK.cornflower, 0.42))];
      p.rect(0, -320, wide + 80, 640, { c: ground, shade: 0 });
      // The fan is half a circle, so it only rocks.
      p.put(fan, 0, -268, { c: ray, z: 2, shade: 0.4, r: Math.sin(t * 0.12) * 0.1 });
      const [x, y] = [lean * 5, SUN];
      const face = by(INK.marigold, INK.poppy, INK.straw);
      p.put(sun, x, y, { c: face, z: 8, on: 2 });
      for (const side of [-1, 1]) {
        p.put(cheek, x + side * 52, y + 12, { c: mix3(face, INK.poppy, 0.45), z: 8.6, on: 8, shade: 0.3 });
        const doze = mood.night > 0.5;
        if (!doze) p.put(iris, x + side * 32 + lean * 4, y - 10, { c: INK.aubergine, z: 9, on: 8, shade: 0.3 });
        p.put(lid, x + side * 32, y - (doze ? 6 : 14), { c: INK.aubergine, z: 9.4, on: 8, shade: 0.3, r: doze ? Math.PI : 0 });
      }
      p.put(smile, x, y + 34, { c: INK.aubergine, z: 9, on: 8, shade: 0.3, s: 0.8 });
      p.put(bank, lean * 8, -270, { c: by(INK.white, mix3(INK.tissue, INK.white, 0.3), mix3(INK.petrol, INK.lilac, 0.35)), z: 14, on: 4 });
      p.put(bank, lean * 11, -238, { c: by(INK.sky, INK.tissue, mix3(INK.petrol, INK.lilac, 0.1)), z: 18, on: 14, mirror: true, s: 1.06 });
      boards(p, a, 20, 16);
    },
    near: (p, a) => {
      const { tone, wide, t, trick } = a;
      const x = wide * TRAP;
      const open = clamp(Math.min(trick / 0.12, (1 - trick) / 0.1));
      p.put(trap, x, -44, { c: INK.aubergine, z: 21, shade: 0 });
      const up = clamp(Math.min((trick - 0.1) / 0.16, (0.9 - trick) / 0.12));
      if (up > 0) {
        const arm = up * 96;
        p.push(x, -46, Math.sin(Math.floor(t * 8) * 1.1) * 0.16 * up);
        p.rect(0, -arm / 2, 26, arm, { c: tone('cornflower'), z: 27, on: 20 });
        p.put(cuff, 0, -arm, { c: tone('white'), z: 28, on: 27 });
        p.put(palm, 0, -arm - 4, { c: tone('white'), z: 30, on: 20 });
        p.pop();
      }
      const look: Look = { c: tone('marigold', 0.3), z: 22 + open * 8, on: 20 };
      if (open > 0.5) p.put(flap, x, -68, { ...look, s: 0.98 });
      else p.put(trap, x, -44, { ...look, s: 0.98 });
      p.put(knob, x, open > 0.5 ? -92 : -54, { c: tone('straw'), z: 25 + open * 8, on: 22 });
    },
    wing: (p, a, pair, side) => {
      const { tone, wide, lean } = a;
      const x = side * (wide / 2 + (pair ? 14 : -30)) - lean * (pair ? 9 : 5);
      const m = side > 0;
      const [z, ink, y] = pair ? [36, 'petrol', 14] as const : [25, 'leaf', -120] as const;
      p.put(leg, x, y, { c: tone(ink), z, on: 12, mirror: m });
      p.put(fold, x + side * 14, y, { c: tone(ink, 0.24), z: z + 2, on: z, mirror: m, shade: 0.6 });
      p.put(tie, x + side * 2, y - 292, { c: tone('straw'), z: z + 4, on: z, mirror: m });
    },
    border: (p, a) => {
      const { tone, wide, lean } = a;
      const many = Math.max(3, Math.round(wide / 210));
      const s = wide / many / 222;
      for (let i = 0; i < many; i++) {
        const x = ((i + 0.5) / many - 0.5) * wide - lean * 8;
        p.put(swag, x, -546, { c: tone('leaf'), z: 32 + (i % 2) * 2, on: 12, s });
        p.put(crease, x, -546, { c: tone('leaf', 0.24), z: 35, on: 32, s, shade: 0.6 });
      }
    },
  };
};
