import { cut, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { clamp, follow, hash, lerp, mix3, rng, settle, smooth, wobble } from '../../math.js';
import { fill } from '../../say.js';
import type { Frame, Stage } from '../../types.js';
import { keep } from './keep.js';
import { NIGHT } from './night.js';
import { type Grave, type Stone, stoneInk, wideOf } from './stones.js';
import { type Yard, flicker } from './yard.js';

/** All of them by moonlight, in as many rows as suit the space. */

/** How large each row looks next to the others, from the back to the front. */
const NEAR: readonly (readonly number[])[] = [[1.1], [0.86, 1.2], [0.72, 0.9, 1.14]];
/** How many stand in each of so many rows. The back ones look smaller, so they take whoever is left over. */
const share = (n: number, rows: number): readonly number[] => (n === 3 && rows === 2 ? [1, 2] : Array.from({ length: rows }, (_, r) => Math.floor(n / rows) + (r < n % rows ? 1 : 0)));
/** A row from left to right. The first stands in the middle, and the others to either side in turn. */
const beside = (n: number): readonly number[] => Array.from({ length: n }, (_, i) => i).sort((a, b) => (a % 2 ? a + 1 : -a) - (b % 2 ? b + 1 : -b));
const FLOWERS: readonly InkName[] = ['white', 'straw', 'pink', 'white', 'marigold', 'lilac', 'pink'];
/** The hill as it was cut: where its top edge runs. */
const HILLS = {
  wide: { top: 48, deep: 1400, edge: [[-1500, 700], [-1050, 470], [-720, 352], [-440, 200], [-230, 62], [-20, -26], [170, -52], [330, -46], [520, -14], [760, 70], [1050, 240], [1500, 700]] },
  tall: { top: 84, deep: 1900, edge: [[-1100, 470], [-820, 238], [-560, 80], [-400, -6], [-250, -46], [-100, -78], [60, -90], [210, -66], [340, -24], [470, 40], [560, 120], [830, 290], [1100, 500]] },
} as const;
/** Smaller than this, in CSS pixels, names are no longer worth a second row. */
const LEGIBLE = 11;
const LAMPS = 640;
const TUNE = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89] as const;

interface Plot {
  readonly i: number;
  readonly x: number;
  readonly y: number;
  readonly s: number;
}

interface Ground {
  readonly rows: readonly (readonly Plot[])[];
  /** How far the hill has to be moved to be under everybody's feet. */
  readonly hill: number;
  /** Between which row she lies down, and where. */
  readonly goose: { readonly row: number; readonly x: number; readonly y: number; readonly s: number };
}

/** How high the edge of a hill is at a place. */
export const edgeAt = (edge: readonly (readonly [number, number])[], x: number): number => {
  const i = Math.max(1, edge.findIndex(([ex]) => ex >= x));
  const [ax, ay] = edge[i - 1] ?? [0, 0];
  const [bx, by] = edge[i] ?? [1, 0];
  return lerp(ay, by, (x - ax) / (bx - ax));
};

interface Room {
  readonly w: number;
  readonly h: number;
  /** CSS pixels to a unit. */
  readonly px: number;
  readonly tall: boolean;
  /** Where the ground begins at a place, if the hill has not been moved yet. */
  readonly edge: (x: number) => number;
}

