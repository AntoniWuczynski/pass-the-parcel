import { type Outline, cut, disc, pts, star } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { wide } from '../../lettering.js';
import { clamp, follow, hash, lerp, mix3, smooth, wobble } from '../../math.js';
import { edge } from '../../things/grounds.js';
import type { Thing } from '../../things/things.js';
import { type Act, type Company, type Crop, type Page, WOOD, WOOD_EDGE, WOOD_GRAIN, blink, button, cordShape, heartShape, inBox, landed, nailShape, pathOf, says, spare, stretched, twos } from './parts.js';
import { SAMPLER, embroider } from './sampler.js';

/** Where it is made, whatever it is: a table full of scraps, and a donkey with scissors in its mouth. */

type Desk = Extract<Page, { readonly view: 'desk' }>;

const CROPS = [[50, 0, 680, 790], [84, 262, 650, 500], [104, 344, 640, 236]] as const satisfies readonly Crop[];
/** The one for a low room. */
const LOW = 2;
/** Beside the words there has to be room for a tail. */
const BESIDE: readonly Crop[] = [[-112, 0, 898, 790], [-112, 262, 862, 500]];

/** The far edge of the table. */
const BACK = 484;
const SIZE = 460;
const K = SIZE / 240;
interface Setup {
  /** Where the donkey stands behind the table. */
  readonly donkey: readonly [number, number];
  /** What is being made: where it stands, and its size. */
  readonly thing: readonly [number, number, number];
  /** The glue, and the goose behind it. */
  readonly pot: readonly [number, number, number];
  /** The frame on the wall. */
  readonly frame?: readonly [number, number, number];
}
const WIDE: Setup = { donkey: [236, 752], thing: [656, 704, 252], pot: [116, 600, 1], frame: [606, 164, 1] };
const TALL: readonly Setup[] = [
  { donkey: [212, 752], thing: [620, 704, 252], pot: [118, 604, 1], frame: [606, 164, 1] },
  { donkey: [222, 752], thing: [606, 706, 240], pot: [160, 604, 1], frame: [196, 352, 0.66] },
  { donkey: [222, 776], thing: [642, 540, 196], pot: [178, 556, 0.82] },
];

const SCRAPS = 78;
const COLOURS = ['raspberry', 'cornflower', 'bottle', 'leaf', 'lilac', 'poppy', 'aubergine', 'sky', 'white', 'pink', 'beetroot', 'mint'] as const satisfies readonly InkName[];

/** If nobody says what is being made, it is a prize. For itself. */
const CUP: Thing = {
  parts: [
    { ink: 'raspberry', d: 'M-50 -168 C-104 -176 -106 -96 -40 -92 L-38 -108 C-78 -112 -78 -156 -48 -150 Z' },
    { ink: 'raspberry', d: 'M50 -168 C104 -176 106 -96 40 -92 L38 -108 C78 -112 78 -156 48 -150 Z' },
    { ink: 'poppy', d: 'M-12 -84 L12 -84 L14 -52 L30 -40 L30 -32 L-30 -32 L-30 -40 L-14 -52 Z' },
    { ink: 'straw', d: 'M-58 -190 L58 -192 C60 -130 44 -82 0 -72 C-44 -82 -60 -130 -58 -190 Z' },
    { ink: 'raspberry', d: 'M-64 -198 L64 -200 L62 -184 L-62 -182 Z' },
    { ink: 'raspberry', d: pathOf(star(5, 30, 13, 0.05, 3).map(([x, y]) => [x, y - 134])) },
    { ink: 'beetroot', d: 'M-46 -34 L46 -35 L50 0 L-50 0 Z' },
  ],
};

const ringed = (x: number, y: number, r: number, seed: number): readonly Outline[] => [disc(r, 12, 0.03, seed, 0.8), disc(r * 0.6, 10, 0.04, seed + 1, 0.74)].map((o) => o.map(([a, b]) => [a + x, b + y] as const));

