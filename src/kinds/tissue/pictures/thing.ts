import { type Outline, areaOf, boundsOf, disc, move, pts } from '../../../cut.js';
import type { InkName } from '../../../ink.js';
import { type Point, TAU } from '../../../math.js';
import { type Thing, Things } from '../../../things/things.js';
import { type Bit, type Drawn, HIGH, type Live, type Snip, WIDE, loose } from '../cuts.js';
import { apart } from '../sheets.js';

/** Any thing at all, standing in the light like a monument to itself. Its parts are dealt out over some of the sheets, and what is around it over the others. */

const FOOT: Point = [400, 858];
const ROOM = [610, 590] as const;
/** White between two parts that touch, as if each had been cut a little too small. */
const SEAM = 3.5;
/** How far two halves of the same part lie over each other. */
const OVER = 11;

/** What the other half of a part is cut from when it has to be shared by two sheets. */
const KIN: Readonly<Record<InkName, readonly InkName[]>> = {
  aubergine: ['lilac', 'petrol'], night: ['cornflower', 'lilac'], beetroot: ['raspberry', 'poppy'], raspberry: ['poppy', 'pink'], poppy: ['raspberry', 'marigold'], marigold: ['poppy', 'straw'],
  straw: ['marigold', 'mint'], bottle: ['leaf', 'mint'], leaf: ['bottle', 'mint'], mint: ['leaf', 'sky'], petrol: ['cornflower', 'sky'], cornflower: ['lilac', 'sky'],
  sky: ['cornflower', 'lilac'], pink: ['raspberry', 'lilac'], tissue: ['pink', 'raspberry'], lilac: ['cornflower', 'pink'], snow: ['sky', 'lilac'], white: ['sky', 'lilac'],
};
const SPARE = ['raspberry', 'leaf', 'cornflower', 'marigold', 'lilac', 'petrol', 'pink', 'mint', 'sky', 'straw', 'poppy', 'bottle'] as const satisfies readonly InkName[];

/** Some parts of the thing that share a sheet. */
interface Group {
  readonly ink: InkName;
  /** Which parts, counted from the back. */
  readonly parts: readonly number[];
  readonly area: number;
  /** What is left out, if another sheet has it. */
  readonly without: readonly Outline[];
}

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);

/** Parts by colour, the largest first. White is no colour here, because where nothing lies it is white anyway. */
const grouped = (thing: Thing, cuts: readonly (readonly Outline[])[]): Group[] => {
  const areas = cuts.map((c) => sum(c.map(areaOf)));
  const pale = (ink: InkName): boolean => ink === 'white' || ink === 'snow';
  const inks = Things.drawing(thing).parts.map((p) => p.ink);
  const white = sum(areas.filter((_, i) => pale(inks[i] ?? 'white')));
  // Unless there is so much of it that hardly anything would be left.
  const drawn = white > sum(areas) / 2 ? inks.map((ink) => (pale(ink) ? 'sky' : ink)) : inks;
  return [...new Set(drawn.filter((ink) => !pale(ink)))].map((ink): Group => {
    const parts = drawn.flatMap((other, i) => (other === ink ? [i] : []));
    return { ink, parts, area: sum(parts.map((i) => areas[i] ?? 0)), without: [] };
  }).sort((a, b) => b.area - a.area);
};

const fresh = (wanted: readonly InkName[], used: readonly InkName[]): InkName => {
  const all = [...wanted, ...SPARE];
  return all.find((ink) => used.every((u) => apart(u, ink) > 0.26)) ?? all.find((ink) => !used.includes(ink)) ?? 'raspberry';
};

/** The smallest joins the colour that is closest to it. */
const joined = (groups: readonly Group[]): Group[] => {
  const out = groups.slice(0, -1);
  const small = groups[groups.length - 1];
  const host = out.reduce<Group | undefined>((a, g) => (small && (!a || apart(g.ink, small.ink) < apart(a.ink, small.ink)) ? g : a), undefined);
  return out.map((g) => (small && g === host ? { ...g, parts: [...g.parts, ...small.parts].sort((x, y) => x - y), area: g.area + small.area } : g));
};

