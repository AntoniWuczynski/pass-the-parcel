import { clearest, dark, distinct } from '../../contrast.js';
import { along, box, disc, move, pts, star } from '../../cut.js';
import type { InkName } from '../../ink.js';
import { type Point, clamp, lerp } from '../../math.js';
import { fitted, print } from '../../things/printed.js';
import { type Thing, Things } from '../../things/things.js';
import type { Design } from './designs.js';
import { type Pen, broken, compose, even, inside, leftward, length, wordsOf } from './letters.js';
import { curve, dated, ground, paint, placed, stack, within } from './press.js';

/** Posters that look back at you. */

// ---------------------------------------------------------------- What was in the smallest doll

const LID = 'M -50 0 C -53 -22 -47 -38 -35 -47 C -46 -62 -44 -98 0 -100 C 44 -98 46 -62 35 -47 C 47 -38 53 -22 50 0 C 30 8 -30 8 -50 0 Z';
const KERCHIEF = 'M -35 -47 C -46 -62 -44 -98 0 -100 C 44 -98 46 -62 35 -47 C 20 -36 -20 -36 -35 -47 Z';

/** The upper half of a doll, 100 units wide. `glance` is where it looks, -1 to 1. */
const lid = (c: Pen, coat: InkName, scarf: InkName, flower: InkName, glance: number): void => {
  curve(c, coat, LID, 7, 2);
  curve(c, scarf, KERCHIEF, 7, 3);
  stack(c, scarf, pts('0,-44 -16,-30 -7,-26'), pts('0,-44 14,-28 5,-25'));
  paint(c, 'tissue', move(disc(27, 13, 0.02, 4), 0, -66));
  paint(c, 'aubergine', pts('0,-94 -16,-90 -27,-76 -28,-62 -20,-72 -6,-81 0,-86 6,-81 20,-72 28,-62 27,-76 16,-90'));
  for (const side of [-1, 1]) {
    stack(c, 'aubergine', pts(`${side * 4},-67 ${side * 11},-74 ${side * 19},-68 ${side * 22},-70 ${side * 19},-64 ${side * 11},-62`));
    paint(c, 'white', pts(`${side * 6},-67 ${side * 11},-71 ${side * 17},-67 ${side * 11},-64`));
    paint(c, 'aubergine', move(disc(3.2, 7, 0.05, side + 3), side * 11.4 + glance * 2.4, -67.4));
    paint(c, 'pink', move(disc(5.6, 9, 0.05, side + 5), side * 16, -55));
  }
  paint(c, 'poppy', pts('-6,-52 -2,-54 0,-52.6 2,-54 6,-52 0,-46.6'));
  for (const side of [-1, 1]) placed(c, side * 27, -20, side * 0.3, 1, () => {
    paint(c, flower, star(6, 9.5, 5.6, 0.05, 3));
    paint(c, scarf, disc(3, 7, 0.05, 4));
  });
};

/** Width and upper edge of every bowl, smallest first, for one to four of them. */
const NESTS: readonly (readonly (readonly [w: number, y: number])[])[] = [
  [[610, 640]],
  [[400, 478], [660, 694]],
  [[318, 398], [496, 548], [672, 722]],
  [[262, 322], [384, 450], [516, 590], [676, 746]],
];

