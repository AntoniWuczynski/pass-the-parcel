import { clamp, hash, rng } from '../../math.js';
import type { Flat } from './flats.js';
import type { Spot } from './scenery.js';

/** Blocking: who stands where. The parcel only says which row, in which order and how large, and everything else is worked out here for the width there is. */

/** 0 at the back, 1 in the middle, 2 in front. */
export type Row = number;
type Moves = 'still' | 'float' | 'hop' | 'sway';
export type Deed = 'stand' | 'walk' | 'wave' | 'push' | 'dance' | 'sleep';
export type Where = 'left' | 'middle' | 'right';

export interface Piece {
  readonly flat: Flat;
  readonly row: Row;
  readonly size: number;
  readonly n: number;
  readonly moves: Moves;
  readonly says?: string | undefined;
}

export interface Actor {
  readonly name: 'person' | 'donkey';
  readonly where: Where;
  readonly does: Deed;
  readonly says?: string | undefined;
}

interface Copy {
  readonly piece: Piece;
  readonly x: number;
  readonly y: number;
  readonly s: number;
  readonly r: number;
  readonly mirror: boolean;
}

/** Somebody or something in its place. Feet at (x, y), the front edge of the stage is y = 0 and its middle x = 0. */
export interface Place {
  readonly who: Piece | Actor | readonly Copy[];
  readonly row: Row;
  readonly x: number;
  readonly y: number;
  /** Scale of a piece, or the full height of an actor. */
  readonly s: number;
  readonly w: number;
  readonly h: number;
  /** Which side it comes in from. */
  readonly side: -1 | 1;
  /** Looks to the left. Only actors care. */
  readonly flip: boolean;
  /** Which string it hangs on with others, and for the first one on it how far down that goes. Without one it has two of its own. */
  readonly string?: { readonly no: number; readonly down: number | null };
  /** Whatever this one is pushing, and will go along with. */
  readonly pushes?: Piece;
}

/** Everybody who is in one scene. */
export interface Troupe {
  readonly pieces: readonly Piece[];
  readonly actors: readonly Actor[];
}

interface Block {
  readonly who: Place['who'];
  readonly w: number;
  readonly h: number;
  readonly s: number;
}

const ROWS = [
  /** `y` is where they stand, `k` how much smaller they are back there, `tall` the most one of them may measure, `crowd` a whole crowd, `spare` what the wings hide. */
  { y: -206, k: 0.8, tall: 300, crowd: 215, spare: 72 },
  { y: -112, k: 0.94, tall: 385, crowd: 235, spare: 64 },
  { y: -40, k: 1.02, tall: 200, crowd: 118, spare: 52 },
] as const;
/** A normal thing is 140 units high in the middle row, or a little less wide than that. A normal grown-up is as tall as the person. */
const sizeOf = ({ flat, size }: Piece): number => size * (flat.human ? 1.14 : 0.745);
const MANY = 12;

export const isActor = (who: Place['who']): who is Actor => 'name' in who;
export const isCrowd = (who: Place['who']): who is readonly Copy[] => Array.isArray(who);

const sum = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0);

/** Side by side in the middle of the row. `gaps` is how far apart they would like to be, and if there is no room for that they overlap. */
const spread = (widths: readonly number[], room: number, gaps: (i: number) => number): readonly number[] => {
  const between = widths.slice(1).map((_, i) => gaps(i));
  const free = room - sum(widths);
  const wanted = sum(between);
  const all = between.map((g) => (free < 0 ? free / between.length : g * Math.min(1, free / Math.max(1, wanted))));
  let x = -(sum(widths) + sum(all)) / 2;
  return widths.map((w, i) => {
    const middle = x + w / 2;
    x += w + (all[i] ?? 0);
    return middle;
  });
};

