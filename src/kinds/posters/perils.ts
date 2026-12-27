import { apart, clearest, dark, distinct, legible } from '../../contrast.js';
import { type Outline, box, disc, move, pts } from '../../cut.js';
import type { InkName } from '../../ink.js';
import { type Point, TAU, clamp, lerp } from '../../math.js';
import { GOOSE, fitted, print } from '../../things/printed.js';
import type { Thing } from '../../things/things.js';
import type { Design } from './designs.js';
import { type Pen, block, compose, even, leftward, length, set } from './letters.js';
import { W, apartFrom, crest, curve, dated, ground, outline, paint, placed, thread } from './press.js';

/** Posters on which something is about to happen to somebody. */

// ---------------------------------------------------------------- Something is coming up from below

/** A boat folded out of a newspaper. */
const BOAT: Thing = { parts: [
  { d: 'M-40 -44 L0 -128 L42 -44 Z', ink: 'white' },
  { d: 'M0 -128 L42 -44 L4 -44 Z', ink: 'sky' },
  { d: 'M-98 -70 L-40 -44 L42 -44 L98 -72 L62 0 L-60 0 Z', ink: 'white' },
  { d: 'M-60 -30 h70 v5 h-70 Z M-54 -18 h88 v5 h-88 Z', ink: 'aubergine' },
] };

export const jaws: Design = {
  inks: ['petrol', 'sky', 'cornflower', 'mint'],
  tear: ['top left', 110, 64],
  draw: (c, { words, thing, when }, s) => {
    // White is no colour for water.
    const [sky, water] = apart('white', s.main) < 0.1 ? [s.main, s.cool] : [distinct(s.main, s.pale, 'straw'), s.main];
    const skin = distinct(water, s.deep, s.cool);
    ground(c, sky);
    paint(c, s.hot, move(disc(74, 15, 0.02, 3), 596, 96));
    const wave = (y: number, deep: number, seed: number): Outline => [...Array.from({ length: 19 }, (_, i): Point => [-10 + i * 41.5, y + (i % 2 ? deep : -deep) + Math.sin(i * 2.4 + seed) * 4]), [760, 1010], [-20, 1010]];
    const foam = distinct(water, s.cool, 'sky');
    paint(c, foam, wave(226, 9, 1));
    // Drawn before the nearer water, so that it sits in the sea and not on it.
    const float = thing ?? BOAT;
    const { k } = fitted(float, 320, 214);
    print(c, float, 352, 262, k, { on: [sky, foam], turn: -0.05 });
    paint(c, water, wave(256, 9, 2));
    // The far side of the mouth, then the two jaws, then what they are for.
    paint(c, s.hot === 'raspberry' || s.hot === 'poppy' ? s.hot : 'raspberry', pts('150,420 250,474 366,496 486,470 590,410 470,660 260,660'));
    curve(c, skin, 'M 124 318 C 176 372 206 450 246 520 C 280 574 320 604 362 612 C 408 604 450 570 486 512 C 526 444 556 366 612 306 C 664 392 690 520 700 660 C 708 780 706 900 712 1016 L 8 1016 C 14 900 12 780 20 660 C 30 520 62 400 124 318 Z', 30, 4);
    const tooth = (x: number, y: number, tx: number, ty: number, seed: number): void => {
      const l = Math.hypot(tx - x, ty - y);
      const [ux, uy] = [(tx - x) / l, (ty - y) / l];
      paint(c, 'white', pts(`${x + uy * 21},${y - ux * 21} ${tx},${ty} ${x - uy * 21},${y + ux * 21}`, 2, seed));
    };
    [[150, 366, 210, 372], [178, 414, 244, 416], [206, 466, 274, 462], [238, 520, 300, 506], [280, 570, 326, 536], [584, 358, 520, 368], [552, 408, 486, 412], [522, 460, 452, 456], [490, 514, 424, 500], [446, 564, 396, 532]].forEach(([x = 0, y = 0, tx = 0, ty = 0], i) => tooth(x, y, tx, ty, i));
    // It only has eyes for one thing.
    paint(c, 'white', move(disc(35, 12, 0.03, 2), 116, 498));
    paint(c, 'night', move(disc(17, 9, 0.04, 3), 126, 485));
    paint(c, skin, pts('70,462 158,474 160,456 104,436'));
    for (const i of [0, 1, 2]) curve(c, water, `M ${600 + i * 24} ${510 + i * 6} C ${586 + i * 24} 546 ${588 + i * 24} 580 ${602 + i * 24} ${606 - i * 6} C ${598 + i * 24} 578 ${598 + i * 24} 546 ${612 + i * 24} ${514 + i * 6} Z`, 14, i);
    const text = even(words, 634, 306, { air: 0.03, most: 220 });
    compose(c, text, 360, 640 + (306 - text.h) / 2, { ink: clearest(skin, s.pale, 'white'), align: 'middle', loose: 0.04, cut: 1 });
    dated(c, when, 360, 982, clearest(skin, s.cool, 'white'), 'middle');
  },
};

