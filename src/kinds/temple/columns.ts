import type { Chapter } from '../../content.js';
import { cut, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { type Setting, set, wide } from '../../lettering.js';
import { type Point, clamp, follow, leave, lerp, settle, smooth, wobble } from '../../math.js';
import type { Room } from '../../turning.js';
import type { Stage } from '../../types.js';
import { LEADING, fitted } from '../../signs.js';
import { DEEP, LIT, LONG_CLOUD, ROUND_CLOUD, SHADE, Statue, VEIN, cloud, one, twos } from './marble.js';
import { type Picture, kept } from './picture.js';
import { carried } from './resting.js';

type Columns = Extract<Extract<Chapter, { readonly kind: 'temple' }>['pages'][number], { readonly view: 'columns' }>;

// Everything about the temple is measured in units of its own, in which a column is 78 wide.
/** From one column to the next, for two columns, three, and so on. */
const GAPS = [300, 225, 180, 152, 142] as const;
const CAP = 90;
/** How far the roof sticks out on either side. */
const OVER = 62;
const BEAM = 30;
/** The gable is cut this long and drawn to the length of the roof. */
const GABLE = 900;
/** How high the gable is, and how large the statues are. Where there is little room it is they who have to give way, and never the columns. */
const MODEST = [[137, 1], [137, 0.78], [76, 0.66], [76, 0.52]] as const;
/** Steeper than this and the roof would have to fall off. */
const STEEPEST = 0.78;

/** Seconds from the first drum until the roof lands, and until it has found out. */
const LANDS = 1.75;
const TILTS = 2.25;

interface Rest {
  /** Where the roof lies on the higher of the two columns that carry it. */
  readonly x: number;
  readonly h: number;
  readonly turn: number;
  /** Its ends, measured along its floor from there. */
  readonly from: number;
  readonly to: number;
}

/** A stiff roof on uneven columns comes to rest on two edges, one on either side of its middle. The last edge is the floor's. */
const resting = (xs: readonly number[], hs: readonly number[]): Rest => {
  const end = (xs.at(-1) ?? 0) + CAP / 2 + OVER;
  const [a, b] = carried([[17 - end, 0], ...xs.flatMap((x, i) => [-1, 1].map((side): Point => [x + (side * CAP) / 2, hs[i] ?? 0])), [end - 17, 0]], 0);
  const turn = Math.atan2(a[1] - b[1], b[0] - a[0]);
  const [x, h] = a[1] >= b[1] ? a : b;
  return { x, h, turn, from: (-end - x) / Math.cos(turn), to: (end - x) / Math.cos(turn) };
};

export const columns = (stage: Stage, env: Env, { columns: all }: Columns): Picture => {
  const { atlas, paper, still } = stage;
  const gables = new Map([...new Set(MODEST.map(([pitch]) => pitch))].map((pitch) => [pitch, {
    gable: cut(atlas, [[[-GABLE / 2 - 8, -BEAM], [-GABLE / 2 - 4, -BEAM - 14], [-7, -BEAM - pitch], [7, -BEAM - pitch - 2], [GABLE / 2 + 4, -BEAM - 13], [GABLE / 2 + 8, -BEAM]]], 420),
    field: cut(atlas, [[[-GABLE / 2 + 11800 / pitch, -BEAM - 12], [0, -BEAM - pitch + 28], [GABLE / 2 - 11800 / pitch, -BEAM - 12]]], 300),
  }]));
  const echinus = cut(atlas, [pts('-42,-8 42,-8 34,8 -34,8')], 80);
  const antefix = one(atlas, '-16,0 -36,-22 -24,-28 -32,-52 -14,-46 -11,-68 0,-80 11,-68 14,-46 32,-52 24,-28 36,-22 16,0', 80);
  const long = cloud(atlas, LONG_CLOUD, 420);
  const round = cloud(atlas, ROUND_CLOUD, 240);
  const statue = new Statue(atlas);

  const most = Math.max(...all.map((c) => c.n));
  const shares = all.map((c) => (most ? c.n / most : 0));
  const figures = all.map((c) => c.say ?? env.number(c.n));
  const gap = GAPS[all.length - 2] ?? 150;
  const xs = all.map((_, i) => (i - (all.length - 1) / 2) * gap);
  const long1 = (all.length - 1) * gap + CAP + 2 * OVER;
  const lifts = all.map(() => 0);
  let built = 0;
  let was = false;

  interface Plaque {
    readonly figure: Setting;
    readonly label: Setting;
    /** From the middle of the temple. */
    readonly x: number;
    /** On the lower step, because its neighbours fill the upper one. */
    readonly low: boolean;
  }

  /** Everything of one kind in the same size. */
  const alike = (texts: readonly string[], w: number, h: number, large: number): readonly Setting[] => {
    const fit = (size: number) => texts.map((text) => fitted(text, w, h, size));
    return fit(Math.min(...fit(large).map((b) => b.size)));
  };

  const plan = kept(stage, ({ art, safe }) => {
    const { tall, view, hh, hw } = stage;
    const least = 14.6 / view.k;
    const [large, small] = [Math.max(least, tall ? 34 : 42), Math.max(least, tall ? 27 : 29)];
    // Whoever sits on the edge has to have somewhere to put their feet.
    const area = tall ? art : { x: safe.x + 22, w: safe.w - 48 };
    const u = Math.min(area.w / long1, 1.3);
    const edge = (long1 / 2 - 24) * u;

    // Side by side if they are legible that way, otherwise every other one a step lower.
    const plaques = (low: (i: number) => boolean, w: number): readonly Plaque[] => {
      const money = alike(figures, w, large * LEADING, large);
      const names = alike(all.map((c) => c.label), w, 2.3 * small * LEADING, small);
      return money.flatMap((figure, i) => {
        const label = names[i];
        const half = Math.max(figure.w, label?.w ?? 0) / 2;
        return label ? [{ figure, label, x: clamp((xs[i] ?? 0) * u, half - edge, edge - half), low: low(i) }] : [];
      });
    };
    let signs = plaques(() => false, 0.94 * gap * u);
    if (all.length > 2 && signs.some((s) => Math.min(s.figure.size, s.label.size) < least * 0.99)) signs = plaques((i) => i % 2 > 0, Math.min(1.64 * gap * u, edge + (xs[1] ?? 0) * u - 8));
    const deep = (low: boolean): number => {
      const row = signs.filter((s) => s.low === low);
      return row.length ? Math.max(...row.map((s) => s.figure.h + s.label.h)) + 20 : 0;
    };
    const steps = [deep(false), deep(true) || 14] as const;
    const foot = safe.y + safe.h - (tall ? 40 : 0) - steps[0] - steps[1];

    // As high as there is room for, with somebody standing on top.
    const under = ([pitch, folk]: (typeof MODEST)[number]) => {
      for (let high = tall ? 640 : 500; ; high *= 0.97) {
        const rest = resting(xs, shares.map((s) => s * high));
        const up = rest.turn > 0 ? rest.from : rest.to;
        const ridge = pitch * ((rest.to - rest.from) / GABLE);
        // Somebody on the gable, while it is level, and the goose at the high end when it is not.
        const top = BEAM + (Math.abs(rest.turn) < 0.12 ? high + Math.max(ridge + 106 * folk, ridge * 0.44 + 186 * folk) : rest.h + Math.max(ridge, Math.abs(up * Math.sin(rest.turn))) + Math.max(126 * folk, 74 / u));
        if ((Math.abs(rest.turn) < STEEPEST && foot - top * u > safe.y) || high < 1) return { high, rest, pitch, folk };
      }
    };
    const tries = MODEST.map(under);
    const best = tries.find(({ high }) => high * u > (foot - safe.y) * 0.45) ?? tries.at(-1);
    // Too low for a temple, or too narrow for what is written on it.
    if (!best || safe.h < 330 || best.high * u < 84 || Math.min(...signs.map((s) => s.label.size)) < least * 0.73) return null;
    // Leaning, the roof reaches out on its low side, and somebody hangs from the high one. They stay as far from either edge.
    const { turn } = best.rest;
    const x = area.x + area.w / 2 - (0.5 * (BEAM + 10) * Math.sin(turn) + Math.sign(turn) * (6 - 12 * best.folk)) * u;
    return { x, u, foot, ...best, signs, steps, bottom: tall ? art.y + art.h + 14 : hh + 20, right: hw };
  });
  type Plan = NonNullable<ReturnType<typeof plan>>;

  /** The height is the number, exactly, so the capital comes out of it and is not added. */
  const column = (x: number, y: number, h: number, u: number, age: number, lift: number, seed: number): void => {
    if (h < 0.5) return;
    const k = Math.min(1, u);
    const abacus = Math.min(h, 12 * u);
    const under = Math.min(h - abacus, 16 * u);
    const shaft = h - abacus - under;
    const n = Math.max(shaft > 0.5 ? 1 : 0, Math.round(shaft / (62 * u)));
    const up = 6 + lift * 22;
    const drop = (order: number): number => (still ? 0 : (1 - settle((age - order * 0.085) / 0.5)) * -900);
    for (let i = 0; i < n; i++) {
      const dh = shaft / n;
      const thick = (78 - (i / Math.max(n, 5)) * 9) * u;
      paper.rect(x, y - (i + 0.5) * dh + drop(i), dh, thick, { r: Math.PI / 2, c: i % 2 ? VEIN : LIT, c2: DEEP, pattern: 'ruled', repeat: 15 * u, z: up, off: 0.8 * u, seed: seed * 9 + i });
    }
    const middle = y - shaft - under / 2 + drop(n);
    if (under >= 16 * u) paper.put(echinus, x, middle, { c: SHADE, z: up + k, s: u });
    else if (under > 0) paper.rect(x, middle, 70 * u, under, { c: SHADE, z: up + k, seed });
    paper.rect(x, y - h + abacus / 2 + drop(n), CAP * u, abacus, { c: LIT, z: up + 3 * k, on: 6 - 2 * k, off: 0.3 * u, seed });
  };

  const roof = (p: Plan, y: number, age: number) => {
    const { rest, u, x, high } = p;
    const down = still ? 1 : settle((age - LANDS + 0.5) / 0.5);
    const tip = still ? 1 : clamp((age - LANDS) / (TILTS - LANDS)) ** 2.4;
    const top = lerp(high, rest.h, tip) + (1 - down) * high * 1.4;
    // On one column alone it never quite settles.
    const alone = Math.abs(rest.turn) < 1e-6 && shares.filter((s) => s === 1).length === 1;
    const sway = alone && !still ? Math.sin(twos(age) * 1.3) * 0.022 * tip : 0;
    const turn = rest.turn * tip + sway;
    const [px, py] = [x + (alone ? 0 : rest.x) * u, y - top * u];
    const [c, s] = [Math.cos(turn) * u, Math.sin(turn) * u];
    const from = rest.from + (alone ? rest.x : 0);
    const to = rest.to + (alone ? rest.x : 0);
    return { x: px, y: py, turn, from, to, tip, at: (lx: number, ly: number): Point => [px + lx * c - ly * s, py + lx * s + ly * c] };
  };
  type Roof = ReturnType<typeof roof>;

  const gabled = ({ x, y, turn, from, to }: Roof, { u, pitch }: Plan): void => {
    const k = Math.min(1, u);
    const cuts = gables.get(pitch);
    if (!cuts) return;
    const [mid, across] = [(from + to) / 2, to - from];
    const up = 6 + 10 * k;
    paper.push(x, y, turn, u);
    paper.push(mid, 0);
    const s = across / GABLE;
    paper.put(cuts.gable, 0, BEAM * (s - 1), { c: LIT, z: up, s });
    paper.put(cuts.field, 0, BEAM * (s - 1), { c: DEEP, z: up + 0.4, on: up, s });
    paper.rect(0, -BEAM / 2 - 2, across, BEAM, { c: VEIN, z: up + 3 * k, on: up, off: 1.5 });
    paper.rect(0, -4, across - 20, 9, { c: SHADE, z: up + 3.5 * k, on: up + 3 * k, off: 0.6 });
    paper.rect(0, -BEAM - 4, across + 24, 13, { c: LIT, z: up + 6 * k, on: up, off: 1.5, seed: 4 });
    paper.pop();
    paper.pop();
  };

  /** Everybody who used to stand still up there. */
  const people = (p: Plan, r: Roof, age: number, up: boolean): void => {
    const { u } = p;
    const s = Math.min(u, 1.1) * p.folk;
    const m = r.turn < 0 ? -1 : 1;
    const steep = Math.abs(p.rest.turn);
    /** 0 while everything is level, 1 when nobody can stand any more. */
    const panic = smooth(steep, 0.09, 0.16) * r.tip;
    const slid = still ? 4 : Math.max(0, age - TILTS + 0.2);
    const creep = (1 - Math.exp(-slid / 5)) * panic;
    const mid = (r.from + r.to) / 2;
    const half = (r.to - r.from) / 2;
    const pitch = (p.pitch * 2 * half) / GABLE;
    const slope = Math.atan2(pitch, half);
    /** `q` runs from -1 at the high end over the ridge to 1 at the low one. */
    const on = (q: number, above: number): Point => r.at(mid + m * q * half, -BEAM - 6 - pitch * (1 - Math.abs(q)) - above);
    const shiver = still ? 0 : Math.sin(twos(age) * 9) * 0.05 * panic;

    const [ax, ay] = on(0.16 + creep * 0.18, 10 * (s / u));
    statue.draw(paper, ax, ay, 138 * s, { r: r.turn + m * slope * 0.9, flip: m < 0, sit: 0.92, near: lerp(-0.5, -2.5, panic) + shiver * 2, far: lerp(-0.7, -2.1, panic) - shiver * 2, nod: -0.2 * panic, z: 20 });
    // Standing on the slope, as long as there is a slope to stand on.
    const lying = clamp(slid / 0.5) * panic;
    const [bx, by] = on(0.56 + creep * 0.2, lerp(71, 14, lying) * (s / u));
    statue.draw(paper, bx, by, 134 * s, { r: lerp(0, r.turn + m * (slope - 1.42), lying), near: lerp(0.15, -3, lying) + shiver, far: lerp(-1.1, -2.8, lying) - shiver, nod: 0.3 * lying, flip: m > 0, swing: shiver * lying, z: 18 });

    // One sits at the high end, until it is a very high end.
    const end = m > 0 ? r.from : r.to;
    const [hx, hy] = r.at(end + m * lerp(50 * (s / u), 2, panic), -BEAM - lerp(14, 4, panic));
    const size = 138 * s;
    const sway = still ? 0.08 : Math.sin(twos(age) * 1.5) * 0.09;
    const drop = clamp(slid / 0.3) * panic;
    const reach = size * 0.77;
    if (age > LANDS - 0.1 || still)
      statue.draw(paper, hx + Math.sin(-sway) * reach * drop, hy + reach * drop, size, { r: r.turn * (1 - drop) + sway * drop, flip: m > 0 ? drop < 0.5 : drop >= 0.5, sit: 0.92 * (1 - drop), near: lerp(-0.4, -3.06, drop), far: lerp(-0.6, -2.86, drop), nod: -0.35 * drop, swing: sway * 1.4 * drop, z: 26 });

    const [px, py] = r.at(end + m * 100, -BEAM - 2 - (pitch * 100) / half);
    paper.put(antefix, px, py, { c: SHADE, z: 24, s: 0.66 * s, r: r.turn - m * slope * 0.7 });
    if (!up) return;
    const jolt = age > TILTS && !still ? Math.exp(-(age - TILTS) * 5) * panic : 0;
    const [gx, gy] = panic > 0.3 ? r.at(end + m * 78, -BEAM - 6 - (pitch * 78) / half) : on(0, 0);
    stage.goose(gx, gy - jolt * 4, Math.max(96 * s, 64), { flip: panic > 0.3 && m > 0, z: 18 });
  };

  /** Where a temple would be too small the columns lie on the ground, still as long as they were tall. */
  const lying = ({ art, safe }: Room, here: number, gone: number, up: boolean): void => {
    const right = art.x + art.w - 58;
    const across = right - art.x;
    const each = safe.h / all.length;
    const widest = (texts: readonly string[]): number => Math.max(...texts.map((text) => wide(text)));
    const [name, figure] = [widest(all.map((c) => c.label)), widest(figures)];
    // A name lies in front of its column, or above it if that is as good for the letters. At least a third of the width belongs to the columns.
    const before = Math.min(Math.min(each, 56) * 0.72, (across * 0.64) / (name + figure));
    const over = Math.min(Math.min(each, 116) * 0.3, (across * 0.64) / figure, across / name);
    const above = over > before * 0.9;
    const pitch = Math.min(each, above ? 116 : 56);
    const top = safe.y + (safe.h - pitch * all.length) / 2;
    const size = Math.min(above ? over : before, 21.9 / stage.view.k);
    const from = above ? art.x : art.x + name * size + 14;
    const most = right - from - figure * size - 14;
    all.forEach((c, i) => {
      const e = settle(here * 1.5 - i * 0.06) * (1 - leave(gone * 1.5));
      const row = top + (i + 0.5) * pitch;
      const y = row + (above ? size * 0.6 : 0);
      const away = (1 - e) * stage.hw * 2.4;
      const length = most * (shares[i] ?? 0);
      const thick = above ? (pitch - size * 1.4) * 0.72 : pitch * 0.62;
      const hot = up && stage.spot(`column-${i}`, `${c.label}, ${figures[i] ?? ''}`, art.x + across / 2, row, across, pitch, () => undefined);
      lifts[i] = still ? (hot ? 1 : 0) : follow(lifts[i] ?? 0, hot ? 1 : 0, 9, 1 / 60);
      const z = 6 + (lifts[i] ?? 0) * 16;
      const x = from + away;
      const cap = Math.min(length, thick * 0.2);
      const drums = Math.max(1, Math.round((length - cap) / (thick * 1.5)));
      const part = (length - cap) / drums;
      if (length - cap > 0.5) for (let d = 0; d < drums; d++) paper.rect(x + (d + 0.5) * part, y, part, thick * lerp(1, 0.88, d / Math.max(drums, 5)), { c: d % 2 ? VEIN : LIT, c2: DEEP, pattern: 'ruled', repeat: thick * 0.2, z, off: 0.6, seed: i * 9 + d });
      if (cap > 0.5) paper.rect(x + length - cap / 2, y, cap, thick * 1.24, { c: LIT, z: z + 2, on: z - 2, off: 0.4, seed: i });
      const base = y + size * 0.35;
      stage.write(c.label, above ? x : x - 14, above ? y - thick * 0.62 - size * 0.32 : base, size, { c: INK.white, z: 8, on: 2 }, { align: above ? 'left' : 'right', narrow: true });
      stage.write(figures[i] ?? '', x + length + (length > 0.5 ? 14 : 0), base, size, { c: INK.straw, z: 8, on: 2 }, { narrow: true });
    });
    // Homeless, if the last columns leave somewhere to sit.
    const free = all.every((_, i) => right - from - most * (shares[i] ?? 0) - 14 - wide(figures[i] ?? '') * size > ([200, 140, 140][all.length - 1 - i] ?? 0));
    if (safe.h >= 330 && free) statue.draw(paper, right - 84, safe.y + safe.h - 24 + (1 - settle(here)) * 400, 150, { flip: true, sit: 0.92, near: -2.35, far: -0.3, nod: 0.3, z: 12 });
    if (up) stage.goose(art.x + art.w - 26, safe.y + safe.h + 6 + (1 - settle(here)) * 200, Math.min(84, safe.h * 0.56), { z: 14, on: 2 });
  };

  return {
    draw: (f, { room, here, gone, up }) => {
      const { sound, hh } = stage;
      const p = plan(room);
      if (!p) {
        lying(room, here, gone, up);
        return;
      }
      const { u, x, foot, steps } = p;
      if (up) {
        const before = built;
        // Whoever comes back from a later page finds it standing.
        if (!was) built = gone > 0 || still ? 99 : 0;
        else built = built > 90 ? built + f.dt : f.bt - 0.25;
        if (before < LANDS && built >= LANDS && built < 90) sound.hit('stamp');
        if (before < TILTS && built >= TILTS && built < 90 && Math.abs(p.rest.turn) > 0.02) sound.hit('drop');
      }
      was = up;

      const sink = (1 - settle(here || 1)) * hh * 1.5 + leave(gone * 1.4) * hh * 1.6;
      const y = foot + sink;
      const drift = still ? 0 : wobble(f.t * 0.35, 2) * 9;
      const [upper, lower] = steps;
      const base = p.bottom;
      const whole = long1 * u;
      paper.put(long, p.right - 150 + drift, base - 60 * u + sink, { c: SHADE, z: 3, s: 1.1 * u + 0.1, mirror: true });
      paper.rect(x, y + upper + lower / 2, whole + 8 * u, lower + 8, { c: SHADE, z: 2, off: 1.5 });
      paper.rect(x, y + upper / 2, whole - 34 * u, upper, { c: LIT, z: 4, on: 2, off: 1 });
      p.signs.forEach(({ figure, label, x: aside, low }, i) => {
        const top = y + (low ? upper : 0) + 8;
        if (low) paper.rect(x + (xs[i] ?? 0) * u, y + upper / 2, 5, upper - 4, { c: DEEP, z: 4.6, on: 4 });
        const look = { c: INK.aubergine, z: low ? 2.6 : 4.6, on: low ? 2 : 4 };
        set(stage, figure, x + aside, top + figure.h / 2, { ...look, c: INK.poppy });
        set(stage, label, x + aside, top + figure.h + label.h / 2, look);
      });
      const floor = foot + upper + lower;
      const bank = base - floor;
      const puff = Math.max(0.1, Math.min(bank * 1.28, bank + 22) / 168);
      const [l, r] = [x - whole / 2, x + whole / 2];
      paper.put(long, x + 60 * u + drift, base + sink, { c: VEIN, z: 6, s: puff * 0.96, mirror: true });
      paper.put(long, l + 74 * u - drift, base + sink, { c: LIT, z: 10, s: puff * 0.86 });
      paper.put(round, x + 70 * u - drift * 0.6, base + sink, { c: LIT, z: 12, s: puff * 0.95 });
      paper.put(long, r + drift * 0.5, base + sink, { c: SHADE, z: 14, s: puff * 0.94 });

      shares.forEach((share, i) => column(x + (xs[i] ?? 0) * u, y, share * p.high * u, u, built - i * 0.12, lifts[i] ?? 0, i));
      const r1 = roof(p, y, built);
      gabled(r1, p);
      people(p, r1, built, up);

      if (!up) return;
      all.forEach((c, i) => {
        const cx = x + (xs[i] ?? 0) * u;
        const tallness = Math.max(p.high * u * (shares[i] ?? 0), 50 * u);
        const said = `${c.label}, ${figures[i] ?? ''}`;
        const hot = stage.spot(`column-${i}`, said, cx, y + (upper + lower - tallness) / 2, gap * u * 0.94, tallness + upper + lower, () => undefined);
        lifts[i] = still ? (hot ? 1 : 0) : follow(lifts[i] ?? 0, hot ? 1 : 0, 9, f.dt);
        if (hot) stage.slip(said, cx, y - tallness, { width: 280, side: 'above' });
      });
    },
  };
};