const GRID = 60;
/** The cheapest places along the row for these widths, without changing their order. */
const thread = (widths: readonly number[], room: number, cost: (i: number, x: number) => number): readonly number[] => {
  const squeeze = Math.min(1, room / Math.max(1, sum(widths))) * 0.94;
  const at = (g: number): number => (g / GRID - 0.5) * room;
  let before: readonly number[] = [];
  const from: number[][] = [];
  widths.forEach((w, i) => {
    const need = i ? ((w + (widths[i - 1] ?? 0)) / 2) * squeeze : 0;
    const steps: number[] = [];
    before = Array.from({ length: GRID + 1 }, (_, g) => {
      const x = at(g);
      let [least, best] = [i ? Infinity : 0, 0];
      for (let h = 0; i && at(h) <= x - need; h++) if ((before[h] ?? Infinity) < least) [least, best] = [before[h] ?? Infinity, h];
      steps.push(best);
      return least + cost(i, x) + Math.max(0, Math.abs(x) + w / 2 - room / 2) * 0.2;
    });
    from.push(steps);
  });
  let g = before.reduce((best, c, i) => (c < (before[best] ?? Infinity) ? i : best), 0);
  return widths.map((_, i) => i).reverse().map((i) => {
    const x = at(g);
    g = from[i]?.[g] ?? 0;
    return x;
  }).reverse();
};

/** How large the last rank of a crowd is next to the first. The more there are, the further back they reach. */
const depth = (n: number): number => clamp(1 - Math.log(Math.max(1, n / 40)) * 0.24, 0.34, 1);

/** A crowd stands in ranks, the back ones higher up, further away and half a place along, with the small ones in front. As large as this many can be in that much room, and nobody hides anybody. */
const crowd = (pieces: readonly Piece[], room: number, { k, crowd: usual }: (typeof ROWS)[number], seed: number): Block => {
  const random = rng(seed + 7);
  const scale = (p: Piece): number => sizeOf(p) * k;
  const tall = Math.max(...pieces.map((p) => p.flat.h * scale(p)));
  // Quarters of the tallest, so that all who are about as tall as each other stay mixed.
  const everyone = pieces.flatMap((p) => Array.from({ length: p.n }, () => p)).map((p) => [Math.round((p.flat.h * scale(p) * 4) / tall) + random(), p] as const).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
  const n = everyone.length;
  const high = usual * (1 + clamp((n - 80) / 400) * 0.35);
  const wide = sum(everyone.map((p) => p.flat.w * scale(p))) / n;
  const [beside, above] = [0.62, 0.4];
  /** The size of every rank next to the first one, how many the first one holds, and how large that makes everybody. */
  const layout = (ranks: number): { readonly far: readonly number[]; readonly first: number; readonly f: number } => {
    const far = Array.from({ length: ranks }, (_, r) => depth(n) ** (r / Math.max(1, ranks - 1)));
    const first = Math.ceil(n / sum(far.map((q) => 1 / q)));
    return { far, first, f: Math.min(1, room / (wide * ((first - 1) * beside + 1)), high / (tall * (sum(far.slice(0, -1)) * above + (far.at(-1) ?? 1)))) };
  };
  const { far, first, f } = Array.from({ length: 24 }, (_, i) => layout(i + 1)).reduce((a, b) => (b.f > a.f + 0.001 ? b : a));
  const whole = first > 1 ? Math.min(1.04 * wide * f * (first - 1) + wide * f, room) : wide * f;
  const copies: Copy[] = [];
  let left = n;
  far.map((q, rank) => ({ q, rank, up: tall * f * above * sum(far.slice(0, rank)), share: 1 / q / sum(far.slice(0, rank + 1).map((o) => 1 / o)) })).reverse().forEach(({ q, rank, up, share }) => {
    const here = Math.round(left * share);
    const step = here > 1 ? Math.min(1.04 * wide * f * q, (whole - wide * f * q) / (here - 0.5)) : 0;
    for (let i = 0; i < here; i++) {
      const piece = everyone[left - 1 - i];
      if (!piece) continue;
      const seat = left * 13 + i;
      copies.push({
        piece, x: (i - (here - 1) / 2 + (rank % 2 ? 0.25 : -0.25)) * step + (hash(seat, 1) - 0.5) * step * 0.16, y: -up + (hash(seat, 2) - 0.5) * 3 * q,
        s: scale(piece) * f * q * (0.95 + hash(seat, 3) * 0.1), r: (hash(seat, 4) - 0.5) * 0.08, mirror: hash(seat, 5) > 0.5,
      });
    }
    left -= here;
  });
  return { who: copies, w: whole, h: tall * f * (sum(far.slice(0, -1)) * above + (far.at(-1) ?? 1)), s: 1 };
};

