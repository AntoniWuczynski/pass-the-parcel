import type { Chapter } from '../../content.js';
import { along, cut, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { HEX, INK, type InkName } from '../../ink.js';
import { fitted, fromRight, metrics } from '../../lettering.js';
import { type Point, TAU, clamp, follow, hash, leave, mix3, settle, smooth, span, wobble } from '../../math.js';
import { fitted as sized, print } from '../../things/printed.js';
import type { Room, Turn } from '../../turning.js';
import type { Frame, Stage } from '../../types.js';
import { fillPoints } from '../../wrap.js';
import { SAND } from './beach.js';
import { WORTH } from '../../signs.js';
import { type Picture, SHEETS } from './picture.js';

type Postcard = Extract<Extract<Chapter, { readonly kind: 'places' }>['pages'][number], { readonly view: 'postcard' }>;
type Pen = CanvasRenderingContext2D;

/** Pixels of a side of the card as it is painted. */
interface Format {
  readonly w: number;
  readonly h: number;
}
const CARD: Format = { w: 1024, h: 696 };
/** For a room that is wide and low, so that what is written there gets larger. */
const WIDE: Format = { w: 1400, h: 696 };
/** For a page that has a lot to say and leaves next to no room. */
const LOW: Format = { w: 1400, h: 276 };
/** How much longer it is than the usual one. */
const longer = ({ w, h }: Format): number => (w * CARD.h) / (h * CARD.w);
const HAND = 'italic 500 100px Poltawski, "Iowan Old Style", "Noto Serif", serif';

/** The bank of sand for a card of the usual format, and where somebody who comes out of the water sets foot on it. */
const SAND_BANK = along('M -410 60 C -400 -120 -250 -230 -60 -250 C 140 -265 330 -200 400 -60 C 450 60 430 200 330 260 C 160 310 -180 320 -330 250 C -400 200 -415 140 -410 60 Z', 58, 5, 6);
const ASHORE: Point = [408, 104];

const shape = (c: Pen, ink: InkName, points: readonly (readonly [number, number])[]): void => {
  c.fillStyle = HEX[ink];
  fillPoints(c, points);
};

/** Sun, sea, and a palm. There is only the one picture on every postcard in the world. */
const view = (c: Pen, { w, h }: Format): void => {
  c.fillStyle = HEX.raspberry;
  c.fillRect(0, 0, w, h);
  c.fillStyle = HEX.petrol;
  c.fillRect(0, h * 0.64, w, h);
  const k = Math.min(w / 438, h / 298);
  c.translate((w - 438 * k) / 2, 0);
  c.scale(k, k);
  shape(c, 'straw', [[212, 60], [262, 48], [312, 66], [340, 108], [338, 160], [306, 200], [214, 200], [184, 160], [182, 106]]);
  shape(c, 'petrol', [[-9, 191], [0, 178], [90, 190], [210, 172], [330, 190], [438, 176], [447, 191], [447, 298], [-9, 298]]);
  for (const [x, y, w] of [[214, 204, 92], [228, 220, 66], [246, 236, 34]] as const) shape(c, 'straw', [[x, y], [x + w, y - 1], [x + w - 3, y + 5], [x + 4, y + 6]]);
  shape(c, 'night', [[0, 270], [70, 254], [150, 262], [230, 284], [250, 298], [0, 298]]);
  shape(c, 'night', [[62, 298], [84, 190], [76, 104], [90, 102], [100, 190], [92, 298]]);
  for (const turn of [-2.9, -2.3, -1.4, -0.6, 0.1, 0.6]) {
    c.save();
    c.translate(84, 106);
    c.rotate(turn);
    shape(c, 'night', [[0, -6], [44, -20], [92, 6], [50, 4], [0, 8]]);
    c.restore();
  }
};

const inHand = { lead: 1.24, worth: WORTH, measure: (line: string): number => metrics(line, HAND).width / 100 };

/** Lines of handwriting in a box, as large as they will go. */
const write = (c: Pen, text: string, x: number, y: number, w: number, h: number, most: number, foot = false): void => {
  const { lines, size, h: high } = fitted(text, w, h, most, inHand);
  // A line starts where its own script starts.
  const far = fromRight(text);
  c.font = HAND;
  c.direction = far ? 'rtl' : 'ltr';
  c.textAlign = 'start';
  lines.forEach((line, i) => {
    c.save();
    c.translate(far ? x + w : x, y + (foot ? h - high : 0) + (i + 0.86) * size * inHand.lead);
    c.scale(size / 100, size / 100);
    c.fillText(line, 0, 0);
    c.restore();
  });
};

const written = (c: Pen, { w, h }: Format, { text, to, when, stamp }: Postcard): void => {
  const low = w > h * 3;
  const edge = low ? 34 : 50;
  const split = w * (low ? 0.63 : 0.582);
  c.fillStyle = HEX.white;
  c.fillRect(0, 0, w, h);
  c.fillStyle = HEX.cornflower;
  c.fillRect(split, edge, 5, h - edge * 2);
  const date = when ? (low ? 44 : 82) : 0;
  const wide = split - edge * 1.7;
  if (when) write(c, when, edge, edge * 0.8, wide, date * 0.82, 54);
  write(c, text, edge, edge * 0.86 + date, wide, h - edge * 1.72 - date, 118);

  const left = split + edge;
  const room = low ? 250 : w - split - edge * 2;
  const [lines, apart] = low ? [2, 62] : [4, 74];
  const ruled = (i: number): number => h - edge * 1.55 - (lines - 1 - i) * apart;
  for (let i = 0; i < lines; i++) c.fillRect(left, ruled(i), room, 4);
  if (to) {
    const most = 60;
    const { lines: any, size: usual } = fitted(to, room, Infinity, most, { ...inHand, rows: lines });
    // An address breaks at its commas, unless that makes it much smaller.
    const parts = to.replace(/([,،、，]) */g, '$1\n').split('\n');
    const own = Math.min(most, ...parts.map((part) => room / inHand.measure(part)));
    const [rows, size] = parts.length <= lines && own > usual * 0.85 ? [parts, own] : [any, usual];
    rows.forEach((row, i) => write(c, row, left, ruled(i) - apart, room, apart + size * 0.12, size, true));
  }

  // The stamp, with teeth, and what the post office thinks of it.
  c.translate(w - (low ? 118 : 142), low ? h / 2 : 150);
  c.save();
  c.rotate(0.03);
  c.fillStyle = HEX.sky;
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 11; j++)
      if (i % 8 === 0 || j % 10 === 0) {
        c.beginPath();
        c.arc((i - 4) * 21, (j - 5) * 21, 9, 0, TAU);
        c.fill();
      }
  c.fillRect(-84, -105, 168, 210);
  c.fillStyle = HEX.leaf;
  c.fillRect(-72, -93, 144, 186);
  // Whatever is low stays clear of the postmark.
  if (stamp) print(c, stamp, 0, 74, sized(stamp, 120, 150).k, { edge: 'white' });
  else {
    c.scale(0.94, 0.94);
    shape(c, 'straw', [[-34, -52], [6, -64], [42, -40], [50, 4], [24, 40], [-20, 42], [-50, 10], [-52, -24]]);
    shape(c, 'raspberry', [[-76, 26], [-30, 38], [16, 24], [76, 36], [76, 98], [-76, 98]]);
  }
  c.restore();
  c.translate(low ? -116 : -140, low ? -58 : -22);
  c.rotate(-0.12);
  c.strokeStyle = c.fillStyle = HEX.night;
  c.lineWidth = 5;
  for (const r of [62, 46]) {
    c.beginPath();
    for (let i = 0; i <= 14; i++) c.lineTo(Math.cos((i / 14) * TAU) * r, Math.sin((i / 14) * TAU) * r);
    c.stroke();
  }
  for (const [y, long] of [[-14, 52], [0, 66], [14, 44]] as const) c.fillRect(-long / 2, y - 3, long, 6);
  for (const y of [-34, -12, 10, 32]) {
    c.beginPath();
    for (let i = 0; i <= 10; i++) c.lineTo(70 + i * 17, y + (i % 2 ? 5 : -5));
    c.stroke();
  }
};