// ---------------------------------------------------------------- Its shadow is much larger

/** A hand held up to the light, with the fingers for a beak. */
const HAND: Thing = { parts: [
  { d: 'M-22 0 C-24 -30 -20 -54 -24 -78 C-34 -92 -38 -106 -34 -122 L-112 -128 L-118 -141 L-108 -150 L-42 -152 C-30 -170 -8 -178 14 -170 C34 -160 38 -138 32 -116 C26 -96 20 -78 22 -54 L26 0 Z', ink: 'tissue' },
  { d: 'M-24 -112 L-90 -98 L-98 -106 L-92 -116 L-30 -132 Z', ink: 'tissue' },
  { d: 'M-110 -140 L-44 -143 L-44 -140 L-110 -137 Z', ink: 'beetroot' },
  { d: 'M-36 -44 L36 -40 L44 6 L-42 6 Z', ink: 'poppy' },
] };

export const shadow: Design = {
  inks: ['marigold', 'leaf', 'lilac', 'straw'],
  tear: ['bottom left', 96, 60],
  draw: (c, { words, thing, when }, s) => {
    const [wall, shade] = dark(s.main) ? [s.hot, s.main] : [s.main, s.deep];
    const floor = 884;
    const back = leftward(words);
    const it = thing ?? HAND;
    /** Without a thing, one hand does it, and does it well. */
    const thrown = thing ?? GOOSE;
    const small = fitted(it, 190, 170);
    const text = block(words, 652, clamp(300 + length(words) * 6, 330, 640), { air: 0.05 }, [0.95, 1.9]);
    const lettering = (on: Pen, ink: InkName): void => compose(on, text, back ? 686 : 34, 40, { ink, loose: 0.02, align: back ? 'right' : 'left' });
    // Light from low down on the left makes the shadow long and lets it lean. It climbs well into the lettering, but a goose has to stay a goose.
    const cast = (o: Outline): Outline => o.map(([x, y]): Point => [x + (floor - y) * 0.13, floor - (floor - y) * 1.08]);
    const large = fitted(thrown, 540, (floor - 40 - text.h * (thing ? 0.45 : 1.08)) / 1.08);
    const silhouette = outline(thrown, 640 - large.w * 0.56, floor, large.k).map((piece) => piece.map(cast));
    ground(c, wall);
    lettering(c, clearest(wall, shade, 'night', 'white'));
    apartFrom(c, (own) => {
      for (const piece of silhouette) paint(own, shade, ...piece);
      own.globalCompositeOperation = 'source-atop';
      lettering(own, clearest(shade, wall, s.pale, 'white'));
    });
    paint(c, shade, pts(`-10,${floor - 3} 730,${floor + 3} 730,1010 -10,1010`));
    print(c, it, 122, floor + 34, small.k, { on: [wall, shade] });
    dated(c, when, 690, 968, clearest(shade, wall, 'white'), 'right');
  },
};

// ---------------------------------------------------------------- Downhill