export const dolls: Design = {
  inks: ['raspberry', 'cornflower', 'petrol', 'poppy'],
  tear: ['top right', 96, 60],
  draw: (c, { words, thing, when }, s) => {
    const [near, far] = [s.cool, s.hot];
    const nest = NESTS[clamp(Math.ceil(length(words) / 13), 1, Math.min(4, words.length)) - 1] ?? [];
    /** Where the front of a bowl begins below its rim, and where the next one hides it. */
    const from = ([w, y]: readonly [number, number]): number => y + w * 0.125;
    const until = (i: number): number => (nest[i + 1] ? (nest[i + 1]?.[1] ?? 0) + (nest[i + 1]?.[0] ?? 0) * 0.075 : 942);
    const shares = broken(words, nest.length, true, (i) => { const bowl = nest[i] ?? [1, 0]; return bowl[0] * (until(i) - from(bowl)); });
    const coat = (i: number): InkName => ((nest.length - i) % 2 ? near : far);
    const scarf = (i: number): InkName => ((nest.length - i) % 2 ? far : near);
    const [w0, y0] = nest[0] ?? [300, 400];
    ground(c, s.main);
    // The lids have been put aside and cannot take their eyes off what was inside.
    const last = nest.length - 1;
    const lift = y0 - 322;
    placed(c, 78, 520 + lift * 0.6, 0.12, 3.5, () => lid(c, coat(last), scarf(last), s.pale, 1));
    placed(c, 650, 440 + lift * 0.7, -0.16, 2.9, () => lid(c, scarf(last), coat(last), s.pale, -1));
    for (const [w, y] of nest) paint(c, 'aubergine', move(disc(w / 2, 24, 0.008, 3, 0.2), 360, y));
    if (thing) {
      const { k, h } = fitted(thing, Math.min(330, w0 * 0.92), y0 - 34);
      print(c, thing, 360, y0 + Math.min(w0 * 0.08, h * 0.1), k, { on: [s.main, coat(last), scarf(last)], turn: 0.03 });
    } else placed(c, 360, y0 + w0 * 0.03, 0.04, Math.min(3.1, (y0 - 50) / 100, (w0 * 0.72) / 100), () => {
      curve(c, far, 'M -50 -2 C -55 20 -40 44 -30 60 L 30 60 C 40 44 55 20 50 -2 Z', 9, 4);
      lid(c, far, near, s.pale, 0);
    });
    nest.forEach(([w, y], i) => {
      const k = w / 100;
      const h = until(i) - y + w * 0.3;
      const paper = coat(i);
      curve(c, paper, `M ${360 - 50 * k} ${y} C ${360 - 30 * k} ${y + 13 * k} ${360 + 30 * k} ${y + 13 * k} ${360 + 50 * k} ${y} C ${360 + 58 * k} ${y + h * 0.4} ${360 + 50 * k} ${y + h * 0.8} ${360 + 36 * k} ${y + h} L ${360 - 36 * k} ${y + h} C ${360 - 50 * k} ${y + h * 0.8} ${360 - 58 * k} ${y + h * 0.4} ${360 - 50 * k} ${y} Z`, w / 20, w);
      const room = until(i) - from([w, y]);
      const text = even(wordsOf(shares[i]?.text ?? ''), w * 0.9, room - 6, { air: 0.02 });
      compose(c, text, 360, from([w, y]) + (room - text.h) / 2, { ink: clearest(paper, s.pale, 'aubergine', 'white'), align: 'middle', loose: 0.03, cut: i });
    });
    dated(c, when, 360, 984, clearest(s.cool, 'aubergine', s.pale), 'middle');
  },
};

// ---------------------------------------------------------------- Hat, coat, and something else in between

const CROWN = 'M 240 330 C 232 262 246 176 302 168 C 328 164 342 184 362 184 C 384 184 398 162 426 166 C 480 174 494 250 490 322 Z';
const BRIM = 'M 96 366 C 150 296 252 304 362 302 C 470 300 566 282 628 326 C 642 350 566 358 500 352 C 420 344 306 344 236 362 C 176 380 92 400 96 366 Z';
const BAND = 'M 237 300 C 300 286 430 284 491 292 L 491 326 C 430 320 300 322 240 336 Z';
const COAT = 'M -30 1020 L -30 850 C 20 764 122 716 226 672 C 268 716 318 742 360 778 C 402 742 452 716 494 672 C 598 716 700 764 750 850 L 750 1020 Z';

/** How much of a head goes into the hat, of its height. Whoever has eyes wants to see where this is going. */
const tucked = (thing: Thing): number => {
  const { x, y, w, h } = Things.box(thing);
  const [ex, ey, r] = Things.drawing(thing).eyes ?? [0, 0, 0];
  // The brim hangs down on the left.
  const droop = Math.max(0, 0.35 - (ex - x) / w) * 0.3;
  return clamp((ey - r * 1.3 - y) / h - droop - 0.03, 0, 0.16);
};

