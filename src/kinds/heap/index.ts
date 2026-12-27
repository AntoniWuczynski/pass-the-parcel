import type { Chapter } from '../../content.js';
import { light } from '../../contrast.js';
import { toPath } from '../../cut.js';
import type { Env } from '../../env.js';
import { HEX, INK, type InkName } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { DROP, fitted, set, wide } from '../../lettering.js';
import { type RGB, TAU, clamp, follow, hash, lerp, mix3, rng, smooth } from '../../math.js';
import type { RectLook } from '../../paper.js';
import { fill } from '../../say.js';
import { type Thing, Things } from '../../things/things.js';
import type { Layer, Stage } from '../../types.js';
import { fillPoints, tiled } from '../../wrap.js';

type Heap = Extract<Chapter, { readonly kind: 'heap' }>;

/** More scraps than this and one scrap has to stand for several. */
const MOST = 4000;
/** Without any numbers, a heap is just a heap. */
const UNCOUNTED = 420;
/** The heap was drawn for this many scraps. Fewer are cut larger. */
const USUAL = 2900;

const INKS: readonly InkName[] = ['raspberry', 'marigold', 'cornflower', 'bottle', 'aubergine', 'leaf', 'sky', 'lilac', 'poppy'];

/** Someone in profile, thinking. */
const HEAD: Thing = {
  parts: [
    { ink: 'white', d: 'M-36 -2 C-32 -22 -34 -40 -46 -58 C-70 -90 -66 -150 -10 -170 C34 -180 62 -162 64 -136 C62 -124 64 -118 70 -112 C82 -104 98 -98 98 -90 C98 -80 84 -82 74 -78 C82 -73 83 -66 73 -62 C82 -58 80 -50 71 -48 C78 -36 68 -24 50 -26 C38 -29 28 -30 24 -24 C20 -16 24 -8 28 -2 Z' },
    { ink: 'leaf', d: 'M72 -146 C68 -186 30 -200 -6 -198 C-56 -196 -92 -160 -92 -116 C-92 -84 -78 -62 -54 -42 L-32 -52 C-22 -68 -20 -82 -10 -94 C0 -104 6 -112 2 -128 C26 -124 50 -132 72 -146 Z' },
    { ink: 'aubergine', d: 'M34 -114 L56 -117 L59 -100 L37 -97 Z' },
  ],
};

interface Arrangement {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly r: Float32Array;
  /** 0 is the scrap's own size, 1 is a uniform tile. */
  readonly tile: number;
  readonly tw: number;
  readonly th: number;
  /** Which scraps matter here. The others step back. */
  readonly matters: (i: number) => boolean;
  /** Their colour here, if it is not their own. */
  readonly tint?: (i: number) => RGB;
  /** Writes what belongs to them. `a` goes from 0 to 1. */
  readonly says?: (a: number) => void;
}

interface Group {
  readonly name: string;
  readonly ink: InkName;
  readonly n: number;
  /** One number for each month, if anybody counted. */
  readonly months: readonly number[];
}

const sum = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0);

/** The largest scraps that make a stack of `n` in a space of that size, `per` of them side by side. They are no wider than `most`, no steeper than `steep`, and not much too flat. */
const stacked = (n: number, w: number, h: number, most: number, steep: number): { readonly per: number; readonly tw: number; readonly th: number } =>
  Array.from({ length: 40 }, (_, i) => {
    const per = i + 1;
    const high = h / Math.ceil(n / per);
    const tw = Math.min(w / per, most, high * 3.4);
    return { per, tw, th: Math.min(high, tw * steep) };
  }).reduce((a, b) => (b.tw * b.th > a.tw * a.th ? b : a));