/** Finds everybody a place, so that nobody stands in front of anybody's name. `final` has the last word on how many rows there are. */
const lay = (stones: readonly Stone[], { w, h, px, tall, edge }: Room, final: (rows: number) => number): Ground => {
  const plate = (i: number): number => 188 * wideOf(stones[i]);
  /** How far a plate reaches down below the feet of its stone, and how much a row takes up from top to bottom. */
  const foot = (stones[0]?.foot ?? 0) + 1;
  const row = 202 + foot;
  const most = h * (tall ? 1 : 0.9);
  const ways = NEAR.map((near, r) => {
    const many = share(stones.length, r + 1);
    /** Who stands in each row. The first in the list are in front. */
    const line = many.map((n, j) => beside(n).map((i) => i + many.slice(j + 1).reduce((a, b) => a + b, 0)));
    const long = line.map((own) => own.reduce((sum, i) => sum + plate(i), 0));
    let k = 2.2;
    const sizes = (): readonly number[] => long.map((l, j) => Math.min((near[j] ?? 1) * k, w / l, 1.62));
    const high = (): number => sizes().reduce((sum, s) => sum + s * row, 0);
    while (k > 0.3 && high() > most) k *= 0.98;
    const scale = sizes();
    // Large stones are good, a full page is good too, and names that can be read are better still.
    const large = line.reduce((sum, own, j) => sum + own.length * (scale[j] ?? 0), 0);
    const least = Math.min(...line.flatMap((own, j) => own.map((i) => (stones[i]?.em ?? 0) * (scale[j] ?? 0) * px)));
    return { many, line, long, scale, worth: large * Math.min(1, high() / most) ** 0.3 * Math.min(1, least / LEGIBLE) };
  });
  const best = ways.reduce((a, b) => (b.worth > a.worth ? b : a));
  const { many, line, long, scale } = ways[final(ways.indexOf(best) + 1) - 1] ?? best;

  const placed: Plot[][] = [];
  let y = h / 2 - foot * (scale.at(-1) ?? 1);
  for (let r = line.length - 1; r >= 0; r--) {
    const own = line[r] ?? [];
    const s = scale[r] ?? 1;
    const ahead = placed[0] ?? [];
    const spare = w - (long[r] ?? 0) * s;
    const gap = Math.min(spare / own.length, 74 * s);
    const free = (spare - gap * (own.length - 1)) / 2;
    // A row steps aside, so that it looks between the shoulders of the one in front.
    const middle = clamp((many[r + 1] === own.length ? (r % 2 ? -30 : 30) : 0) * s + (tall ? 0 : lerp(34, 0, r / Math.max(1, line.length - 1))), -free, free);
    let left = middle - w / 2 + free;
    placed.unshift(own.map((i) => {
      const half = (plate(i) / 2) * s;
      const x = left + half;
      left += half * 2 + gap;
      const slope = (edge(x) - edge(middle)) * (r ? 0.12 : 0.3);
      const low = y + slope + (hash(i, 72) - 0.5) * 18 * s;
      // Whoever stands in front may hide a pot of flowers, but not a name.
      const over = ahead.filter((p) => Math.abs(p.x - x) < half + ((stones[p.i]?.w ?? 0) / 2 + 6) * p.s).map((p) => p.y - (stones[p.i]?.h ?? 0) * p.s - (foot + 2) * s);
      return { i, x, y: Math.min(low, ...over), s };
    }));
    y -= 196 * s + foot * (scale[r - 1] ?? 0);
  }
  // On a slope the outer ones stand lower, but not lower than the page allows.
  const sunk = Math.max(0, ...placed.flat().map((p) => p.y + foot * p.s - h / 2));
  const rows = placed.map((own) => own.map((p) => ({ ...p, y: p.y - sunk })));
  const back = rows[0] ?? [];
  const hill = Math.min(...back.map((p) => p.y - 8 * p.s - edge(p.x)));

  // She sleeps in the widest gap, as long as nobody in front of it hides her. If they are all too narrow, she sleeps on top of somebody.
  const perch = back.map((p) => ({ row: 0, x: p.x, y: p.y - ((stones[p.i]?.crest ?? 0) - 12) * p.s, s: 96, worth: 84 - Math.abs(p.x) / 100 }));
  const gaps = rows.flatMap((own, r) => own.slice(1).map((b, j) => {
    const a = own[j] ?? b;
    const [from, until] = [a.x + 70 * a.s * wideOf(stones[a.i]), b.x - 70 * b.s * wideOf(stones[b.i])];
    const at = { row: r, x: (from + until) / 2, y: (a.y + b.y) / 2 + 8 * a.s, s: clamp((until - from) * 0.9, 56, 118) };
    const hidden = (rows[r + 1] ?? []).filter((p) => Math.abs(p.x - at.x) < ((stones[p.i]?.w ?? 0) / 2) * p.s + 20 && p.y - (stones[p.i]?.h ?? 0) * p.s < at.y - 14).length;
    return { ...at, worth: until - from - hidden * 90 };
  }));
  return { rows, hill, goose: [...perch, ...gaps].reduce((a, b) => (b.worth > a.worth ? b : a)) };
};

interface Graveyard {
  /** Lights a candle now and then, if nobody else does. */
  live(f: Frame): void;
  /** Other people's candles, on the hills behind. */
  lamps(f: Frame, far: number, ground: number, s: number): void;
  draw(f: Frame, x: number, y: number, s: number, w: number, h: number): void;
  /** Puts the slip away. True if there was one. */
  hush(): boolean;
}