/** Cut in two that lie over each other a little: down the middle first, then across, never quite straight. */
const halved = (group: Group, used: readonly InkName[], cuts: readonly (readonly Outline[])[]): Group[] => {
  const { x, y, w, h } = boundsOf(group.parts.flatMap((i) => cuts[i] ?? []));
  const [mx, my] = [x + w / 2, y + h / 2];
  const beyond = (way: 1 | -1): Outline => (group.without.length
    ? [[-WIDE, my + way * OVER + 60], [WIDE, my + way * OVER - 60], [WIDE, way * HIGH * 2], [-WIDE, way * HIGH * 2]]
    : [[mx + way * OVER + h * 0.12, y - 50], [mx + way * OVER - h * 0.12, y + h + 50], [way * WIDE * 2, y + h + 50], [way * WIDE * 2, y - 50]]);
  const half = (way: 1 | -1, ink: InkName): Group => ({ ...group, ink, area: group.area / 2, without: [...group.without, beyond(way)] });
  return [half(1, group.ink), half(-1, fresh(KIN[group.ink], used))];
};

/** Between `least` and `most` groups, none of them so large that it gives the thing away. */
const shared = (groups: readonly Group[], least: number, most: number, cuts: readonly (readonly Outline[])[]): readonly Group[] => {
  const all = sum(groups.map((g) => g.area));
  let out = [...groups];
  while (out.length > most) out = joined(out);
  for (let turn = 0; turn < 8; turn++) {
    out.sort((a, b) => b.area - a.area);
    const [large] = out;
    if (!large || (out.length >= least && large.area < all * 0.6)) break;
    if (out.length === most) {
      out = joined(out);
      continue;
    }
    out.splice(0, 1, ...halved(large, out.map((g) => g.ink), cuts));
  }
  return out;
};

const GROUND = pts('0,742 130,736 300,744 470,734 640,742 800,732 800,1000 0,1000');
const RUNNER = Array.from({ length: 11 }, (_, i): Outline => move(pts('0,-17 13,0 0,17 -13,0'), 40 + i * 72, 952 + (i % 2) * 3));
const LIGHT: Point = [400, 452];
const wedges = (from: number): readonly Outline[] => Array.from({ length: 9 }, (_, i): Outline => {
  const a = ((i * 2 + from) / 18) * TAU + 0.06;
  const point = (r: number, by: number): Point => [LIGHT[0] + Math.cos(a + by) * r, LIGHT[1] + Math.sin(a + by) * r];
  return [point(200, -0.075), point(980, -0.15), point(980, 0.15), point(200, 0.075)];
});
const FLAGS = Array.from({ length: 9 }, (_, i): Point => [44 + i * 89, 46 + Math.sin((i / 8) * Math.PI) * 74]);
const BUNTING: readonly Outline[] = [
  ...FLAGS.map(([x, y], i): Outline => move(pts('-34,0 34,1 3,72'), x, y, 1, (4 - i) * 0.035)),
  [[-10, 14], ...FLAGS.map(([x, y]) => [x, y - 3] as const), [810, 14], [810, 20], ...FLAGS.map(([x, y]) => [x, y + 4] as const).reverse(), [-10, 20]],
];

/** What is around it, in the order in which it is missed. */
const AROUND: readonly { readonly inks: readonly InkName[]; readonly once: readonly Snip[] }[] = [
  { inks: ['marigold', 'pink', 'straw', 'sky'], once: [{ add: [move(disc(262, 23, 0.012, 6), LIGHT[0], LIGHT[1])] }] },
  { inks: ['mint', 'lilac', 'leaf', 'sky', 'straw', 'petrol'], once: [{ add: [GROUND], out: RUNNER }] },
  { inks: ['sky', 'pink', 'lilac', 'mint'], once: [{ add: wedges(0) }, { out: [move(GROUND, 0, 12)] }] },
  { inks: ['poppy', 'raspberry', 'cornflower', 'leaf'], once: [{ add: BUNTING }] },
  { inks: ['pink', 'lilac', 'straw', 'sky'], once: [{ add: wedges(1) }, { out: [move(GROUND, 0, 12)] }] },
];

