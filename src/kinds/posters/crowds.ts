import { clearest, dark, distinct, legible } from '../../contrast.js';
import { box, disc, move, pts } from '../../cut.js';
import type { InkName } from '../../ink.js';
import { TAU, clamp, hash, lerp, rng } from '../../math.js';
import { fitted, print } from '../../things/printed.js';
import type { Design } from './designs.js';
import { type Pen, type Row, type Word, block, broken, compose, even, leftward, length, parted, rowOf, set } from './letters.js';
import { H, W, curve, dated, ground, paint, placed } from './press.js';

/** Posters full of people, or of the parts of people that look. */

// ---------------------------------------------------------------- A crowd of eyes

const eye = (c: Pen, x: number, y: number, r: number, turn: number, seed: number, look: readonly [number, number], lid: InkName, iris: InkName, pupil: InkName): void => {
  const open = 0.42 + hash(seed, 2) * 0.26;
  placed(c, x, y, turn, r, () => paint(c, lid, pts(`-1,0 -.52,${-open} .1,${-open * 1.16} .6,${-open * 0.72} 1,0 .5,${open * 0.8} -.1,${open} -.62,${open * 0.66}`)));
  const [px, py] = [x + look[0] * r * 0.3, y + look[1] * r * 0.22];
  paint(c, hash(seed, 6) > 0.78 && r > 16 ? iris : pupil, move(disc(r * 0.4, 8, 0.06, seed), px, py));
  if (r > 15) paint(c, lid === 'white' ? 'white' : pupil, move(disc(r * 0.13, 5, 0.1, seed), px + look[0] * r * 0.12, py + look[1] * r * 0.12));
};

export const eyes: Design = {
  inks: ['straw', 'sky', 'pink', 'mint'],
  tear: ['bottom right', 150, 46],
  draw: (c, { words, thing, seed, when }, s) => {
    const [sky, field] = dark(s.main) ? [s.cool, s.main] : [s.main, s.deep];
    const pupil = field === 'night' || field === 'aubergine' ? field : 'night';
    const loud = legible(s.hot, field) > 0.27 ? s.hot : sky;
    const back = leftward(words);
    const [lead, end] = parted(words);
    const letters = clearest(sky, s.deep, 'night', 'white');
    const text = even(lead, 644, 262, { most: 150, air: 0.03 });
    // What everybody is staring at stands on the horizon, beside the last rows if they are short.
    const size = thing ? fitted(thing, lead.length ? 250 : 470, lead.length ? 200 : 330) : { k: 1, w: 300, h: 170 };
    const low = text.rows.filter(({ row, size: em }) => (row.wide * em) / 1000 > 594 - size.w).at(-1);
    const top = 44;
    const horizon = Math.max(330, top + text.h + 34, top + (low ? low.y + (low.row.down / 1000) * low.size : 0) + size.h + 30);
    const mx = back ? 60 + size.w / 2 : 666 - size.w / 2;
    const gaze = [mx, horizon - size.h * 0.4] as const;
    const high = clamp((940 - horizon) * 0.52, 150, 330);
    const shout = block(end, 668, high, { narrow: false, air: 0.03 }, [1, 2.3]);
    const foot = 940 - shout.h;
    const lettering = (on: Pen): void => compose(on, shout, back ? 694 : 26, foot, { ink: loud, loose: 0.06, align: back ? 'right' : 'left', envelope: (u) => 0.9 + Math.abs(u - 0.5) * 0.3 });

    // The crowd keeps out of the lettering, so the lettering goes down first somewhere nobody looks.
    const test = document.createElement('canvas');
    [test.width, test.height] = [W / 2, H / 2];
    const probe = test.getContext('2d', { willReadFrequently: true });
    if (!probe) return;
    probe.scale(0.5, 0.5);
    lettering(probe);
    dated(probe, when, back ? 690 : 30, 979, 'night', back ? 'right' : 'left', 'night');
    const taken = probe.getImageData(0, 0, W / 2, H / 2).data;
    const free = (x: number, y: number, r: number): boolean =>
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * TAU;
        return [x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r * 0.6 + 5)] as const;
      }).every(([px, py]) => px < 0 || px >= W || py >= H || taken[((Math.round(py) >> 1) * (W / 2) + (Math.round(px) >> 1)) * 4 + 3] === 0);

    ground(c, sky);
    paint(c, field, pts(`-10,${horizon + 3} 300,${horizon - 2} 730,${horizon + 4} 730,1010 -10,1010`));
    const random = rng(12 + seed);
    const us: readonly [number, number, number] = [back ? 596 : 124, lerp(horizon, foot, 0.62), 50];
    const crowd: (readonly [number, number, number])[] = free(...us) ? [us] : [];
    for (let i = 0; i < 9000 && crowd.length < 480; i++) {
      const y = horizon + 16 + random() ** 1.35 * (W * 0.95);
      const x = -20 + random() * 760;
      const r = lerp(5, 50, clamp((y - horizon) / 640) ** 1.25) * lerp(i > 4500 ? 0.28 : 0.55, 1.05, random());
      if (y - r * 0.6 < horizon + 5 || !free(x, y, r)) continue;
      if (crowd.every(([ox, oy, or]) => Math.hypot(ox - x, (oy - y) * 1.45) > (or + r) * 1.02)) crowd.push([x, y, r]);
    }
    crowd.slice(1).forEach(([x, y, r], i) => {
      const d = Math.hypot(gaze[0] - x, gaze[1] - y);
      const look = [(gaze[0] - x) / d, (gaze[1] - y) / d] as const;
      if (hash(i, 9) > 0.8) paint(c, s.hot, move(pts('1.5,0 -.7,-.34 -.45,0 -.8,.3', 0.03, i), x, y, r * 0.95, Math.atan2(look[1], look[0])));
      else eye(c, x, y, r, (hash(i, 4) - 0.5) * 0.9, i, look, hash(i, 7) > 0.3 ? 'white' : sky === 'white' || sky === 'snow' ? s.cool : sky, s.hot, pupil);
    });
    // One of them is looking at you.
    if (crowd[0] === us) eye(c, us[0], us[1], 46, 0.1, 40, [0, 0.1], sky, s.hot, pupil);

    if (thing) print(c, thing, mx, horizon + 1, size.k, { on: sky, flip: back });
    else sunrise(c, mx, horizon + 1, s.hot, letters);
    lettering(c);
    compose(c, text, back ? 682 : 38, top, { ink: letters, loose: 0.03, align: back ? 'right' : 'left' });
    dated(c, when, back ? 690 : 30, 979, clearest(field, sky, 'white'), back ? 'right' : 'left', field);
  },
};