export const slope: Design = {
  inks: ['white', 'tissue', 'snow', 'poppy'],
  tear: ['top left', 120, 80],
  draw: (c, { words, thing, when }, s) => {
    const back = leftward(words);
    const tilt = back ? 0.2 : -0.2;
    const hill = dark(s.main) ? s.cool : clearest(s.main, s.deep, 'night');
    ground(c, s.main);
    paint(c, s.hot, move(disc(208, 22, 0.012, 4), back ? 252 : 470, 252));
    placed(c, 360, 498, tilt, 1, () => {
      const m = back ? -1 : 1;
      paint(c, hill, pts('-520,0 520,0 520,900 -520,900'));
      const it = thing ? fitted(thing, 330, 330) : null;
      // It has come down from there, and fast.
      for (const [i, [y, from, to]] of ([[34, 150, 420], [96, 200, 470], [160, 130, 400], [226, 190, 440]] as const).entries()) paint(c, i % 2 ? s.cool : hill, move(box(to - from, 12, 2, i), ((from + to) / 2) * m, -y * ((it?.h ?? 230) / 300)));
      if (thing && it) print(c, thing, 20 * m, 4, it.k, { on: [s.main, s.hot], flip: back, turn: -0.06 * m });
      else {
        paint(c, s.cool, move(disc(118, 18, 0.015, 5), 10 * m, -116));
        paint(c, s.pale === s.main ? hill : s.pale, pts('-96,-196 -66,-222 120,-46 96,-20').map(([x, y]): Point => [(x + 4) * m, y + 4]));
      }
    });
    // The lettering stands upright on the same slope, as if it had been painted on the side of a house.
    c.save();
    c.transform(1, Math.tan(tilt), 0, 1, 360, 498);
    const text = block(words, 648, 384, { air: 0.05 }, [0.85, 1.75]);
    const shout = legible(s.hot, hill) > 0.33 ? s.hot : s.cool;
    compose(c, text, back ? 324 : -324, 34, (row) => ({ ink: row && row === text.rows.length - 1 && legible(shout, hill) > 0.33 ? shout : clearest(hill, s.pale, 'white', 'aubergine'), loose: 0.015, align: back ? 'right' : 'left', cut: row }));
    c.restore();
    dated(c, when, back ? 36 : 684, 972, clearest(hill, s.pale, 'white', 'aubergine'), back ? 'left' : 'right');
  },
};

// ---------------------------------------------------------------- Somebody is pulling the strings