export const drawnThing = (thing: Thing, sheets: number): Drawn => {
  const raw = Things.outlines(thing);
  const b = boundsOf(raw.flat());
  const k = Math.min(ROOM[0] / b.w, ROOM[1] / b.h);
  // Measured from the middle of its foot.
  const cuts = raw.map((part) => part.map((o) => move(o, -(b.x + b.w / 2) * k, -(b.y + b.h) * k, k)));
  const colours = grouped(thing, cuts);
  const most = sheets - (sheets === 3 ? 1 : sheets < 6 ? 2 : 3);
  const groups = shared(colours, Math.max(2, sheets - AROUND.length), most, cuts);
  const around = AROUND.slice(0, sheets - groups.length);

  const used = groups.map((g) => g.ink);
  const scenery = around.map(({ inks, once }) => {
    const ink = fresh(inks, used);
    used.push(ink);
    return { ink, once };
  });
  // A part, something from around it, the next part, and so on, so that the thing is not all on the first sheets.
  const deck = [...groups.map((group, i) => ({ at: i * 2, ink: group.ink, group })), ...scenery.map((s, i) => ({ at: i * 2 + 1, ...s }))].sort((a, c) => a.at - c.at);
  const rankOf = (ink: InkName): number => deck.findIndex((d) => d.ink === ink);

  const snips = (group: Group): readonly Snip[] => {
    const own = Things.drawing(thing).parts;
    const first = own[group.parts[0] ?? 0]?.ink;
    return [
      ...cuts.map((part, i): Snip => (group.parts.includes(i) ? { add: part, even: true, gap: own[i]?.ink === first ? 0 : SEAM * 1.6 } : { out: part, even: true, wide: SEAM })),
      { out: group.without },
    ];
  };
  const inPlace = cuts.map((part): Snip => ({ out: part.map((o) => move(o, FOOT[0], FOOT[1])), even: true, wide: SEAM }));

  return {
    inks: deck.map((d) => d.ink),
    draw: (atlas) => {
      /** Whoever touches it makes it hop, and it leaves a hole where it stood. */
      const hop = ({ t, touched }: Live): readonly [number, number] => {
        const u = Math.floor(touched * 12) / 12 / 1.1;
        if (t <= 0 || u >= 1) return [0, 0];
        const each = (u * 2) % 1;
        return [Math.sin(each * Math.PI) * (u < 0.5 ? 74 : 30), Math.sin(u * TAU * 1.5) * 0.06 * (1 - u)];
      };
      const bits: Bit[] = [
        ...scenery.map(({ ink, once }): Bit => ({ rank: rankOf(ink), once: [...once, ...inPlace] })),
        // With no sheet for the ground, it lies on the one with the light.
        ...(scenery.length === 1 ? [{ rank: rankOf(scenery[0]?.ink ?? 'marigold'), once: [...(AROUND[1]?.once ?? []), ...inPlace] }] : []),
        ...groups.map((group): Bit => {
          const own = snips(group);
          const { w, h } = boundsOf(own.flatMap((s) => s.add ?? []));
          const shape = loose(atlas, own, Math.max(60, Math.max(w, h) * 0.6));
          return { rank: rankOf(group.ink), live: (f) => { const [up, r] = hop(f); f.put(shape, FOOT[0], FOOT[1] - up, { r }); } };
        }),
      ];
      return {
        bits,
        goose: (t) => ({ x: 142, y: 966, size: 214, how: { pose: 'stand', z: 4, flip: Math.floor(t / 4.3) % 3 !== 1 } }),
        light: (t) => [{ x: LIGHT[0], y: LIGHT[1], r: 420, ink: 'straw', a: 0.16 + Math.sin(t * 0.7) * 0.05 }],
      };
    },
  };
};