/** If there is nothing to look at, the sun that comes up is looking as well. */
const sunrise = (c: Pen, x: number, y: number, ray: InkName, line: InkName): void => {
  c.save();
  c.beginPath();
  c.rect(0, 0, W, y);
  c.clip();
  placed(c, x, y + 4, 0, 1, () => {
    for (let i = 0; i < 11; i++) paint(c, ray, move(pts('128,-13 176,-3 177,4 128,12', 2, i), 0, 0, 1, -0.14 - (i / 10) * (TAU / 2 - 0.28)));
    paint(c, line, disc(118, 20, 0.02, 3));
    paint(c, 'white', disc(103, 18, 0.02, 4));
    paint(c, ray, move(disc(58, 13, 0.03, 5), 0, -34));
    paint(c, line, move(disc(30, 10, 0.04, 6), 0, -36));
    paint(c, 'white', move(disc(9, 6, 0.08, 7), 12, -50));
  });
  c.restore();
};

// ---------------------------------------------------------------- Held up for you

const SHOULDERS = 'M -70 -6 C -78 -44 -58 -76 -22 -78 L 22 -78 C 58 -76 78 -44 70 -6 L 48 -6 L 40 -30 L -40 -30 L -48 -6 Z';
const HANDS: readonly InkName[] = ['tissue', 'straw', 'tissue', 'marigold'];

/** Somebody seen from above, holding up a card. One of them is looking at you. */
const clerk = (c: Pen, x: number, y: number, k: number, card: Row | null, most: number, seed: number, [coat, paper]: readonly [InkName, InkName], looks: boolean): void =>
  placed(c, x, y, 0, k, () => {
    const skin = HANDS[seed % HANDS.length] ?? 'tissue';
    curve(c, coat, SHOULDERS, 13, seed);
    if (looks) {
      paint(c, 'night', move(disc(31, 10, 0.05, seed), 0, -62));
      paint(c, skin, move(disc(26, 10, 0.04, seed + 2, 1.06), 0, -54));
      for (const side of [-1, 1]) paint(c, 'night', move(disc(3.6, 6, 0.08, side + 4), side * 9, -58));
      paint(c, 'poppy', move(pts('-8,-3 8,-2 4,4 -5,4'), 0, -42));
    } else paint(c, 'night', move(disc(27, 9, 0.05, seed, 1.08), 0, -58));
    if (!card) {
      // Nothing to hold, and the hands are out all the same.
      for (const side of [-1, 1]) {
        paint(c, coat, move(pts('-13,-34 12,-34 9,18 -10,18'), side * 57, 0));
        paint(c, skin, move(disc(13, 6, 0.08, seed + side), side * 57, 26));
      }
      return;
    }
    paint(c, paper, move(box(194, 84, 2, seed + 1), 0, 32));
    paint(c, skin, move(disc(13, 6, 0.08, seed), -57, -8), move(disc(13, 6, 0.08, seed + 1), 57, -8));
    const size = Math.min(most, 178_000 / card.wide, 78_000 / (card.up + card.down));
    const base = 33 + ((Math.max(card.up, 520) - card.down * 0.75) / 2000) * size;
    set(c, card, 0, base, size, { ink: 'night', align: 'middle', loose: 0.03, cut: seed });
  });