/** The names of the colours in as few rows as their letters allow, and where each column of them begins. */
const keyed = (names: readonly string[], w: number, most: number, least: number, rows = 1): { readonly size: number; readonly rows: number; readonly xs: readonly number[] } => {
  const across = Math.ceil(names.length / rows);
  // As wide as the longest name in it and the scrap in front of that.
  const columns = Array.from({ length: across }, (_, c) => 1.4 + Math.max(...names.map((name, i) => (i % across === c ? wide(name) : 0))));
  const size = Math.min(most, w / (sum(columns) + 0.7 * (across - 1)));
  if (size < least && across > 2) return keyed(names, w, most, least, rows + 1);
  const gap = clamp((w / size - sum(columns)) / Math.max(1, across - 1), 0.7, 2.6);
  return { size, rows, xs: columns.map((_, c) => (sum(columns.slice(0, c)) + gap * c) * size) };
};

/** A place for a scrap, the piece of the thing that it lies on, and which of its outlines that is, since two wheels can be one piece. */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly on: number;
  readonly outline: number;
}

/** How the scraps in one outline lie: along it if it is long, or else round its middle. */
const grain = (all: readonly Spot[]) => {
  const n = all.length;
  const mean = (of: (s: Spot) => number): number => sum(all.map(of)) / Math.max(1, n);
  const [x, y] = [mean((s) => s.x), mean((s) => s.y)];
  const [xx, yy, xy] = [mean((s) => (s.x - x) ** 2), mean((s) => (s.y - y) ** 2), mean((s) => (s.x - x) * (s.y - y))];
  return { x, y, long: Math.hypot(xx - yy, 2 * xy) > 0.6 * (xx + yy), along: Math.atan2(2 * xy, xx - yy) / 2 };
};

/** The groups with their numbers, wherever those came from. */
const sorted = (data: Heap, env: Env): readonly Group[] => {
  const topics = Object.entries(env.counts?.topics ?? {}).slice(0, INKS.length);
  const told = data.groups ?? [];
  const inkOf = (name: string, i: number): InkName => told.find((g) => g.name === name)?.ink ?? INKS[i] ?? 'raspberry';
  // Numbers that were counted beat numbers that were typed in.
  if (topics.length > 1) return topics.map(([name, months], i) => ({ name, ink: inkOf(name, i), n: sum(months), months }));
  // A heap of everything has no names, but it has colours.
  if (!told.length) return INKS.slice(0, 5).map((ink) => ({ name: '', ink, n: 0, months: [] }));
  return told.map(({ name, n = 0 }, i) => ({ name, ink: inkOf(name, i), n, months: [] }));
};

const always = (): boolean => true;