export const figure: Design = {
  inks: ['pink', 'mint', 'lilac', 'marigold'],
  tear: ['top right', 74, 96],
  draw: (c, { words, thing, when }, s) => {
    const cloth: InkName = dark(s.main) ? (s.main === 'aubergine' ? 'beetroot' : 'aubergine') : s.deep;
    const back = leftward(words);
    // As much as goes over the hat, the rest on the coat. A few words are all for the coat.
    const few = length(words) <= 13 || words.length === 1;
    const [over = null, under] = few ? [null, broken(words, 1, true)[0]] : broken(words, 2, true, (i) => [0.42, 0.58][i] ?? 1);
    const top = over ? even(wordsOf(over.text), 640, 178, { air: 0.02, most: 170 }) : { rows: [], w: 0, h: 0 };
    ground(c, s.main);
    compose(c, top, back ? 684 : 36, 40, { ink: clearest(s.main, cloth, s.pale, 'white'), align: back ? 'right' : 'left', loose: 0.04 });
    const face = thing ? fitted(thing, 380, Math.min(534 - top.h, (474 - top.h) / (1 - tucked(thing)))) : null;
    // A flat head would sink into the collar, so it gets a longer neck.
    const chin = 706 - (face ? clamp((340 - face.h) * 0.6, 0, 120) : 0);
    // A flat head pulls the hat down with it.
    const lift = Math.max(60 + top.h - 170, thing && face ? chin - face.h * (1 - tucked(thing)) - 342 : -Infinity);
    const brow = 342 + lift;
    // The hand that keeps the hat on.
    const wrist = 588 + lift;
    const glove = distinct(s.main, s.pale, 'tissue', 'straw');
    curve(c, cloth, `M 540 1010 C 660 960 704 880 706 790 L 700 ${wrist} L 602 ${wrist - 16} C 596 ${wrist + 90} 560 750 500 790 Z`, 20, 8);
    placed(c, -26, lift - 58, 0, 1, () => paint(c, glove, pts('628,632 720,650 742,540 730,470 664,452 640,500 606,470 594,486 622,560')));
    if (thing && face) {
      paint(c, cloth, pts(`262,720 280,${chin - 66} 440,${chin - 66} 458,720 360,790`));
      print(c, thing, 360, chin, face.k, { on: [s.main, cloth] });
    } else {
      // Nobody is in. What shows through is whatever the poster has been pasted on.
      curve(c, 'aubergine', `M 214 ${brow + 10} C 176 ${brow + 90} 184 ${brow + 170} 140 ${chin - 60} C 200 ${chin - 10} 270 ${chin - 30} 300 ${chin - 70} L 430 ${chin - 70} C 470 ${chin - 30} 540 ${chin - 30} 584 ${chin - 70} C 530 ${brow + 170} 520 ${brow + 90} 506 ${brow} Z`, 24, 3);
      paint(c, s.pale, pts(`290,${chin - 110} 430,${chin - 112} 446,${chin + 10} 360,${chin + 70} 274,${chin + 10}`));
      const [mid, half] = [(brow + chin - 60) / 2, (chin - 60 - brow) / 2];
      paint(c, s.pale, move(disc(1, 22, 0.012, 2), 0, 0).map(([x, y]): Point => [360 + x * 112, mid + y * (half + 24)]));
      c.globalCompositeOperation = 'destination-out';
      paint(c, 'night', move(disc(1, 20, 0.015, 3), 0, 0).map(([x, y]): Point => [360 + x * 88, mid + y * half]));
      c.globalCompositeOperation = 'source-over';
    }
    const low = even(wordsOf(under?.text ?? ''), 654, few ? 170 : 150, { air: 0.02, narrow: !few });
    curve(c, cloth, COAT, 26, 4);
    // Shirt, tie, and the collar turned up against whatever is coming.
    paint(c, s.pale, pts('292,706 360,764 428,706 408,820 360,840 312,820'));
    paint(c, s.hot, pts('338,742 382,742 374,772 386,860 334,860 346,772'));
    paint(c, cloth, box(300, 200).map(([x, y]): Point => [x + 360, y + Math.min(852, 948 - low.h - 16) + 100]));
    paint(c, cloth, pts('212,560 236,560 352,772 330,850 214,690'), pts('508,560 484,560 368,772 390,850 506,690'));
    for (const side of [-1, 1]) paint(c, s.hot, pts(`${360 + side * 148},566 ${360 + side * 130},566 ${360 + side * 16},764 ${360 + side * 24},786`));
    placed(c, 362, 320 + lift, -0.045, 1.06, () => {
      c.translate(-362, -320);
      curve(c, cloth, CROWN, 22, 5);
      curve(c, s.hot, BAND, 20, 6);
      curve(c, cloth, BRIM, 24, 7);
    });
    for (const [i, [x, y, l]] of ([[646, 470, 64], [668, 458, 82], [691, 456, 82], [712, 466, 62]] as const).entries()) paint(c, glove, move(pts(`-11,14 -12,${-l + 10} -5,${-l} 6,${-l} 12,${-l + 11} 11,14`), x - 26, y + lift - 58, 1, -0.24 + i * 0.09));
    compose(c, low, back ? 686 : 34, 948 - low.h, { ink: clearest(cloth, s.pale, 'white'), align: back ? 'right' : 'left', loose: 0.04, cut: 3 });
    dated(c, when, back ? 690 : 32, 982, dark(s.main) ? s.hot : s.main, back ? 'right' : 'left');
  },
};