export const deskAct = ({ stage, env, letters, donkey }: Company, { thing, label, motto }: Desk): Act => {
  const { atlas, paper, sound, still } = stage;
  const poly = (list: string, res = 90) => cut(atlas, [pts(list)], res);
  const picture = stage.picture(SAMPLER.w, SAMPLER.h, (c) => embroider(c, motto));
  const table = poly('84,0 1800,0 1800,760 -56,760', 420);
  const blade = poly('-34,-15 20,-27 210,-25 392,-3 400,6 392,12 200,17 0,18 -36,12', 330);
  const grip = cut(atlas, [pts('-20,-17 -24,15 -96,30 -168,54 -182,16 -112,-8'), ...ringed(-232, 46, 80, 3)], 260);
  const screw = cut(atlas, [disc(13, 8, 0.05, 2)], 36);
  const small = poly('-10,-6 12,-9 62,-3 66,2 60,5 0,6', 70);
  const bow = cut(atlas, ringed(-26, 8, 19, 6), 50);
  const pot = poly('-56,-104 54,-107 66,-86 62,10 48,22 -50,22 -63,8 -68,-84', 170);
  const mouth = poly('-52,-104 -30,-114 26,-116 50,-106 30,-96 -28,-95', 110);
  const band = poly('-66,-64 65,-68 63,-16 -64,-12', 110);
  const drip = poly('-14,-6 15,-8 13,16 6,34 -1,20 -10,24', 40);
  const brush = poly('-6,0 6,0 5,-128 -5,-128', 110);
  const chip = poly('-13,8 2,-12 14,9', 30);
  const cord = cordShape(atlas);
  const nail = nailShape(atlas);
  const heart = heartShape(atlas);
  const written = label ? wide(label) : 0;

  const x = Float32Array.from({ length: SCRAPS }, (_, i) => 100 + hash(i, 1) ** 0.8 * 670);
  const y = Float32Array.from({ length: SCRAPS }, (_, i) => BACK + 26 + hash(i, 2) ** 0.8 * (stage.tall ? 230 : 300));
  const pushX = new Float32Array(SCRAPS);
  const pushY = new Float32Array(SCRAPS);
  let nod = 0;
  /** Seconds since it was knocked over, and which way. */
  let hit = 9;
  let way = 1;
  let caught = 0;
  const made: Thing = thing ?? CUP;
  const card = edge(made, 'marigold');

  const knock = (): void => {
    if (hit < 1.6) return;
    hit = 0;
    way = -way;
    sound.hit('tap');
  };

  return {
    crops: () => (stage.tall ? [CROPS[0], CROPS[1], stretched(stage, CROPS[LOW])] : BESIDE),
    draw: ({ f, b, hand, come, go, now }) => {
      const { tall } = stage;
      const setup = (tall || b.crop ? TALL[b.crop] : undefined) ?? WIDE;
      // In a room that is lower still there is more table than anybody needs, so the two of them move to the middle of it.
      const over = b.crop === LOW ? (b.end - CROPS[LOW][0] - CROPS[LOW][2]) / 2 : 0;
      // Beside the words the table goes on to the bottom of the window.
      if (!tall) paper.clip();
      const t = twos(f.t);
      hit += f.dt;
      caught = Math.max(0, caught - f.dt);
      const away = clamp(go / 0.7) ** 3 * 900;
      const cycle = f.t % 11;
      const looks = still ? 0 : Math.max(smooth(cycle, 5.4, 6) * (1 - smooth(cycle, 8.8, 9.4)), smooth(caught, 0, 0.5), 1 - smooth(hit, 1.4, 2.2));
      nod = follow(nod, lerp(0.1, -0.3, looks), still ? 1e3 : 14, f.dt);
      const snip = looks > 0.05 ? 0.5 : 0.32 + Math.sin(t * 5.2) * 0.26;

      if (setup.frame) {
        const [fx, fy, fs] = setup.frame;
        const [w, h] = [262, (262 * SAMPLER.h) / SAMPLER.w];
        const drop = (1 - landed(come, 5)) * -620 - away - spare(b);
        const swing = still ? 0 : Math.sin(f.bt * 3.1) * 0.09 * Math.exp(-f.bt * 0.75);
        paper.push(fx, fy - (h / 2 + 46) * fs + drop, swing + 0.012, fs);
        paper.put(cord, 0, 0, { c: INK.beetroot, z: 3, s: 1.12 });
        paper.rect(0, h / 2 + 46, w + 32, h + 32, { c: INK.beetroot, z: 8, off: 2.4, seed: 4 });
        paper.print(picture, 0, h / 2 + 46, w, h, { z: 6, on: 8, shade: 0 });
        paper.pop();
        paper.put(nail, fx, fy - (h / 2 + 46) * fs + drop, { c: INK.night, z: 7 });
      }

      const [dx, stands] = [setup.donkey[0] + over, setup.donkey[1]];
      const dy = stands + (1 - landed(come, 6)) * 560 + away;
      // In a low room there is no height for ears.
      const ears = b.crop === LOW ? lerp(-0.8, -0.5, looks) : lerp(0.1, 0.8, looks);
      donkey.draw(paper, dx, dy, SIZE, f.t, { nod, ears, z: 8, lids: blink(f.t, 0.8) });

      const up = (1 - landed(come, 1)) * 620 + away;
      const planks = { c: WOOD, c2: WOOD_GRAIN, pattern: 'wood', repeat: 22, z: 14 } as const;
      if (tall) {
        const [middle, long] = [(b.left + b.right) / 2, b.right - b.left + 60];
        paper.rect(middle, BACK + 296 + up, long, 34, { c: WOOD_EDGE, z: 10, off: 1 });
        paper.rect(middle, BACK + 143 + up, long, 286, planks);
      } else paper.put(table, 0, BACK + up, planks);

      const speed = Math.hypot(f.pointer.vx, f.pointer.vy) / 260;
      for (let i = 0; i < SCRAPS; i++) {
        const ax = (x[i] ?? 0) + (pushX[i] ?? 0) - hand.x;
        const ay = (y[i] ?? 0) + (pushY[i] ?? 0) - hand.y;
        const far = Math.hypot(ax, ay);
        if (hand.here && now && far < 96) {
          const force = (1 - far / 96) * f.dt * 620 * clamp(speed);
          pushX[i] = clamp((pushX[i] ?? 0) + (ax / (far + 1)) * force, -80, 80);
          pushY[i] = clamp((pushY[i] ?? 0) + (ay / (far + 1)) * force, -50, 50);
        }
        pushX[i] = follow(pushX[i] ?? 0, 0, 0.25, f.dt);
        pushY[i] = follow(pushY[i] ?? 0, 0, 0.25, f.dt);
        const air = 1 - landed(come, 6 + hash(i, 3) * 6, 0.045);
        const [sx, sy] = [(x[i] ?? 0) + (pushX[i] ?? 0), Math.max(BACK + 12, (y[i] ?? 0) + (pushY[i] ?? 0)) - air * 640 + away];
        const near = lerp(0.66, 1.2, clamp((sy - BACK) / 270));
        const ink = INK[COLOURS[Math.floor(hash(i, 4) * COLOURS.length)] ?? 'white'];
        const r = hash(i, 5) * 6.3 + (pushX[i] ?? 0) * 0.02 + air * 4;
        const z = 15 + hash(i, 6) * 5 + air * 120;
        if (i % 11 === 4) paper.put(heart, sx, sy, { c: i % 2 ? INK.beetroot : INK.raspberry, z, on: 14, r, s: near });
        else if (i % 4 === 0) paper.put(chip, sx, sy, { c: ink, z, on: 14, r, s: near * (0.8 + hash(i, 7)) });
        else paper.rect(sx, sy, (24 + hash(i, 8) ** 2 * 74) * near, (9 + hash(i, 9) * 6) * near, { c: ink, c2: INK.pink, pattern: i % 7 === 1 ? 'dots' : 'plain', repeat: 12, z, on: 14, r: Math.sin(r) * 0.8, off: 2, seed: i, rx: air * 2 });
      }

      // The goose keeps the paper from blowing away.
      const [px, py, ps] = setup.pot;
      const high = (1 - landed(come, 8)) * 700 + away;
      paper.push(px, py + high, 0, ps);
      for (let i = 0; i < 3; i++) paper.rect(108 + i * 3, -8 - i * 5, 122, 40, { c: [INK.snow, INK.sky, INK.white][i], z: 16 + i * 2, on: 14 + i * 2, r: 0.05 - i * 0.05, off: 2.5, seed: i + 5 });
      stage.goose(112, -16, 132, { pose: 'stand', flip: true, z: 22, on: 20 });
      // Any longer, and it would stand in front of the words on the wall.
      const stick = { c: INK.raspberry, r: 0.42, s: setup.frame && b.crop ? 0.6 : 1 };
      paper.put(brush, -12, -88, { ...stick, z: 24, on: 14 });
      paper.put(pot, 0, 0, { c: INK.white, z: 26, on: 14 });
      paper.put(mouth, 0, 0, { c: mix3(INK.snow, INK.lilac, 0.4), z: 27, on: 26 });
      paper.put(brush, -12, -98, { ...stick, z: 28, on: 26 });
      paper.put(band, 0, 0, { c: INK.bottle, z: 27.5, on: 26 });
      paper.put(drip, 34, -88, { c: INK.straw, z: 29, on: 27 });
      paper.pop();

      if (b.crop !== LOW) {
        const far = 1 - landed(come, 7);
        const gape = 0.2 + wobble(f.t * 0.35) * 0.018;
        paper.push(258, 684 + far * 480 + away, 0.03 - far * 0.9, 0.74);
        for (const side of [1, -1] as const) {
          const half = { z: side > 0 ? 24 : 29, on: 14, r: side * gape };
          paper.put(blade, 0, 0, { ...half, c: side > 0 ? INK.sky : INK.snow, rx: side > 0 ? 0 : Math.PI, c2: INK.snow });
          paper.put(grip, 0, 0, { ...half, z: half.z + 1, c: INK.poppy, rx: side > 0 ? Math.PI : 0, c2: INK.poppy });
        }
        paper.put(screw, 0, 0, { c: INK.marigold, z: 33, on: 29 });
        paper.pop();
      }

      // What all this is for. It has been glued, but not long ago.
      const [ox, oy, size] = [setup.thing[0] + over, setup.thing[1], setup.thing[2]];
      const fallen = hit < 1.5 ? smooth(hit, 0, 0.24) * (1 - smooth(hit, 0.85, 1.4)) : 0;
      const shaky = looks > 0.05 || still ? 0 : Math.sin(t * 5.2) * 0.008;
      const arrive = (1 - landed(come, 9)) * -760 + away;
      stage.thing(made, ox, oy + arrive, size, { z: 30, on: 14, r: way * fallen * 0.62 + shaky, edge: card });
      if (label) {
        const em = Math.max(Math.min(33, 226 / written), 12.5 / b.px);
        const long = written * em + 34;
        // At its feet, but inside the picture.
        const [lx, ly] = [Math.min(ox - 4, b.right - long / 2 - 14 / b.px), Math.min(oy + 26, b.hem - em * 0.7 - 4)];
        paper.push(lx, ly + (1 - landed(come, 11)) * 300 + away, -0.035);
        paper.rect(0, 0, long, em * 1.4, { c: INK.white, z: 44, on: 14, off: 3, seed: 9 });
        letters.write(label, 0, em * 0.36, em, { c: INK.raspberry, z: 45, on: 44 }, 'middle');
        paper.pop();
      }

      // Scissors in its mouth, because it has no hands.
      const breath = wobble(f.t * 1.3, 3) * 0.02;
      paper.push(dx + 50 * K, dy - 132 * K, nod + breath);
      paper.push(103 * K, -15 * K, 0.1, 1.2);
      for (const side of [1, -1] as const) {
        paper.put(bow, -2, 0, { c: INK.raspberry, z: 50, on: 14, r: side * snip * 0.6, rx: side > 0 ? 0 : Math.PI, c2: INK.raspberry });
        paper.put(small, 0, 0, { c: INK.snow, z: 51, on: 14, r: side * snip * 0.6, rx: side > 0 ? 0 : Math.PI, c2: INK.white });
      }
      paper.pop();
      paper.pop();
      if (!still && come >= 1 && go <= 0)
        for (let i = 0; i < 4; i++) {
          const u = (f.t * 0.55 + i * 0.25) % 1;
          paper.put(chip, dx + 316 + Math.sin(i * 2.4) * 20 - u * 24, lerp(486, 566 + i * 9, u * u), { c: i % 2 ? INK.pink : INK.sky, z: 18 + (1 - u) * 30, on: 14, r: i + u * 5, rx: u * 6, s: 0.62, a: u > 0.94 || looks > 0.05 ? 0 : 1 });
        }

      if (!now) return;
      button(stage, b, 'rival-made', label ?? env.say.rivalMade, ox, oy - size * 0.45, size * 0.86, size * 0.9, knock);
      if (hit < 2.6) says(stage, b, b.crop === LOW, env.say.rivalGlue, ox + 40, Math.max(oy - size - 50, b.top + 60), b.crop === LOW ? 230 : clamp(250 * b.px, 140, 230));
      button(stage, b, 'rival-donkey', env.say.rivalDonkey, dx + 116 * K, stands - 186 * K, 130 * K, 110 * K, () => {
        caught = 2.2;
        sound.hit('bray');
      });
    },
    grab: (px, py) => inBox(px, py, 20, BACK, 780, 790),
  };
};