const natural = (p: Piece, f: number): Block => {
  const { k, tall } = ROWS[p.row] ?? ROWS[1];
  const s = Math.min(sizeOf(p) * k * f, tall / (p.flat.human ? 200 : p.flat.h));
  return { who: p, w: p.flat.w * s, h: p.flat.h * s, s };
};
const FIGURE = { person: { high: 205, wide: 104 }, donkey: { high: 176, wide: 176 } } as const;
const actor = (a: Actor, f: number): Block => {
  const { high, wide } = FIGURE[a.name];
  const flat = a.name === 'person' && a.does === 'sleep';
  return { who: a, w: (flat ? high : wide) * f, h: (flat ? wide * 0.7 : high) * f, s: high * f };
};

/** A part of the picture that is taken. The heavier it weighs, the less it likes to be hidden or to hide something. */
interface InTheWay {
  readonly x0: number;
  readonly x1: number;
  readonly top: number;
  readonly foot: number;
  readonly weight: number;
  /** Whether it is the one that would be hidden. */
  readonly behind: boolean;
}

/** How much of whatever is behind gets hidden. */
const covered = (x: number, foot: number, w: number, h: number, o: InTheWay): number => {
  const wide = Math.min(x + w / 2, o.x1) - Math.max(x - w / 2, o.x0);
  const high = Math.min(foot, o.foot) - Math.max(foot - h, o.top);
  return wide <= 0 || high <= 0 ? 0 : ((wide * high) / (o.behind ? (o.x1 - o.x0) * (o.foot - o.top) : w * h)) * o.weight;
};

/** The most that people and the two regulars may grow where there is room. */
const GROWN = 1.12;