const open = (data: Heap, env: Env, groups: readonly Group[]) => (stage: Stage): ReturnType<Layer['open']> => {
  const { page, now, begun, shown } = views(data.pages);
  const notes = data.notes ?? [];
  const total = sum(groups.map((g) => g.n));
  const worth = Math.max(1, Math.ceil(total / MOST));
  const COUNT = Math.max(total ? Math.round(total / worth) : UNCOUNTED, notes.length);
  const big = clamp(Math.sqrt(USUAL / COUNT), 0.9, 3.4);

  // Dealt out so that every month and every group gets its share.
  const deal = groups.flatMap((g, k) => (g.months.length ? g.months.map((n, m) => ({ k, m, n })) : [{ k, m: -1, n: total ? g.n : 1 }]));
  const whole = sum(deal.map((d) => d.n)) || 1;
  const group = new Uint8Array(COUNT);
  const month = new Int8Array(COUNT);
  let share = 0;
  let given = 0;
  for (const { k, m, n } of deal) {
    share += n;
    for (const until = Math.round((share / whole) * COUNT); given < until; given++) [group[given], month[given]] = [k, m];
  }
  /** Scraps that can be read lie all through the heap. */
  const readable = new Map<number, string>(notes.map((text, i) => [Math.floor(((i + 0.5) / notes.length) * COUNT), text]));

  const px = new Float32Array(COUNT);
  const py = new Float32Array(COUNT);
  const pr = new Float32Array(COUNT);
  const dim = new Float32Array(COUNT);
  const pushX = new Float32Array(COUNT);
  const pushY = new Float32Array(COUNT);
  // How far to the left and how far down a scrap of the pile may lie.
  const leftmost = new Float32Array(COUNT);
  const lowest = new Float32Array(COUNT);
  // Mostly short, now and then a long one.
  const w = Float32Array.from({ length: COUNT }, (_, i) => (readable.has(i) ? 58 : 11 + hash(i, 41) ** 2.2 * 62) * big);
  const h = Float32Array.from({ length: COUNT }, (_, i) => (readable.has(i) ? 15 : 12 + hash(i, 42) ** 4 * 16) * lerp(1, big, 0.75));
  const dyed = (i: number): RGB => INK[groups[group[i] ?? 0]?.ink ?? 'raspberry'];
  const own = (i: number): RGB => (readable.has(i) ? INK.white : dyed(i));
  const colours: RGB[] = Array.from({ length: COUNT }, (_, i) => own(i));
  const order = Array.from({ length: COUNT }, (_, i) => i).sort((a, b) => (readable.has(a) ? 1 : 0) - (readable.has(b) ? 1 : 0) || hash(a) - hash(b));
  const readables = [...readable.keys()];
  /** The goose looks out from under this one, so it is large enough for that and lies on top of all the others. */
  const hers = order.shift() ?? 0;
  order.push(hers);
  [w[hers], h[hers]] = [70 + 32 * big, 28 + 8 * big];

  const form = page('shape')?.thing ?? HEAD;
  const named = groups.flatMap((g, k) => (page('shape')?.only?.includes(g.name) ? [k] : []));
  const chosen = new Set(named.length ? named : groups.keys());
  const inShape = (i: number): boolean => chosen.has(group[i] ?? 0);
  const sides = page('versus')?.sides ?? [];
  const [left = 0, right = 0] = sides.map((side) => side.n);
  /** How many of them one tile stands for, so that both sides fit. */
  const each = Math.max(1, Math.ceil(Math.max(left, right) / 600), Math.ceil((left + right) / COUNT));
  const tiles = [Math.ceil(left / each), Math.ceil(right / each)] as const;
  const inVersus = (i: number): boolean => i < tiles[0] + tiles[1];

  const first = Math.max(0, months().findIndex((n) => n > 0));
  const last = Math.max(first, months().findLastIndex((n) => n > 0));
  /** Scraps in each month. */
  function months(): readonly number[] {
    const all = new Array<number>(12).fill(0);
    for (const m of month) if (m >= 0) all[m] = (all[m] ?? 0) + 1;
    return all;
  }
  const monthly = months();
  /** What stands above each column and what may stand below it. */
  const totals = monthly.map((_, m) => env.number(sum(groups.map((g) => g.months[m] ?? 0)))).slice(first, last + 1);
  const [names = [], initials = []] = (['short', 'narrow'] as const).map((form) => totals.map((_, i) => env.when(`2026-${String(first + i + 1).padStart(2, '0')}-01`, { month: form })));
  const scrap = worth > 1 ? fill(env.say.heapScrap, { n: env.number(worth) }) : '';
  const nth = new Uint16Array(COUNT);
  const seen = new Array<number>(12).fill(0);
  for (let i = 0; i < COUNT; i++) {
    const m = month[i] ?? 0;
    nth[i] = seen[m] ?? 0;
    seen[m] = (seen[m] ?? 0) + 1;
  }

  type View = Heap['pages'][number]['view'];
  let sets: Partial<Record<View, Arrangement>> = {};
  let made = '';
  let backing = { x: 0, y: 0, size: 1 };
  const tinted: RGB[] = [];

  const arrange = (tile: number, tw: number, th: number, matters: Arrangement['matters'], place: (i: number) => readonly [number, number, number], tint: (i: number) => RGB = own, says?: (a: number) => void): Arrangement => {
    const [x, y, r] = [new Float32Array(COUNT), new Float32Array(COUNT), new Float32Array(COUNT)];
    for (let i = 0; i < COUNT; i++) [x[i] = 0, y[i] = 0, r[i] = 0] = place(i);
    return { x, y, r, tile, tw, th, matters, tint, says };
  };

  const build = (): void => {
    const { hw, hh, art, safe } = stage;
    const cx = art.x + art.w / 2;
    const cy = art.y + art.h / 2;
    const pixel = 1 / stage.view.k;

    // Swept to the rim of the table, out of the way of the words.
    const rim = (i: number): readonly [number, number, number] => {
      const a = hash(i, 21);
      const deep = hash(i, 22) ** 2;
      return [lerp(-hw, hw, a), hh + 26 * big - deep * 74 * (0.5 + 0.5 * Math.sin(a * 9 + 1) ** 2), hash(i, 23) * TAU];
    };

    // The words are right below or on the left, and nothing may hang into them.
    const [floor, wall] = stage.tall ? [art.y + art.h, -Infinity] : [Infinity, art.x - 12];
    const [nx, ny] = [art.x + art.w * 0.74, art.y + art.h * 0.63];
    const pile = arrange(0, 1, 1, always, (i) => {
      const a = hash(i, 1) * TAU;
      const far = hash(i, 2) ** 0.62;
      const lump = 1 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5);
      const [x, y, r] = i === hers ? [nx, ny, -0.12] : [cx + Math.cos(a) * far * art.w * 0.5 * lump, cy + Math.sin(a) * far * art.h * 0.5 * lump, hash(i, 3) * TAU];
      const [sin, cos, long, short] = [Math.abs(Math.sin(r)) / 2, Math.abs(Math.cos(r)) / 2, w[i] ?? 0, h[i] ?? 0];
      const [lx, ly] = [wall + cos * long + sin * short, floor - sin * long - cos * short];
      [leftmost[i], lowest[i]] = [lx, ly];
      // A white goose would not show on white paper.
      const off = readable.has(i) ? Math.max(1, 130 / Math.hypot(x - nx, y - ny + 50)) : 1;
      return [Math.max(lx, nx + (x - nx) * off), Math.min(ly, ny + (y - ny) * off), r];
    });

    // The key, the numbers, the columns and the months are one below the other. Whatever room is left over is above and below them all.
    const cw = safe.w / totals.length;
    const middle = (column: number): number => safe.x + (column + 0.5) * cw;
    /** Letters with which these fit side by side. */
    const abreast = (texts: readonly string[]): number => Math.min(Math.max(25, 12 * pixel), (cw - 5) / Math.max(...texts.map((text) => wide(text))));
    const under = abreast(names) < 11 * pixel ? initials : names;
    const [below, above] = [abreast(under), abreast(totals)];
    const key = keyed(groups.map((g) => g.name), safe.w, Math.max(24, 12 * pixel), Math.max(20, 11 * pixel));
    const lead = key.size * 1.25;
    const head = (key.rows + (scrap ? 1 : 0)) * lead;
    const highest = Math.max(1, ...monthly);
    const room = safe.h - head - above * 0.72 - 23 - below * 0.95 - 12;
    const { per, tw, th } = stacked(highest, cw * 0.86, room, 46, 1);
    const spare = (room - Math.ceil(highest / per) * th) / 2;
    const base = safe.y + safe.h - below * 0.95 - 12 - spare;
    const columns = arrange(1, tw * 0.95, th * 0.88, always, (i) => {
      const [m, n] = [month[i] ?? 0, nth[i] ?? 0];
      return [middle(m - first) + ((n % per) - (per - 1) / 2) * tw, base - (Math.floor(n / per) + 0.5) * th, 0];
    }, dyed, (a) => {
      const letters = { c: INK.beetroot, a, z: 0.6 };
      /** The middle of a row of the key. */
      const row = (n: number): number => safe.y + spare + (n + 0.5) * lead;
      groups.forEach(({ name, ink }, i) => {
        const x = safe.x + (key.xs[i % key.xs.length] ?? 0);
        const y = row(Math.floor(i / key.xs.length));
        stage.paper.rect(x + key.size / 2, y, key.size, key.size * 0.62, { c: INK[ink], a, off: 1.5, seed: i });
        stage.write(name, x + key.size * 1.4, y + key.size * DROP, key.size, letters, { narrow: true });
      });
      if (scrap) {
        const size = Math.min(key.size, safe.w / wide(scrap));
        stage.write(scrap, safe.x, row(key.rows) + size * DROP, size, letters, { narrow: true });
      }
      totals.forEach((n, i) => {
        stage.write(n, middle(i), base - Math.ceil((monthly[first + i] ?? 0) / per) * th - 9, above, letters, { align: 'middle', narrow: true });
        stage.write(under[i] ?? '', middle(i), base + below * 0.72 + 12, below, letters, { align: 'middle', narrow: true });
      });
    });

    const { x: bx, y: by, w: bw, h: bh } = Things.box(form);
    // Down to the buttons and no further, or they would stand on its foot.
    const upright = safe.y + safe.h - art.y;
    const scale = Math.min((art.w * 0.94) / bw, (upright * 0.94) / bh);
    backing = { x: cx - (bx + bw / 2) * scale, y: art.y + upright / 2 - (by + bh / 2) * scale, size: scale * 200 };
    const pieces = Things.outlines(form);
    const paths = pieces.map(toPath);
    const outlines = pieces.map((all) => all.map((outline) => toPath([outline])));
    const c = document.createElement('canvas').getContext('2d');
    const random = rng(9);
    const members = order.filter(inShape);
    /** The number of the piece on top, or -1 where there is nothing. */
    const piece = (x: number, y: number): number => (c ? paths.findLastIndex((p) => c.isPointInPath(p, x, y, 'evenodd')) : 0);
    // How much of its box the shape fills, so that the scraps can be spread evenly over it on a loose grid.
    const full = Array.from({ length: 900 }, (_, i) => (piece(bx + (((i % 30) + 0.5) / 30) * bw, by + ((Math.floor(i / 30) + 0.5) / 30) * bh) < 0 ? 0 : 1)).reduce<number>((a, b) => a + b, 0) / 900;
    const cell = Math.sqrt((bw * bh * full) / Math.max(1, members.length));
    const inside: Spot[] = [];
    const add = (x: number, y: number): void => {
      const on = piece(x, y);
      if (on >= 0) inside.push({ x, y, on, outline: outlines[on]?.findLastIndex((p) => c?.isPointInPath(p, x, y)) ?? 0 });
    };
    for (let y = by + cell / 2; y < by + bh; y += cell)
      for (let x = bx + cell / 2; x < bx + bw; x += cell) {
        add(x + (random() - 0.5) * cell * 0.7, y + (random() - 0.5) * cell * 0.7);
      }
    for (let tries = 0; inside.length < members.length && tries < members.length * 60; tries++) add(bx + random() * bw, by + random() * bh);
    // Taken out of order, or the last rows would stay bare when there are too many places.
    inside.sort((a, b) => hash(a.x, 3) - hash(b.x, 3));
    // Then the scraps lie on each other as the pieces do. Those that can be read are the last ones and go anywhere.
    const unread = members.filter((i) => !readable.has(i)).length;
    const spots = [...inside.slice(0, unread).sort((a, b) => a.on - b.on), ...inside.slice(unread)];
    const spotOf = new Map(members.map((i, k) => [i, spots[k]]));
    const inks = Things.drawing(form).parts.map((part) => part.ink);
    const grains = outlines.map((all, on) => all.map((_, outline) => grain(inside.filter((s) => s.on === on && s.outline === outline))));
    const many = inks.map((_, on) => inside.filter((s) => s.on === on).length);
    const largest = inks[many.indexOf(Math.max(...many))] ?? 'white';
    const tones = inks.map((ink, on) => {
      const tone = (light(ink) - light(largest)) * 1.6;
      // An eye is only a few scraps, and they have to be really dark.
      const few = tone < 0 ? 1 - clamp((many[on] ?? 0) / 40) : 0;
      return clamp(tone * (1 + few), -0.6 - 0.32 * few, 0.6);
    });
    const strip = cell * scale * 1.75;
    const shape = arrange(0.7, clamp(strip, 14, 96), clamp(strip / 2.1, 8, 46), inShape, (i) => {
      const spot = spotOf.get(i);
      if (!spot) return rim(i);
      const { x, y, on, outline } = spot;
      const tone = tones[on] ?? 0;
      const g = grains[on]?.[outline];
      tinted[i] = mix3(own(i), tone > 0 ? INK.white : INK.aubergine, Math.abs(tone));
      const turn = !g ? 0 : g.long ? g.along + (hash(i, 6) - 0.5) * 0.4 : Math.atan2(y - g.y, x - g.x) + TAU / 4 + (hash(i, 6) - 0.5) * 0.9;
      return [backing.x + x * scale, backing.y + y * scale, turn];
    }, (i) => tinted[i] ?? own(i));

    // Two walls on the same ground, as high as there is room for, each with its number on top.
    const half = safe.w * 0.4;
    const numbers = sides.map((side) => env.number(side.n));
    const digits = Math.min(safe.h * 0.2, ...numbers.map((n) => half / wide(n, false)));
    // A comma hangs down, and it may not touch the wall either.
    const lifts = numbers.map((n) => 16 + (/\P{N}/u.test(n) ? digits * 0.17 : 0));
    const labels = sides.map((side) => fitted(side.label, half, safe.h, Math.max(30, 13 * pixel), { rows: 2 }));
    const foot = 14 + Math.max(0, ...labels.map((label) => label.h));
    const high = safe.h - foot - digits * 0.72 - Math.max(0, ...lifts);
    const most = Math.max(1, ...tiles);
    const brick = stacked(most, Math.min(half, high * 0.8), high, 110, 0.62);
    const ground = safe.y + safe.h - foot - (high - Math.ceil(most / brick.per) * brick.th) / 2;
    const apart = Math.min(safe.w / 4, brick.per * brick.tw * 0.62);
    const versus = arrange(1, brick.tw * 0.9, brick.th * 0.84, inVersus, (i) => {
      if (!inVersus(i)) return rim(i);
      const side = i < tiles[0] ? 0 : 1;
      const n = side ? i - tiles[0] : i;
      const across = Math.min(brick.per, tiles[side]);
      const row = Math.floor(n / across);
      // The last ones lie in the middle of the row below. No joint is above another.
      const here = Math.min(across, tiles[side] - row * across);
      const shift = ((row + across - here) % 2) * 0.44 - 0.22 + (hash(i, 9) - 0.5) * 0.08;
      return [cx + (side * 2 - 1) * apart + ((n % across) - (here - 1) / 2 + shift) * brick.tw, ground - (row + 0.5) * brick.th, (hash(i, 8) - 0.5) * 0.16];
    }, (i) => (i < tiles[0] ? INK.raspberry : INK.beetroot), (a) =>
      numbers.forEach((number, i) => {
        const letters = { c: i ? INK.beetroot : INK.raspberry, a, z: 3 };
        const x = cx + (i * 2 - 1) * apart;
        const label = labels[i];
        stage.write(number, x, ground - Math.ceil((tiles[i] ?? 0) / brick.per) * brick.th - (lifts[i] ?? 0), digits, letters, { align: 'middle' });
        if (label) set(stage, label, x, ground + 14 + label.h / 2, letters);
      }));
    sets = { pile, columns, shape, versus };
  };

  let started = false;
  let reading = -1;
  let held = 0;

  return {
    frame: (f) => {
      const { paper, art, safe, words, hh, hw } = stage;
      const size = [art, safe].map((r) => `${Math.round(r.x)}|${Math.round(r.y)}|${Math.round(r.w)}|${Math.round(r.h)}`).join();
      if (size !== made) {
        made = size;
        build();
      }
      const view = now(f) ?? 'pile';
      const set = sets[view];
      if (!set) return;
      if (!started) {
        started = true;
        for (let i = 0; i < COUNT; i++) {
          px[i] = (set.x[i] ?? 0) * 0.5 + (hash(i, 31) - 0.5) * hw * 0.8;
          py[i] = (set.y[i] ?? 0) * 0.4 - hh * 0.2 * hash(i, 32);
          pr[i] = hash(i, 3) * TAU;
        }
      }
      const { pointer: p } = f;
      const loose = view === 'pile';
      const stirring = p.here && loose;
      const reach = p.down ? 170 : 110;
      let near = -1;
      let nearest = 34;
      if (loose || view === 'shape')
        for (const i of readables) {
          if (!set.matters(i)) continue;
          const d = Math.hypot((px[i] ?? 0) - p.x, (py[i] ?? 0) - p.y);
          if (p.here && d < nearest) {
            nearest = d;
            near = i;
          }
        }
      reading = near;
      held = follow(held, near >= 0 ? 1 : 0, 10, f.dt);

      const behind = shown(f, 'shape');
      if (behind > 0) paper.put(stage.silhouette(form), backing.x, backing.y, { c: INK.white, s: backing.size / 200, a: smooth(behind, 0.2, 0.8), z: 1.2 });

      for (const i of order) {
        let ox = pushX[i] ?? 0;
        let oy = pushY[i] ?? 0;
        const x0 = px[i] ?? 0;
        const y0 = py[i] ?? 0;
        // Pointing at the goose does not chase her away, but whoever pushes her scrap pushes her as well.
        if (stirring && i !== reading && (i !== hers || p.down)) {
          const dx = x0 - p.x;
          const dy = y0 - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < reach * reach) {
            const fall = 1 - Math.sqrt(d2) / reach;
            ox += (clamp(p.vx * 0.5, -900, 900) * fall + dx * fall * 1.4) * f.dt;
            oy += (clamp(p.vy * 0.5, -900, 900) * fall + dy * fall * 1.4) * f.dt;
          }
        }
        if (loose) {
          ox = Math.max(ox, (leftmost[i] ?? 0) - (set.x[i] ?? 0));
          oy = Math.min(oy, (lowest[i] ?? 0) - (set.y[i] ?? 0));
        }
        const calm = Math.exp(-f.dt * (loose ? 0.1 : 5));
        pushX[i] = ox * calm;
        pushY[i] = oy * calm;
        const tx = (set.x[i] ?? 0) + ox;
        const ty = (set.y[i] ?? 0) + oy;
        const rate = stage.still ? 1e3 : 2.6 + hash(i, 4) * 3.4;
        const x = follow(x0, tx, rate, f.dt);
        const y = follow(y0, ty, rate, f.dt);
        const away = Math.min(1, (Math.abs(tx - x) + Math.abs(ty - y)) / 260);
        px[i] = x;
        py[i] = y;
        const r = follow(pr[i] ?? 0, set.r[i] ?? 0, rate * 0.9, f.dt);
        pr[i] = r;
        const d = follow(dim[i] ?? 0, set.matters(i) ? 0 : 1, 5, f.dt);
        dim[i] = d;
        const k = set.matters(i) ? set.tile : 0;
        const up = i === reading ? 26 * held : 0;
        const c = mix3(colours[i] ?? INK.white, (set.tint ?? own)(i), 1 - Math.exp(-5 * f.dt));
        colours[i] = c;
        look.c = d < 0.02 ? c : mix3(c, INK.pink, d * 0.74);
        look.c2 = INK.sky;
        look.pattern = readable.has(i) && k < 0.7 ? 'ruled' : 'plain';
        look.repeat = 5 * lerp(1, big, 0.6);
        look.z = (loose && i === hers ? 9 : 1.6) + hash(i, 5) * 3.5 * (1 - k * 0.7) + away * 95 + up;
        look.r = r + away * (hash(i, 7) - 0.5) * 3;
        look.rx = away * (hash(i, 8) - 0.5) * 2.4;
        look.off = k > 0.7 ? 0.35 : 1.1 * big;
        look.seed = i % 97;
        look.s = i === reading ? 1 + held * 0.25 : 1;
        if (loose && i === hers) stage.goose(x + 17, y + 20, 104, { pose: 'peek', z: 7, r: 0.12 });
        paper.rect(x, y, lerp(w[i] ?? 9, set.tw, k), lerp(h[i] ?? 9, set.th, k), look);
      }

      set.says?.(smooth(begun(f, view), 0.45, 0.95));
      // The corner is hers, unless the words need it.
      if (!loose) stage.goose(lerp(-hw * 0.94, words.x + words.w + 64, smooth(words.y + words.h, hh - 90, hh - 60)), hh + 34, 104, { pose: 'peek', flip: true, z: 9, r: 0.08 });
      if (reading >= 0 && held > 0.05) note(stage, readable.get(reading) ?? '', px[reading] ?? 0, py[reading] ?? 0, held);
    },
    tap: (x, y) => readables.some((i) => Math.hypot((px[i] ?? 0) - x, (py[i] ?? 0) - y) < 30),
  };
};