/** Room for the rows of people, and the least that is kept free for the thing in the middle of them. */
const [ROOM, MIDDLE, DEEP] = [936, 270, 168] as const;

/** Which words go on which card, row by row: a letter to a card if there are few of them, and otherwise as large as they can be. */
const dealt = (words: readonly Word[], thing: boolean): readonly (readonly Row[])[] => {
  const spelled = words.map((w) => (leftward(words) ? [w.text] : rowOf(w.text, false).pieces.map((p) => p.text)));
  const longest = Math.max(...spelled.map((w) => w.length));
  if (longest > 1 && longest <= 6 && words.length <= 3 && length(words) <= 14) return spelled.map((w) => w.map((letter) => rowOf(letter, false)));
  const plans = Array.from({ length: Math.min(12, words.length) }, (_, i) => i + 1).flatMap((many) =>
    [1, 2, 3].filter((across) => many >= across && many / across <= 4).map((across) => {
      const cards = broken(words, many, true);
      const k = Math.min(1.9, W / across / 236);
      const fits = Math.min(1, (ROOM - (thing ? MIDDLE : 0)) / (Math.ceil(many / across) * DEEP * k));
      // A row with a gap in it is not as good as a full one, people standing far apart are not either, and a lonely column is worse.
      return { cards, across, size: Math.min(78, ...cards.map((r) => 178_000 / r.wide)) * k * fits * lerp(0.75, 1, fits) * (many % across ? 0.8 : 1) * (across === 1 && thing ? 0.5 : 1) };
    }));
  const { cards, across } = plans.reduce((a, b) => (b.size > a.size * 1.03 ? b : a));
  return Array.from({ length: Math.ceil(cards.length / across) }, (_, i) => cards.slice(i * across, (i + 1) * across));
};

export const clerks: Design = {
  inks: ['cornflower', 'leaf', 'poppy', 'petrol'],
  tear: ['bottom right', 40, 40],
  draw: (c, { words, thing, when }, s) => {
    ground(c, s.main);
    const coat: InkName = s.main === 'sky' ? 'cornflower' : clearest(s.main, 'sky', 'cornflower');
    const card = distinct(s.main, 'white', 'straw');
    const lines = dealt(words, thing !== undefined);
    const back = leftward(words);
    const across = Math.max(...lines.map((l) => l.length));
    const k = Math.min(W / across / 236, 1.9);
    const size = Math.min(k, (ROOM - (thing ? MIDDLE : 0)) / lines.length / DEEP);
    const deep = DEEP * size;
    const band = thing ? ROOM - lines.length * deep : 0;
    const pitch = thing ? deep : ROOM / lines.length;
    // More of them above the thing than below it, and if there is only one row it goes below.
    const above = thing ? Math.floor(lines.length * 0.62) : lines.length;
    const letters = lines.flat();
    const most = Math.min(letters.every((r) => r.text.length === 1) ? 112 : 78, ...letters.map((r) => (178_000 / r.wide) * 1.25));
    let n = 0;
    lines.forEach((cards, row) => {
      const y = 104 * size + 6 + row * pitch + (row >= above ? band : 0) + (thing ? 0 : (pitch - deep) / 2);
      // Whoever is left without a card stands at the end of the row, except that one card alone goes in the middle.
      const first = cards.length === 1 && across === 3 ? 1 : 0;
      for (let i = 0; i < across; i++, n++) {
        const word = cards[i - first] ?? null;
        const looks = cards.length < across ? word === null : row === lines.length - 1 && i === (across > 1 ? 1 : 0);
        // A single file goes across the sheet, or half of it would stay empty.
        const x = across === 1 && !thing ? 360 + (row - (lines.length - 1) / 2) * (320 / lines.length) : (W / across) * ((back ? across - 1 - i : i) + 0.5);
        clerk(c, x, y, size, word, most, n, [coat, card], looks);
      }
    });
    dated(c, when, back ? 688 : 32, 984, clearest(s.main, s.pale, s.deep), back ? 'right' : 'left');
    if (!thing) return;
    const { k: scale, h } = fitted(thing, 500, band - 64);
    const y = 6 + above * pitch + band / 2 + h / 2 - 4;
    placed(c, 360, y, 0, [280, 280], () => paint(c, s.deep, disc(1, 24, 0.02, 4, 0.1)));
    print(c, thing, 360, y, scale, { on: s.main, turn: -0.05 });
  },
};