// ---------------------------------------------------------------- Open wide

const UPPER = 'M -34 520 C 40 370 150 126 262 104 C 306 96 336 134 360 158 C 384 134 414 96 458 104 C 570 126 680 370 754 520 C 660 390 560 280 440 268 C 410 266 384 280 360 280 C 336 280 310 266 280 268 C 160 280 60 390 -34 520 Z';
const LOWER = 'M -34 520 C 30 720 170 884 360 884 C 550 884 690 720 754 520 C 750 800 600 1046 360 1046 C 120 1046 -30 800 -34 520 Z';
const THROAT = 'M -30 520 C 60 380 160 260 280 250 L 440 250 C 560 260 660 380 750 520 C 690 740 550 920 360 920 C 170 920 30 740 -30 520 Z';

export const mouth: Design = {
  inks: ['raspberry', 'poppy', 'beetroot', 'cornflower'],
  tear: ['top left', 84, 70],
  draw: (c, { words, thing, when }, s) => {
    const inner: InkName = s.main === 'aubergine' || s.main === 'night' ? 'beetroot' : 'aubergine';
    const tongue: InkName = s.main === 'raspberry' || s.main === 'poppy' ? 'pink' : 'raspberry';
    ground(c, s.cool);
    for (const side of [-1, 1]) curve(c, inner, `M ${360 + side * 34} 44 C ${360 + side * 44} 12 ${360 + side * 92} 14 ${360 + side * 96} 48 C ${360 + side * 80} 60 ${360 + side * 50} 60 ${360 + side * 34} 44 Z`, 12, 3);
    curve(c, inner, THROAT, 26, 3);
    // Upper teeth, one of them gold, and the tips of the lower ones.
    const bite = (x: number): number => 368 + ((x - 360) / 264) ** 2 * 44;
    within(c, along(THROAT, 26), () => [84, 150, 222, 300, 380, 460, 536, 600].forEach((x, i, all) => {
      const w = (all[i + 1] ?? 664) - x;
      paint(c, i === 2 ? (s.hot === 'marigold' ? 'marigold' : 'straw') : 'white', pts(`${x},200 ${x + w - 5},200 ${x + w - 6},${bite(x + w) - 12} ${x + w - 17},${bite(x + w)} ${x + 12},${bite(x)} ${x + 2},${bite(x) - 13}`, 2.5, i + 2));
    }));
    [[204, 34], [256, 40], [310, 44], [364, 44], [418, 40], [470, 32]].forEach(([x = 0, h = 0], i) => paint(c, 'white', move(pts(`0,0 48,0 50,60 -2,60`, 2.5, i + 12), x, 846 - h + Math.abs(x - 340) * 0.05)));
    curve(c, tongue, 'M 140 890 C 156 792 256 764 330 768 C 350 770 356 782 364 782 C 374 782 384 768 404 768 C 474 766 566 802 584 890 C 540 950 180 950 140 890 Z', 22, 5);
    paint(c, inner, pts('359,789 368,789 366,910 362,910'));
    const spoon = thing ? fitted(thing, 340, clamp(330 - length(words) * 2.6, 176, 250)) : null;
    const [roof, floor] = [430, spoon ? 836 - spoon.h : 766];
    // Half as wide as the hole is at that height.
    const half = (y: number): number => (y < 520 ? lerp(296, 344, (y - 430) / 90) : 344 * Math.sqrt(Math.max(0.05, 1 - ((y - 520) / 380) ** 2)));
    const text = inside(words, floor - roof, (u) => 2 * half(lerp(roof, floor, u)) - 40, { air: 0.03, most: 230 });
    compose(c, text, 360, roof, { ink: clearest(inner, s.pale, 'white'), align: 'middle', loose: 0.05 });
    if (thing && spoon) print(c, thing, 360, 866, spoon.k, { on: [tongue, inner], turn: -0.04 });
    curve(c, s.main, LOWER, 24, 6);
    curve(c, s.main, UPPER, 24, 7);
    // A little light on wet lips.
    paint(c, s.pale, pts('196,166 238,138 252,144 214,184'), pts('526,924 592,874 602,886 544,940'));
    stack(c, s.pale, move(box(20, 12, 2, 3), 188, 202, 1, -0.7));
    dated(c, when, 360, 976, clearest(s.main, s.pale, 'white', 'aubergine'), 'middle');
  },
};