export const postcard = (stage: Stage, env: Env, page: Postcard): Picture => {
  const { atlas, paper, still } = stage;
  const banks = new Map([CARD, WIDE].map((format) => [format, cut(atlas, SAND_BANK.map((outline) => outline.map(([x, y]): Point => [x * longer(format), y])), 420)]));
  const step = cut(atlas, [pts('0,12 -12,-10 -7,-8 -4,-14 0,-9 4,-14 7,-8 12,-10')], 40);
  const cards = new Map<Format, readonly [WebGLTexture, WebGLTexture]>();
  const printed = (format: Format): readonly [WebGLTexture, WebGLTexture] => {
    const card = cards.get(format) ?? [
      stage.picture(format.w, format.h, (c) => view(c, format)),
      stage.picture(format.w, format.h, (c) => written(c, format, page)),
    ];
    cards.set(format, card);
    return card;
  };
  printed(CARD);

  /** 0 shows the picture, 1 the writing, 2 the picture again. */
  let turned = still ? 1 : 0;
  let over = turned;
  let own = false;

  const plan = ({ art, safe }: Room) => {
    const { tall } = stage;
    if (safe.h < 330) {
      // Not enough room for a beach. The card is at sea, and so is she.
      const w = Math.min(art.w, ((safe.h - 6) * LOW.w) / LOW.h);
      const h = (w * LOW.h) / LOW.w;
      const y = safe.y + safe.h - h / 2;
      return { format: LOW, x: art.x + art.w / 2, y, w, h, u: 0.62, s: 0, far: safe.y - 60, goose: [art.x + art.w * 0.95, y + h / 2 + 12] };
    }
    const across = art.w * (tall ? 1.02 : 0.76);
    const high = Math.min(tall ? art.y + art.h - safe.y : safe.h, 720) * 0.66;
    const format = across > (high * WIDE.w) / WIDE.h ? WIDE : CARD;
    const w = Math.min(across, (high * format.w) / format.h);
    const h = (w * format.h) / format.w;
    const u = h / 421;
    const x = art.x + art.w * (tall ? 0.5 : 0.52);
    const y = tall ? art.y + art.h - h * 0.5 - 112 * u : safe.y + safe.h - h * 0.5 - 62;
    // On a wide page the words have to stay on the sea.
    const s = tall ? h / 384 : Math.min(h / 359, (x - art.x + 12) / (415 * longer(format)));
    return { format, x, y, w, h, u, s, far: y - h * 0.5 - (tall ? 150 : 190) * u, goose: tall ? [x + w * 0.5 - 62 * u, y + h * 0.5 + 78 * u] : [x + w * 0.5 + 20 * u, y + h * 0.5 + 30 * u] };
  };

  const scene = (f: Frame, { room, here, gone, up }: Turn): void => {
    const e = settle(span(here, 0.1, 1)) * (1 - leave(span(gone, 0, 0.55)));
    if (e <= 0) return;
    const p = plan(room);
    const down = (1 - e) * 900;
    const { u, format } = p;
    const bank = banks.get(format);
    const [sx, sy] = [p.x, p.y + 6 * u + down];
    if (bank) paper.put(bank, sx, sy, { c: SAND, z: 10, s: p.s });

    if (up && !own && !still && f.beat >= 0 && f.bt > 2.1) {
      own = true;
      turned = 1;
      stage.sound.hit('flutter');
    }
    over = still ? turned : follow(over, turned, 6, f.dt);
    if (Math.abs(over - turned) < 0.004) over = turned;
    const side = Math.round(over) % 2;
    const ry = (over - Math.round(over)) * Math.PI;
    const lift = Math.abs(Math.sin(over * Math.PI));

    // She came out of the water, walked up to it, and went no further.
    const [gx = 0, gy = 0] = [p.goose[0], (p.goose[1] ?? 0) + down];
    const inside = Math.round(over) >= 2 && side === 0;
    const [dx, dy] = [sx + ASHORE[0] * longer(format) * p.s - gx, sy + ASHORE[1] * p.s - gy];
    const far = Math.hypot(dx, dy);
    for (let at = 26 * u, i = 0; bank && at < far; at += 27 * u, i++) {
      const aside = (i % 2 ? 8 : -8) * u;
      paper.put(step, gx + (dx * at - dy * aside) / far, gy + (dy * at + dx * aside) / far, { c: mix3(SAND, INK.beetroot, 0.3), z: 10.4, on: 10, shade: 0.3, s: u * 0.9, r: Math.atan2(-dx, dy) + (hash(i, 3) - 0.5) * 0.3 });
    }

    const hot = up && stage.spot('postcard', env.say.placesTurn, p.x, p.y + down, p.w, p.h, () => {
      own = true;
      turned++;
      if (turned > 2) {
        turned = 1;
        over = 0;
      }
      stage.sound.hit('flutter');
    });
    const z = 22 + lift * 110 + (hot ? 10 : 0);
    paper.push(p.x, p.y + down, bank ? -0.045 + smooth(over, 0, 1) * 0.02 : -0.012);
    paper.rect(0, 0, p.w, p.h, { c: INK.white, ry, z, on: 10, off: 3 });
    const [front, back] = printed(format);
    const margin = (side ? 8 : 34) * u;
    if (Math.abs(ry) < 1.35) paper.print(side ? back : front, 0, 0, p.w - margin, p.h - margin, { ry, z: z + 1, on: z, c: INK.white });
    if (up && inside) stage.goose(p.w * 0.1, p.h * 0.36, p.h * 0.52, { z: z + 3, on: z + 1, a: 1 - smooth(Math.abs(ry), 0.05, 0.5) });
    paper.pop();
    if (up && !inside) stage.goose(gx, gy, 124 * u, { z: 18, on: 10 });
  };

  return {
    sea: (i, room) => {
      const { far, u } = plan(room);
      const y = far + i * 66 * u;
      return i === SHEETS - 1 ? Math.max(y, stage.hh - 660) : y;
    },
    draw: (after, f, turn) => {
      if (after === SHEETS - 1) scene(f, turn);
    },
    plane: (f, { room }) => {
      const { x, w, h, far, format } = plan(room);
      const sway = still ? 0 : wobble(f.t * 0.6, 6);
      return { x: format === LOW ? -stage.hw - 200 : x - w * 0.24 + sway * 8, y: Math.max(far - 40, room.safe.y + 40) + sway * 5, r: -0.12 + sway * 0.03, face: 1, size: clamp(h * 0.353, 90, 150) };
    },
    left: () => {
      turned = Math.min(turned, 1);
    },
  };
};
