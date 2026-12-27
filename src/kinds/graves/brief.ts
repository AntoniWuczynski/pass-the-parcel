import { type Outline, along, cut, disc, mirror, move, pts, together } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { fitted, set } from '../../lettering.js';
import { type RGB, TAU, clamp, glide, hash, lerp, mix3, settle, smooth, wobble } from '../../math.js';
import type { Shape } from '../../sdf.js';
import { edge, lost } from '../../things/grounds.js';
import { type Thing, Things } from '../../things/things.js';
import type { Frame, Rect, Stage } from '../../types.js';
import { NIGHT } from './night.js';
import type { Pile } from '../../pieces.js';
import { type Yard, flicker } from './yard.js';

/** Half an opening, half a funeral, and one ribbon for both. */

const REACH = 312;
const FACETS = 6;
const FLAGS: readonly InkName[] = ['marigold', 'poppy', 'cornflower', 'pink', 'leaf', 'marigold', 'raspberry'];
/** Seconds into the ceremony when the blades close. */
const SNIP = 1.45;
/** What is left of it lies here on the step, between the goose and the lantern. */
const STEP = { from: -210, to: 240, y: 378, gap: 14 } as const;
/** How large each of them is and how far it has fallen over, for one, two and three. */
const LEFT: readonly { readonly size: number; readonly turns: readonly number[] }[] = [
  { size: 176, turns: [-0.1] },
  { size: 158, turns: [-0.12, 0.09] },
  { size: 140, turns: [-0.13, 0.05, 0.12] },
];

interface Told {
  readonly name: string;
  readonly born: string;
  readonly died: string;
  /** Whatever is left of it. */
  readonly things: readonly Thing[];
}

interface Brief {
  /** A new page has begun, so the ribbon is whole again. */
  restart(): void;
  /** `slide` is how far the page still is from its place, `room` the space it has there. */
  draw(f: Frame, here: boolean, slide: number, room: Rect): void;
}

/** Side by side in the order they came, except that whatever the pale half of the stone would swallow goes to the dark one. */
const strewn = (things: readonly Thing[], pile: Pile): readonly (() => void)[] => {
  const { size, turns } = LEFT[things.length - 1] ?? { size: 0, turns: [] };
  const pale = (thing: Thing): number => Number(lost(thing, 'snow'));
  const lying = [...things].sort((a, b) => pale(a) - pale(b)).map((thing) => {
    const box = Things.box(thing);
    return { thing, box, k: Math.min(size / Math.sqrt(box.w * box.h), 216 / box.h, 240 / box.w) };
  });
  const gaps = STEP.gap * (lying.length - 1);
  const wide = lying.reduce((sum, { box, k }) => sum + box.w * k, 0);
  const fit = Math.min(1, (STEP.to - STEP.from - gaps) / wide);
  const [first] = lying;
  // One alone lies in the middle, or all on the dark half.
  let x = (STEP.from + STEP.to - wide * fit - gaps) / 2 + (lying.length === 1 && first ? lerp(-50, 100, pale(first.thing)) : 0);
  return lying.map(({ thing, box, k }, i) => {
    const w = box.w * k * fit;
    const middle = x + w / 2;
    x += w + STEP.gap;
    const put = pile.add(thing, 130_000, 1.2, edge(thing, middle < 0 ? 'snow' : 'lilac'));
    return () => put(middle - (box.x + box.w / 2) * k * fit, STEP.y + (i % 2) * 8, 200 * k * fit, { z: 22 + i * 4, on: 9, r: turns[i] ?? 0 });
  });
};

const outlinesOfRibbon = (w: number) => ({
  facet: [[-5, -45], [w + 5, -47], [w + 5, 45], [-5, 47]] satisfies Outline,
  tip: [[-5, -45], [w + 34, -46], [w - 30, 46], [-5, 47]] satisfies Outline,
});