export const strings: Design = {
  inks: ['mint', 'lilac', 'bottle', 'tissue'],
  tear: ['bottom right', 70, 100],
  draw: (c, { words, thing, when }, s) => {
    ground(c, s.main);
    const line: InkName = clearest(s.main, s.deep, 'white');
    const cuff = distinct(s.main, s.pale, s.hot);
    const papers = [s.pale, s.hot, s.cool, s.deep].filter((ink, i, all) => apart(ink, s.main) > 0.16 && all.indexOf(ink) === i);
    const foot = thing ? 640 : 800;
    const top = 214;
    const text = even(words, 560, foot - top - 40, { air: 0.66, most: 190 });
    const slips = text.rows.map(({ row, y, size }, i) => {
      const [high, low] = [y - (row.up / 1000) * size - 18, y + (row.down / 1000) * size + 18];
      const w = Math.max(190, (row.wide / 1000) * size + 56);
      return { x: 360 + (i % 2 ? 1 : -1) * Math.min(26, (690 - w) / 2), y: top + 20 + (high + low) / 2 + (foot - top - 40 - text.h) / 2, w, h: low - high, turn: (i % 2 ? 1 : -1) * 0.022, row, size, base: (y - (high + low) / 2) };
    });
    const corner = (i: number, side: number, edge: number): Point => {
      const p = slips[i];
      if (!p) return [360, top];
      const [x, y] = [side * (p.w / 2 - 22), edge * (p.h / 2 - 8)];
      return [p.x + x * Math.cos(p.turn) - y * Math.sin(p.turn), p.y + x * Math.sin(p.turn) + y * Math.cos(p.turn)];
    };
    const tips = [[248, 168], [304, 192], [360, 200], [416, 190], [470, 160]] as const;
    for (const side of [-1, 1]) {
      thread(c, line, tips[side < 0 ? 0 : 4], corner(0, side, -1));
      slips.slice(1).forEach((_, i) => thread(c, line, corner(i, side, 1), corner(i + 1, side, -1)));
    }
    // What hangs at the bottom of it all.
    const last = slips.length - 1;
    if (thing) {
      const { k, w } = fitted(thing, 340, 280);
      const shape = outline(thing, 360, 960, k).flat();
      for (const side of [-1, 1]) {
        const x = 360 + side * w * 0.3;
        thread(c, line, corner(last, side * Math.min(1, 400 / (slips[last]?.w ?? 400)), 1), [x, crest(shape, x) + 8]);
      }
      print(c, thing, 360, 962, k, { on: s.main, turn: 0.05 });
    } else {
      thread(c, line, corner(last, 0, 1), [372, 850]);
      paint(c, s.hot, move(disc(58, 16, 0.02, 5), 372, 890));
      paint(c, line, move(disc(20, 9, 0.04, 6), 372, 890));
    }
    slips.forEach((p, i) => placed(c, p.x, p.y, p.turn, 1, () => {
      const paper = papers[i % papers.length] ?? 'white';
      paint(c, paper, box(p.w, p.h, 5, i + 2));
      set(c, p.row, 0, p.base, p.size, { ink: clearest(paper, s.deep, 'night', 'white'), align: 'middle', loose: 0.03, cut: i * 3 });
    }));
    // The hand up there.
    paint(c, s.deep === line ? s.deep : s.hot, pts('262,-10 458,-10 446,52 274,56'));
    paint(c, cuff, pts('266,46 454,40 450,74 272,78'));
    const skin = distinct(s.main, 'tissue', 'marigold');
    paint(c, skin, pts('288,76 434,72 448,122 424,146 300,150 276,126'));
    tips.forEach(([x, y], i) => {
      const [fx, fy] = [lerp(292, 430, i / 4), 128];
      const a = Math.atan2(y - fy, x - fx);
      const l = Math.hypot(x - fx, y - fy) + 8;
      paint(c, skin, move(pts(`-10,-14 ${l - 8},-12 ${l},-4 ${l - 2},7 ${l - 10},12 -10,14`), fx, fy, 1, a));
    });
    dated(c, when, 30, 980, line);
  },
};

// ---------------------------------------------------------------- All of them but one

export const parade: Design = {
  inks: ['leaf', 'bottle', 'beetroot', 'aubergine'],
  tear: ['top left', 60, 110],
  draw: (c, { words, thing, seed, when }, s) => {
    const it = thing ?? GOOSE;
    const back = leftward(words);
    const many = length(words);
    const rows = many > 34 ? 3 : 4;
    const side = W / 4;
    const band = 1000 - rows * side;
    const over = rows === 4 ? 2 : 1;
    ground(c, s.main);
    const odd = (over + (seed % 2)) * 4 + 1 + (seed % 2);
    const { k, h } = fitted(it, side * 0.82, side * 0.8);
    for (let i = 0; i < rows * 4; i++) {
      const [column, row] = [i % 4, Math.floor(i / 4)];
      const [x, y] = [(column + 0.5) * side, row * side + (row >= over ? band : 0)];
      const alone = i === odd;
      const paper = alone ? s.hot : (column + row) % 2 ? s.cool : s.main;
      if (paper !== s.main) paint(c, paper, move(box(side + 2, side + 2, 1.5, i + 1), x, y + side / 2));
      if (alone) print(c, it, x, y + side / 2 - h / 2, k, { on: paper, turn: TAU / 2 + 0.12 });
      else print(c, it, x, y + side / 2 + h / 2, k, { on: paper, flip: back });
    }
    const strip: InkName = s.pale;
    paint(c, strip, move(box(W + 40, band - 4, 3, 7), 360, over * side + band / 2));
    const room = band - (when ? 86 : 60);
    const letters = clearest(strip, s.main, s.deep, 'night');
    const text = block(words, 660, room, { air: 0.05 }, [0.8, 2]);
    compose(c, text, back ? 690 : 30, over * side + 28 + (room - text.h) / 2, { ink: letters, loose: 0.02, align: back ? 'right' : 'left' });
    dated(c, when, back ? 690 : 30, over * side + band - 18, letters, back ? 'right' : 'left');
  },
};