/** Reused for every scrap, every frame. */
const look: { -readonly [K in keyof RectLook]: RectLook[K] } = {};

/** What the scrap under the pointer says, held up to be read. */
const note = (stage: Stage, text: string, x: number, y: number, up: number): void => {
  const size = Math.max(27, 14 / stage.view.k);
  const said = fitted(text, size * 13, size * 7.4, size, { worth: 1.04 });
  const w = Math.max(200, said.w + 40);
  const h = said.h + 34;
  // Off the words and the buttons.
  const cx = clamp(x, (stage.tall ? 16 - stage.hw : stage.art.x) + w / 2, stage.hw - w / 2 - 16);
  const cy = y - h - 34 < stage.safe.y ? y + h / 2 + 34 : y - h / 2 - 34;
  stage.paper.push(cx, cy, -0.025);
  stage.paper.rect(0, 0, w, h, { c: INK.white, z: 34 * up, a: up, off: 5, seed: text.length });
  set(stage, said, 0, 0, { c: INK.aubergine, z: 35 * up, on: 34 * up, a: up });
  stage.paper.pop();
};

export const heap = (data: Heap, env: Env): Omit<Layer, 'id'> => {
  const groups = sorted(data, env);
  const total = sum(groups.map((g) => g.n));
  return layer(data, env, {
    pile: { size: 'xl', at: 'left', ink: 'beetroot', text: 'aubergine' },
    columns: { size: 'm', at: 'left', ink: 'beetroot', accent: 'raspberry', text: 'aubergine' },
    shape: { size: 'm', at: 'left', ink: 'bottle', text: 'aubergine' },
    versus: { size: 'l', at: 'left', ink: 'beetroot', text: 'aubergine' },
  }, {
    ground: 'pink',
    open: open(data, env, groups),
    plain: [
      ...groups.filter((g) => g.name).map((g) => [g.name, g.n ? env.number(g.n) : ''] as const),
      ...views(data.pages).page('versus')?.sides.map((s) => [s.label, env.number(s.n)] as const) ?? [],
      ...(data.notes ?? []).map((n) => ['', n] as const),
    ],
    wrapping: {
      face: 'raspberry',
      back: 'snow',
      tagInk: 'beetroot',
      meaning: total ? 'Strips of paper in the colours of this layer, as many of each as there should be.' : 'Strips of paper in the colours of this layer.',
      paint: (c, size) => {
        // Raspberry would not show on raspberry.
        const inks = groups.map((g) => (g.ink === 'raspberry' ? 'white' : g.ink));
        const pick = (at: number): InkName => {
          let left = at * (total || groups.length);
          return inks[groups.findIndex((g) => (left -= total ? g.n : 1) < 0)] ?? 'white';
        };
        let x = 0;
        let y = 18;
        for (let i = 0; i < 600 && y < size - 10; i++) {
          const l = 20 + hash(i, 41) ** 2 * 130;
          if (x + l > size - 6) {
            x = (hash(i) * 40) | 0;
            y += 34;
          }
          const at = x;
          tiled(c, size, at + l / 2, y, 80, () => {
            c.rotate((hash(i, 2) - 0.5) * 0.22);
            c.fillStyle = HEX[pick(hash(i, 6))];
            fillPoints(c, [[-l / 2, -8], [l / 2 - 2, -7 - hash(i, 3) * 2], [l / 2, 7], [-l / 2 + 2, 8 + hash(i, 4) * 2]]);
          });
          x += l + 12;
        }
      },
    },
  });
};