export const graveyard = (stage: Stage, env: Env, yard: Yard, graves: readonly Grave[], stones: readonly Stone[], first: number): Graveyard => {
  const { atlas, paper, sound, still } = stage;
  const rowsOf = keep(stage, 1);
  const hills = {
    wide: cut(atlas, [[...HILLS.wide.edge, [1500, 1500], [-1500, 1500]]], 300),
    tall: cut(atlas, [[...HILLS.tall.edge, [1100, 2000], [-1100, 2000]]], 330),
  };
  const random = rng(77);
  const lamp = { x: new Float32Array(LAMPS), y: new Float32Array(LAMPS), when: new Float32Array(LAMPS) };
  for (let i = 0; i < LAMPS; i++) {
    const row = random();
    lamp.x[i] = random() * 2 - 1;
    lamp.y[i] = (Math.floor(row * 13) / 13) ** 1.2 + random() * 0.09 + Math.sin((lamp.x[i] ?? 0) * 4 + Math.floor(row * 13) * 2.1) * 0.05;
    lamp.when[i] = random();
  }

  // Without motion nobody waits for the first match, so somebody has already been here.
  const burning = graves.map((_, i) => (still && i % 3 === 0 ? 1 : 0));
  const flame = graves.map(() => 0);
  const raised = graves.map(() => 0);
  let quiet = 0;
  let last = 0;
  let vigil = 0;
  let shown = -1;
  let shownFor = 0;

  const light = (i: number): void => {
    if (burning[i]) return;
    burning[i] = 1;
    last = still ? 0 : quiet;
    sound.hit('tap');
    sound.note(TUNE[burning.filter(Boolean).length - 1] ?? 62);
  };
  const reading = ({ name, years, words }: Grave): string => {
    const said = !words ? '' : /^["'“”„«「『‘]/.test(words) ? words : fill(env.say.gravesSaid, { words });
    return `*${name}*${years ? `, ${years}` : ''}${said ? `\n\n${said}` : ''}`;
  };

  return {
    live: (f) => {
      quiet += f.dt;
      if (f.beat === first && !still && f.bt > 3 && quiet - last > (burning.some(Boolean) ? 5.5 : 3)) {
        const next = graves.map((_, i) => i).filter((i) => !burning[i]).sort((a, b) => hash(a, 9) - hash(b, 9))[0];
        if (next !== undefined) light(next);
      }
      burning.forEach((b, i) => { flame[i] = follow(flame[i] ?? 0, b, still ? 1e3 : 2.6, f.dt); });
      shownFor += f.dt;
      if (shownFor > 9) shown = -1;
      vigil = clamp(vigil + (burning.every(Boolean) ? f.dt / 3.2 : 0));
    },
    lamps: (f, far, ground, s) => {
      if (vigil <= 0) return;
      const { hw, hh, tall, art } = stage;
      for (let i = 0; i < LAMPS; i++) {
        const start = (lamp.when[i] ?? 0) * 0.8;
        const on = settle(smooth(vigil, start, start + 0.12));
        if (on <= 0) continue;
        const deep = lamp.y[i] ?? 0;
        // On a wide page the valley under the words fills up. Nobody lights a candle behind a sentence.
        const valley = !tall && i % 5 > 0;
        const x = valley ? lerp(-hw - 10, art.x + 60, ((lamp.x[i] ?? 0) + 1) / 2) + far * 0.3 : (lamp.x[i] ?? 0) * (hw + 180) + far;
        const y = valley ? lerp(212, hh + 10, deep) : ground + (tall ? -96 + deep * 110 : -46 + deep * 200) * s;
        if (!tall && !valley && x < art.x && y > -230 && y < 205) continue;
        const size = lerp(2.2, 5, deep) * (0.85 + 0.15 * Math.sin(f.t * (0.8 + (lamp.when[i] ?? 0)) + i));
        paper.glow(x, y, size * 4.6, INK.marigold, 0.3 * on);
        paper.rect(x, y, size, size * 1.25, { c: i % 7 ? INK.straw : INK.poppy, a: on, shade: 0, off: 0.6, seed: i });
      }
    },
    draw: (f, x, y, s, w, h) => {
      const { tall, hw, hh } = stage;
      const here = f.beat <= first;
      const which = tall ? 'tall' : 'wide';
      const { top, deep, edge } = HILLS[which];
      // In a small room the hill is flatter, or it would end before the page does.
      const wide = Math.max(1, (hh - y + 100 * s) / (deep * s), (tall ? hw / 1000 : hw / 1100) / s);
      const brow = (px: number): number => (edgeAt(edge, px / wide) + top) * wide - top;
      const { rows, hill, goose } = lay(stones, { w, h, px: s * stage.view.k, tall, edge: brow }, (n) => rowsOf(f, f.beat === first, n));
      // The birches stand behind the brow of the hill, wherever that is.
      for (const [bx, size, bark, z, r, mirror] of [[w * 0.45, tall ? 0.72 : 0.92, NIGHT.bark, 5, 0.03, true], [w * (tall ? -0.47 : -0.156), tall ? 0.56 : 0.6, mix3(NIGHT.bark, INK.night, 0.25), 3, -0.04, false]] as const)
        yard.birch(paper, x + bx * s, y + (hill + brow(bx) + 30) * s, size * s, { bark, ink: INK.night, twig: NIGHT.twig, z, mirror, r });
      paper.put(hills[which], x, y + (hill + top * (wide - 1)) * s, { c: NIGHT.brow, z: 10, s: wide * s });
      let touched = -1;
      rows.forEach((row, depth) => {
        if (depth === goose.row) stage.goose(x + goose.x * s, y + goose.y * s, goose.s * s, { pose: 'sleep', z: 3 });
        for (const { i, x: px, y: py, s: k } of row) {
          const grave = graves[i];
          const stone = stones[i];
          if (!grave || !stone) continue;
          const [gx, gy, gs] = [x + px * s, y + py * s, k * s];
          const lit = flame[i] ?? 0;
          const broad = wideOf(stone);
          const label = fill(burning[i] ? env.say.gravesLit : env.say.gravesLight, { name: grave.name });
          const hot = here && stage.spot(`grave-${i}`, label, gx, gy - ((stone.h - stone.foot) / 2) * gs, Math.min(stone.w, 150) * gs, (stone.h + stone.foot) * gs, () => {
            light(i);
            shown = shown === i ? -1 : i;
            shownFor = 0;
          });
          if (hot && burning[i]) touched = i;
          const up = follow(raised[i] ?? 0, hot ? 1 : 0, 12, f.dt);
          raised[i] = up;
          const warm = lit * flicker(f.t, i + 3);
          paper.glow(gx, gy + 26 * gs, 200 * gs, INK.poppy, 0.15 * warm);
          paper.glow(gx, gy + 34 * gs, 120 * gs, INK.marigold, 0.13 * warm);
          yard.stone(paper, stone, gx, gy, gs, stoneInk(i), clamp(warm * 0.92 + up * 0.14), { r: (hash(i, 73) - 0.5) * 0.08 * (1 - up), lift: up });
          const side = hash(i, 74) > 0.5 ? 1 : -1;
          yard.bouquet(paper, gx + side * 54 * broad * gs, gy + 30 * broad * gs, gs * 0.72, INK[FLOWERS[i % FLOWERS.length] ?? 'white'], i * 3, lerp(0.42, 0.08, clamp(warm)));
          const candles = i % 3 === 1 ? [-side * 60 * broad, -side * 28 * broad] : [-side * 50 * broad];
          candles.forEach((cx, n) => {
            const own = smooth(lit, n * 0.35, n * 0.35 + 0.65);
            const cy = gy + (26 + n * 5) * broad * gs;
            const flick = flicker(f.t, i * 2 + n * 7);
            yard.candle(paper, gx + cx * gs, cy, gs * (n ? 0.86 : 1), i + n, own, flick);
            yard.shine(paper, gx + cx * gs, cy, gs, i + n, own * flick);
          });
        }
        const drift = wobble(f.t * 0.22, depth) * 40;
        const mist = (row[0]?.y ?? 0) + 70;
        if (depth < rows.length - 1) for (let m = 0; m < 4; m++) paper.glow(x + (-330 + m * 230 + drift * (m % 2 ? 1 : -1)) * s, y + mist * s, (190 + m * 16) * s, NIGHT.moon, 0.085, 1);
      });
      if (!here) return;
      const say = shown >= 0 ? shown : touched;
      const grave = graves[say];
      const plot = rows.flat().find((p) => p.i === say);
      const stone = stones[say];
      if (grave && plot && stone) stage.slip(reading(grave), x + plot.x * s, y + (plot.y - stone.h * plot.s) * s, { width: 290, paper: 'snow' });
    },
    hush: () => {
      const was = shown >= 0;
      shown = -1;
      return was;
    },
  };
};

/** Falling now and then, one after the other. */
export const LEAF = pts('-8,0 -2,-6 7,-4 10,1 3,6 -4,5');
export const LEAF_INK = mix3(INK.marigold, INK.night, 0.3);