/** One row, from left to right in the order of the parcel. `grown` is what everybody in the middle row has grown by, and in no other row are people taller than that. */
const lineUp = ({ pieces, actors }: Troupe, row: Row, wide: number, others: readonly InTheWay[], grown = GROWN): readonly Place[] => {
  const place = ROWS[row] ?? ROWS[1];
  const room = wide - place.spare * 2;
  const own = pieces.filter((p) => p.row === row && p.moves !== 'float');
  const most = sum(own.map((p) => p.n)) > 15 ? 4 : MANY;
  const mass = own.filter((p) => p.n >= most);
  const here = row === 1 ? actors : [];
  const singles = own.filter((p) => p.n < most);
  const middle = here.filter((a) => a.where === 'middle');
  // Whoever pushes has to stand next to what is being pushed.
  const heavy = singles.reduce<Piece | null>((a, b) => (!a || b.flat.w * b.size > a.flat.w * a.size ? b : a), null);
  const line = own.flatMap((p): readonly (Piece | Actor | 'crowd')[] => {
    const by = here.filter((a) => a.does === 'push' && p === heavy);
    const one = p.n >= most ? (p === mass[0] ? ['crowd' as const] : []) : Array.from({ length: p.n }, () => p);
    return [...by.filter((a) => a.where !== 'right'), ...one, ...by.filter((a) => a.where === 'right')];
  });
  const loose = here.filter((a) => !line.includes(a));
  const half = Math.ceil(line.length / 2);
  const all = [...loose.filter((a) => a.where === 'left'), ...line.slice(0, half), ...middle.filter((a) => loose.includes(a)), ...line.slice(half), ...loose.filter((a) => a.where === 'right')];
  if (!all.length) return [];

  const sized = (f: number): readonly (Block | null)[] => all.map((who) => (who === 'crowd' ? null : isActor(who) ? actor(who, clamp(f, 0.7, GROWN)) : natural(who, who.flat.human ? Math.min(f, (grown * ROWS[1].k) / place.k) : f)));
  const taken = (blocks: readonly (Block | null)[]): number => sum(blocks.map((b) => (b ? b.w + 16 : 0)));
  const share = room * (mass.length ? clamp(0.56 - sum(mass.map((p) => p.n)) / 900, 0.3, 0.5) : 1);
  // If they cannot stand side by side they line up as for a photograph, every other one a step back and half hidden.
  const pushing = heavy !== null && here.some((a) => a.does === 'push');
  const files = !mass.length && !pushing && all.length > 3 && taken(sized(1)) > share * 1.3 ? 2 : 1;
  // One thing alone may be larger than it would be in company.
  const company = mass.length > 0 || files > 1 || row === 2 || pieces.some((p) => p.row < row && p.n >= MANY);
  const f = clamp((share * (files > 1 ? 1.5 : 1)) / taken(sized(1)), 0.42, company ? 1 : all.length > 2 ? 1.12 : 1.4);
  const some = sized(f);
  const blocks = some.map((b) => b ?? crowd(mass, Math.max(room * 0.46, room - taken(some)), place, row));
  const widths = blocks.map((b) => b.w);
  // Somebody at the side stands apart, and somebody who is all alone there does so as well.
  const aside = (i: number): Where | undefined => {
    const who = all[i];
    return who !== 'crowd' && who && isActor(who) && loose.includes(who) ? who.where : undefined;
  };
  const even = spread(widths, room, (i) => (aside(i) === 'left' || aside(i + 1) === 'right' ? room * 0.3 : row === 1 ? 26 + room * 0.04 : 120));
  const lonely = all.every((_, i) => aside(i) === 'left') ? -0.24 : all.every((_, i) => aside(i) === 'right') ? 0.24 : 0;
  const xs = mass.length || row === 1 ? even.map((x) => x + lonely * room) : thread(widths, room, (i, x) => sum(others.map((o) => covered(x, place.y, widths[i] ?? 1, blocks[i]?.h ?? 1, o))) * 2 + (Math.abs(x - (even[i] ?? 0)) / room) * 0.5);
  const back = files > 1 ? (row === 2 ? 26 : 44) : 0;
  return blocks.map(({ who, w, h, s }, i): Place => {
    const x = xs[i] ?? 0;
    const before = all.indexOf(heavy ?? 'crowd') > i;
    const pushes = !isCrowd(who) && isActor(who) && who.does === 'push' && heavy ? { pushes: heavy } : null;
    const flip = isCrowd(who) || !isActor(who) ? false : pushes ? !before : x > 8;
    // Shoulder to the wheel.
    const shove = pushes ? (before ? 1 : -1) * w * 0.2 : 0;
    return { ...pushes, who, row, x: x + shove, y: place.y + (isCrowd(who) ? 0 : back ? (i % 2 ? -back : 8) : (i % 2) * 9 - 4), s, w, h, side: x < 0 || (x === 0 && i % 2) ? -1 : 1, flip };
  }).sort((a, b) => (back ? a.y - b.y : Number(!!a.pushes) - Number(!!b.pushes)));
};