export const ceremony = (stage: Stage, env: Env, yard: Yard, pile: Pile, { name, born, died, things }: Told): Brief => {
  const { atlas, paper, sound, still } = stage;
  const left = strewn(things, pile);
  const curve = (d: string, seed: number, res: number, step = 12): Shape => cut(atlas, along(d, step, 0.8, seed), res);
  const half = pts('0,322 -331,324 -336,-96 -322,-186 -282,-262 -216,-318 -120,-352 0,-362');
  const halves = [cut(atlas, [half], 260), cut(atlas, [mirror(half).map(([x, y], i) => [x && x + (i % 3) * 2, y] as const)], 260)] as const;
  const steps = cut(atlas, [pts('-392,322 390,320 402,364 -404,366')], 240);
  const w = REACH / FACETS;
  const ribbon = outlinesOfRibbon(w);
  const facet = cut(atlas, [ribbon.facet], 110);
  const tip = cut(atlas, [ribbon.tip], 120);
  const fold = cut(atlas, [pts('30,-46 60,-46 -2,46 -32,46')], 80);
  const stud = cut(atlas, [disc(15, 9, 0.06, 4)], 50);
  const loop = curve('M 6 4 C -34 -66 -128 -106 -146 -58 C -156 -12 -138 52 -108 60 C -66 62 -26 34 6 4 Z', 2, 170);
  const hollow = curve('M -40 -8 C -72 -50 -118 -68 -124 -42 C -126 -10 -112 26 -96 30 C -74 28 -54 12 -40 -8 Z', 3, 100, 9);
  const tail = cut(atlas, [pts('-4,6 26,18 -4,96 -26,158 -40,132 -68,140 -38,72')], 140);
  const knot = cut(atlas, [pts('-25,-22 22,-26 27,20 -21,25')], 60);
  const leaves = (n: number, r: number, size: number, seed: number): readonly Outline[] => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + seed;
    return move(pts('0,-10 26,-13 58,-2 28,12 0,9', 2.5, i + seed), Math.cos(a) * r, Math.sin(a) * r, size, a + 1.05 + (i % 3) * 0.24);
  });
  const wreath = [together(atlas, leaves(24, 82, 1.15, 1), 240), together(atlas, leaves(19, 74, 0.86, 2), 200)] as const;
  const blade = cut(atlas, [pts('-13,-26 12,-20 27,40 25,120 4,262 -3,264 -9,130 -15,30')], 220);
  const grip = cut(atlas, [
    pts('-12,14 14,18 4,-40 -10,-86 -14,-112 6,-140 10,-182 -10,-218 -50,-230 -88,-212 -104,-174 -96,-134 -64,-110 -36,-104 -28,-60'),
    pts('-46,-128 -72,-142 -80,-174 -68,-198 -46,-208 -22,-200 -12,-178 -16,-148 -30,-132'),
  ], 230);
  const screw = cut(atlas, [disc(11, 8, 0.05, 6)], 40);
  const flag = cut(atlas, [pts('-29,-2 30,-3 3,66')], 80);

  // The name runs right across the split, so half of every word belongs to each side.
  const wide = fitted(name, 560, 92, 66, { rows: 1, narrow: false });
  const title = wide.size > 42 ? wide : fitted(name, 560, 84, 66, { rows: 2 });
  const words = [[-1, INK.raspberry, env.say.gravesBorn, born], [1, INK.aubergine, env.say.gravesDied, died]] as const;
  const inscribe = (a: number): void => {
    for (const [side, c, word, date] of words) {
      const look = { c, z: 9, on: 8, a };
      if (a) paper.clip(side < 0 ? -400 : 0, -400, 400, 800);
      // Two lines have to clear the flags.
      set(stage, title, 0, title.lines.length > 1 ? -114 : -122, look);
      if (a) paper.clip();
      set(stage, fitted(word, 224, 40, 36, { rows: 1 }), side * 134, -52, look);
      set(stage, fitted(date, 224, 92, 50, { rows: 2 }), side * 134, 16, look);
    }
  };
  // Cuts the letters before anybody is watching.
  inscribe(0);

  const bow = (time: number): void => {
    const c = INK.raspberry;
    const sway = wobble(time * 0.8, 1) * 0.02;
    for (const m of [false, true]) {
      const k = m ? -1 : 1;
      paper.put(tail, 0, 0, { c: mix3(c, INK.beetroot, 0.3), z: 21, on: 16, mirror: m, r: sway * 2 });
      paper.put(loop, 0, 0, { c, z: 26, on: 16, mirror: m, r: (0.1 + sway) * k });
      paper.put(hollow, 0, 0, { c: INK.beetroot, z: 26.5, on: 26, mirror: m, r: (0.1 + sway) * k });
    }
    paper.put(knot, 0, 0, { c: mix3(c, INK.white, 0.12), z: 30, on: 26 });
  };
  /** `down` is 1 once it has come to rest, where its ribbons bunch up on the ground. */
  const ring = (time: number, down: number): void => {
    const sway = wobble(time * 0.6, 3) * 0.02;
    for (const m of [false, true]) paper.put(tail, 0, 78, { c: INK.night, z: 19, on: 8, mirror: m, s: lerp(0.95, 0.5, down), r: sway });
    paper.put(wreath[0], 0, 0, { c: mix3(INK.bottle, INK.night, 0.2), z: 24, on: 16, r: sway });
    paper.put(wreath[1], 0, 0, { c: INK.leaf, z: 27, on: 24, r: sway });
    for (const [i, a, s, ink] of [[1, 2.2, 1.25, 'white'], [2, 1.45, 1.5, 'white'], [3, 0.75, 1.2, 'lilac'], [4, -1.2, 0.95, 'white'], [5, 3.9, 0.9, 'lilac']] as const)
      yard.bloom(paper, Math.cos(a) * 80, Math.sin(a) * 80, s, INK[ink], i, 30, 0.1);
  };
  const bunting = (time: number): void => {
    const n = 14;
    const at = (i: number): readonly [number, number] => {
      const u = i / n;
      return [lerp(-352, 352, u), -262 + Math.sin((u % 0.5) * 2 * Math.PI) * 58 + (Math.abs(u - 0.5) < 0.01 ? -4 : 0) - Math.abs(u - 0.5) * 60];
    };
    for (let i = 0; i < n; i++) {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      const r = Math.atan2(by - ay, bx - ax);
      const gay = i < n / 2;
      const c = gay ? INK[FLAGS[i] ?? 'marigold'] : INK.aubergine;
      paper.put(flag, (ax + bx) / 2, (ay + by) / 2, { c, z: 14, on: 8, r, rx: (gay ? 0.22 : 0.05) * wobble(time * 1.6, i), s: 0.95 });
      paper.rect((ax + bx) / 2, (ay + by) / 2, Math.hypot(bx - ax, by - ay) + 2, 4, { c: gay ? INK.white : INK.night, z: 15, on: 8, r });
    }
  };
  const scissors = (c: number, time: number, hot: boolean): void => {
    const down = smooth(c, 0.35, 1.15) * (1 - smooth(c, 1.75, 2.9));
    const y = lerp(-418, -168, down) + wobble(time * 0.7, 5) * 5 * (1 - down) + (hot ? 16 * (1 - down) : 0);
    const a = c < 1.3 ? lerp(0.1, 0.36, smooth(c, 0.2, 0.9)) : c < SNIP ? lerp(0.36, 0.015, (c - 1.3) / 0.15) : lerp(0.015, 0.13, smooth(c, 1.9, 3));
    paper.push(0, y, 0.05 * (1 - down));
    for (const m of [true, false]) {
      const z = m ? 62 : 67;
      const r = a * (m ? 1 : -1);
      paper.put(blade, 0, 0, { c: m ? mix3(INK.snow, INK.petrol, 0.25) : INK.snow, z, on: 12, r, mirror: m });
      paper.put(grip, 0, 0, { c: m ? mix3(INK.marigold, INK.poppy, 0.35) : INK.marigold, z: z + 2, on: 12, r, mirror: m });
    }
    paper.put(screw, 0, 0, { c: INK.straw, z: 71, on: 69 });
    paper.pop();
  };
  /** `c` is the second hand of the ceremony: tied, snipped, hanging. `again` is 1 when the ribbon has to be tied back first. */
  const cutting = (c: number, again: number, time: number): void => {
    const [bright, black] = [INK.raspberry, INK.aubergine];
    const fall = Math.max((1 - settle(c / 0.8)) * again, smooth(c, SNIP, SNIP + 0.05) * glide(clamp((c - 1.2) / 1.5)));
    const loose = c > SNIP && c < 9 ? 1 : 0;
    for (const side of [-1, 1] as const) {
      const ink: RGB = side < 0 ? bright : black;
      let [x, y] = [side * REACH, 14];
      let hang: readonly [number, number, number] = [0, 0, 0];
      for (let j = 0; j < FACETS; j++) {
        const late = clamp(fall * 1.5 - (j / FACETS) * 0.5);
        const a = late * (1.57 + (j % 2 ? 0.17 : -0.13)) + Math.sin(late * Math.PI) * 0.25 * loose * (j / FACETS) + wobble(time * 0.7, side + 2) * 0.02 * late;
        const c2 = mix3(ink, side < 0 ? INK.beetroot : INK.lilac, (j % 2 ? 0.26 : 0) * late + (side > 0 ? 0.08 : 0));
        paper.put(j === FACETS - 1 ? tip : facet, x, y, { c: c2, z: 16 + late * 5, on: 8, r: side < 0 ? a : -a, mirror: side > 0, ry: late * (j % 2 ? 0.35 : -0.2), seed: j });
        // The bow and the wreath slide down their own ribbon as it falls.
        const slid = lerp(2.45, 4.3, late) - j;
        if (slid >= 0 && slid < 1) hang = [x - side * Math.cos(a) * w * slid - side * 14 * late, y + Math.sin(a) * w * slid, a];
        x += -side * Math.cos(a) * w;
        y += Math.sin(a) * w;
      }
      paper.put(stud, side * REACH, 14, { c: side < 0 ? INK.marigold : mix3(INK.lilac, INK.night, 0.5), z: 20, on: 16 });
      paper.push(hang[0], hang[1] + (side < 0 ? 0 : 26), side < 0 ? hang[2] * 0.22 : -hang[2] * 0.16, 0.84);
      if (side < 0) bow(time);
      else ring(time, fall);
      paper.pop();
    }
    if (fall < 0.02) paper.put(fold, 0, 14, { c: mix3(black, bright, 0.4), z: 18, on: 16 });
  };
  const remains = (): void => {
    for (const put of left) put();
    // Nothing is left but what the scissors dropped.
    if (!left.length) for (let i = 0; i < 11; i++)
      paper.put(flag, -300 + i * 38 + hash(i, 3) * 20, 366 + hash(i, 4) * 34, { c: INK[FLAGS[i % FLAGS.length] ?? 'marigold'], z: 10, on: 9, r: hash(i, 5) * TAU, s: 0.3 + hash(i, 6) * 0.3 });
  };

  let since = 0;
  let again = 0;
  let snipped = true;
  return {
    restart: () => {
      since = -0.5;
      again = 0;
      snipped = false;
    },
    draw: (f, here, slide, room) => {
      const s = Math.min(room.w / 780, room.h / 788);
      const x = room.x + room.w / 2 + slide;
      const y = room.y + room.h / 2 - (stage.tall ? 24 * s : 0);
      if (here) since += f.dt;
      // Without motion the dates have to be there from the start.
      const c = still ? (again ? 0 : 9) : since;
      if (here && !snipped && c > SNIP) {
        snipped = true;
        sound.hit('click');
        sound.hit('flutter');
      }
      const hot = here && stage.spot('ribbon', env.say.gravesRibbon, x, y - 60 * s, 560 * s, 520 * s, () => {
        if (still) again = 1 - again;
        else if (since > 2.4) {
          since = 0;
          again = 1;
          snipped = false;
        }
      });
      paper.push(x, y, 0, s);
      yard.ground(paper, (stage.hh - y) / s, NIGHT.brow, 6);
      const dusk = mix3(INK.lilac, INK.night, 0.34);
      paper.put(halves[1], 16, -5, { c: mix3(dusk, INK.night, 0.55), z: 4 });
      paper.put(halves[0], 0, 0, { c: mix3(INK.snow, INK.night, 0.06), z: 8 });
      paper.put(halves[1], 0, 0, { c: dusk, z: 8 });
      paper.glow(240, 300, 330, INK.poppy, 0.2);
      paper.glow(240, 280, 170, INK.marigold, 0.2);
      paper.put(steps, 0, 0, { c: mix3(INK.lilac, INK.night, 0.6), z: 9 });
      inscribe(1);
      bunting(f.t);
      cutting(c, still ? 0 : again, f.t);
      remains();
      paper.pop();
      if (here) stage.goose(x - 356 * s, y + 384 * s, 176 * s, { flip: true, z: 20, on: 9 });
      paper.push(x, y, 0, s);
      scissors(c, f.t, hot);
      const flick = flicker(f.t, 5);
      yard.candle(paper, 296, 372, 1.7, 1, 1, flick);
      yard.shine(paper, 296, 372, 1.7, 1, flick * 0.8);
      paper.pop();
    },
  };
};