/** Whatever floats hangs above the others, where it hides the least. If there is a lot of it, several hang below each other on one string. */
const hang = ({ pieces }: Troupe, wide: number, others: readonly InTheWay[]): readonly Place[] => {
  const own = pieces.filter((p) => p.moves === 'float').flatMap((p) => Array.from({ length: p.n }, () => p));
  if (!own.length) return [];
  const room = wide - 110;
  /** From just under the curtain down to the heads of the others. */
  const deep = 548 - clamp(Math.max(...others.map((o) => -o.top), 0) * 0.86, 170, 290);
  interface Hung { readonly who: Piece; readonly s: number; readonly w: number; readonly h: number }
  /** All the strings with what is on them, if there are at most that many on each. */
  const tie = (rows: number): readonly (readonly Hung[])[] => {
    const size = (f: number): readonly (readonly Hung[])[] => Array.from({ length: Math.ceil(own.length / rows) }, (_, c) => own.slice(c * rows, (c + 1) * rows).map((p) => {
      const s = Math.min(sizeOf(p) * (0.72 + p.row * 0.12) * f, Math.min(235, (deep / (rows + (rows > 1 ? 0.4 : 0))) * (rows > 1 ? 0.8 : 1)) / p.flat.h);
      return { who: p, w: p.flat.w * s, h: p.flat.h * s, s };
    }));
    const across = (strings: readonly (readonly Hung[])[]): number => sum(strings.map((all) => Math.max(...all.map((b) => b.w)) * 1.12 + 3));
    return size(clamp((room * 0.94) / across(size(1)), 0.05, 1.15));
  };
  const large = (strings: readonly (readonly Hung[])[]): number => sum(strings.flat().map((b) => b.s));
  const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].reduce((a, b) => (large(tie(b)) > large(tie(a)) * 1.04 ? b : a));
  const strings = tie(rows);
  const widths = strings.map((all) => Math.max(...all.map((b) => b.w)));
  const pitch = deep / (rows + (rows > 1 ? 0.4 : 0));
  /** How far down each string begins. Neighbours are never level. */
  const start = strings.map((_, i) => -548 + (own.length === 1 ? 66 : rows > 1 ? 14 + (i % 2) * pitch * 0.4 : 12 + hash(i * 7, 9) * 50));
  const even = spread(widths, room, () => 150);
  const xs = strings.length > 12 ? even : thread(widths, room, (i, x) => sum(others.map((o) => covered(x, (start[i] ?? 0) + (strings[i]?.length ?? 1) * pitch, widths[i] ?? 1, (strings[i]?.length ?? 1) * pitch, o))) * 2 + (Math.abs(x - (even[i] ?? 0)) / room) * 1.2);
  return strings.flatMap((all, no) => all.map(({ who, w, h, s }, i): Place => {
    const x = xs[no] ?? 0;
    const at = (n: number): number => (start[no] ?? 0) + (n + 0.5) * pitch;
    return { who, row: who.row, x, y: rows > 1 ? at(i) + h / 2 : (start[no] ?? 0) + h, s, w, h, side: x < 0 ? -1 : 1, flip: false, ...(rows > 1 && { string: { no, down: i ? null : at(all.length - 1) } }) };
  }));
};

/** The box of the prompter, right in the middle of the edge. */
const PROMPTER: InTheWay = { x0: -78, x1: 78, top: -60, foot: 0, weight: 1.6, behind: true };

/** Puts everybody in their places on a stage this wide. The middle row comes first, and the others keep out of its way and away from whatever there is to be found. */
export const block = (troupe: Troupe, wide: number, { x, y, w, h }: Spot): readonly Place[] => {
  const hole: InTheWay = { x0: x - w / 2, x1: x + w / 2, top: y - h / 2, foot: y + h / 2, weight: 0.8, behind: true };
  const solid = (places: readonly Place[], much: number, behind: boolean, grow = 0): readonly InTheWay[] => places.map((p) => ({
    x0: p.x - p.w / 2 - grow, x1: p.x + p.w / 2 + grow, top: p.y - p.h, foot: p.y + grow * 2, weight: much * (!isCrowd(p.who) && isActor(p.who) ? 1.7 : 1), behind,
  }));
  const middle = lineUp(troupe, 1, wide, []);
  const above = hang(troupe, wide, solid(middle, 1, false));
  const grown = Math.min(GROWN, ...middle.flatMap(({ who, s }) => (isCrowd(who) ? [] : isActor(who) ? s / FIGURE[who.name].high : who.flat.human ? s / natural(who, 1).s : [])));
  return [...lineUp(troupe, 0, wide, [...solid(middle, 1, false), ...solid(above, 0.7, false), hole], grown), ...middle, ...lineUp(troupe, 2, wide, [...solid(middle, 1, true, 20), PROMPTER, hole], grown), ...above];
};
