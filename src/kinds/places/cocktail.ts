import { cut, disc, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { type RGB, clamp, hash, lerp, mix3, wobble } from '../../math.js';
import { FOCAL, type Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';

interface Umbrella {
  readonly a: number;
  readonly far: number;
  readonly s: number;
  readonly silk: number;
  readonly ring: number;
  readonly delay: number;
}

const SILKS: readonly (readonly [silk: RGB, print: RGB])[] = [
  [INK.raspberry, INK.white], [INK.white, INK.bottle], [INK.poppy, INK.straw], [INK.pink, INK.raspberry], [INK.straw, INK.beetroot],
];

/** The outermost fan reaches this far from the drink, and leans this far to either side. */
const FAR = 392;
const LEAN = 1.3;
const NEAR = 128;
/** A canopy is this wide at size 1. */
const CANOPY = 104;

/** Fans of umbrellas, one behind the other, as large as so many can be. */
const arrange = (n: number): readonly Umbrella[] => {
  const rings = (s: number): readonly { readonly far: number; readonly holds: number }[] =>
    Array.from({ length: 1 + Math.floor((FAR - NEAR) / (76 * s)) }, (_, i) => FAR - i * 76 * s).map((far) => ({ far, holds: 1 + Math.floor((2 * LEAN * far) / (CANOPY * s * 0.76)) }));
  const room = (s: number): number => rings(s).reduce((sum, r) => sum + r.holds, 0);
  let size = 1.75;
  while (room(size) < n && size > 0.5) size -= 0.02;
  // No more fans than it takes.
  const all = rings(size);
  let used = 1;
  while (all.slice(0, used).reduce((sum, r) => sum + r.holds, 0) < n) used++;
  const fans = all.slice(0, used);
  const holds = fans.reduce((sum, r) => sum + r.holds, 0);
  let given = 0;
  let share = 0;
  return fans.flatMap(({ far, holds: here }, ring) => {
    share += here;
    const count = Math.round((n * share) / holds) - given;
    given += count;
    const reach = Math.min(LEAN, ((count - 1) / 2) * 0.42);
    return Array.from({ length: count }, (_, i): Umbrella => {
      const k = count > 1 ? i / (count - 1) - 0.5 : 0;
      // A single one leans to the side, the way they do.
      const a = n === 1 ? 0.3 : k * 2 * reach;
      return { a: a + (hash(i, ring) - 0.5) * 0.03, far: far * (n < 3 ? 0.86 : 1) * (1 + (hash(i, ring + 9) - 0.5) * 0.03), s: size * (1 - ring * 0.035), silk: used > 1 ? ring : i, ring: used - ring, delay: Math.abs(k) * 0.5 + ring * 0.06 };
    });
  });
};

/** One drink with a paper umbrella for each of so many. Middle of the rim at (0, 0), foot 341 below. */
export class Cocktail {
  private readonly glass: Shape;
  private readonly drink: Shape;
  private readonly shine: Shape;
  private readonly foot: Shape;
  private readonly canopy: Shape;
  private readonly panels: Shape;
  private readonly cherry: Shape;
  private readonly slice: Shape;
  private readonly flesh: Shape;
  private readonly umbrellas: readonly Umbrella[];
  /** How far the umbrellas reach to either side and above the rim. */
  readonly wide: number;
  readonly high: number;

  constructor(atlas: Atlas, n: number) {
    const poly = (list: string, res: number): Shape => cut(atlas, [pts(list)], res);
    this.umbrellas = n ? arrange(n) : [];
    const spread = Math.max(0, ...this.umbrellas.map((u) => Math.abs(Math.sin(u.a)) * u.far + 56 * u.s));
    this.wide = Math.max(172, spread);
    this.high = Math.max(150, ...this.umbrellas.map((u) => Math.cos(u.a) * u.far + 46 * u.s - 60));
    const crisp = Math.max(1, ...this.umbrellas.map((u) => u.s)) * 110;
    this.glass = poly('-172,-4 170,0 14,158 11,308 -10,308 -12,158', 260);
    this.drink = poly('-146,24 146,27 6,146 -6,146', 200);
    this.shine = poly('-128,34 -98,34 -28,112 -40,112', 90);
    this.foot = poly('-14,300 15,300 104,326 92,340 -96,341 -106,328', 150);
    this.canopy = poly('0,-46 4,-38 24,-28 42,-10 52,8 44,5 33,14 22,10 11,17 0,12 -11,17 -22,10 -33,14 -44,5 -52,8 -42,-10 -24,-28 -4,-38', crisp);
    this.panels = cut(atlas, [pts('0,-42 24,-28 33,14 22,10 11,17'), pts('0,-42 -24,-28 -33,14 -22,10 -11,17')], crisp * 0.8);
    this.cherry = cut(atlas, [disc(20, 9, 0.05, 3)], 60);
    this.slice = cut(atlas, [disc(62, 14, 0.02, 6)], 110);
    this.flesh = cut(atlas, Array.from({ length: 7 }, (_, i) => {
      const [a, b] = [(i / 7) * Math.PI * 2 + 0.08, ((i + 1) / 7) * Math.PI * 2 - 0.08];
      return [[Math.cos((a + b) / 2) * 9, Math.sin((a + b) / 2) * 9], [Math.cos(a) * 48, Math.sin(a) * 48], [Math.cos(b) * 48, Math.sin(b) * 48]] as const;
    }), 100);
  }

  /** Whether an umbrella covers something above and to the left of (x, y). */
  hides(x: number, y: number): boolean {
    return this.umbrellas.some(({ a, far, s }) => Math.hypot(Math.max(0, Math.sin(a) * far - x), Math.max(0, 60 - Math.cos(a) * far - y)) < 58 * s);
  }

  /** `open` tells how far each umbrella is up, given how late in the wave it comes. `zoom` is pixels per unit, and `full` how much there is in the glass. */
  draw(paper: Paper, x: number, y: number, k: number, zoom: number, t: number, lift: number, full: number, open: (delay: number) => number): void {
    paper.push(x, y, 0, k);
    if (this.umbrellas.length < 9) {
      paper.push(-112, -34, -0.3 + wobble(t * 0.5, 5) * 0.015);
      paper.put(this.slice, 0, 0, { c: INK.marigold, z: 9 });
      paper.put(this.slice, 0, 0, { c: mix3(INK.straw, INK.white, 0.5), z: 9.6, on: 9, s: 0.86, shade: 0.4 });
      paper.put(this.flesh, 0, 0, { c: INK.marigold, z: 10, on: 9.6, shade: 0.4 });
      paper.pop();
    }
    if (!this.umbrellas.length) {
      paper.rect(66, -70, 17, 250, { c: INK.white, c2: INK.raspberry, pattern: 'stripes', repeat: 30, z: 12, r: 0.38, off: 1 });
      paper.rect(146, -196, 17, 90, { c: INK.white, c2: INK.raspberry, pattern: 'stripes', repeat: 30, z: 13, r: 1.2, off: 1 });
    }
    for (const u of this.umbrellas) {
      const o = open(u.delay);
      const [silk, print] = SILKS[u.silk % SILKS.length] ?? [INK.raspberry, INK.white];
      const far = u.far * lerp(0.7, 1, o);
      const z = 10 + (5 - u.ring) * 3 + lift * 14;
      paper.push(0, 60, u.a + wobble(t * 0.8, u.ring + u.a * 2) * 0.012);
      paper.rect(0, -far / 2, 3.4 * Math.max(1, u.s), far, { c: INK.tissue, z: z - 4, on: 4, off: 0.6 });
      // Seen from the middle of the page, so that a folded one looks equally thin wherever it stands.
      const sideways = (x * Math.cos(u.a) + (y + 60 * k) * Math.sin(u.a)) * zoom;
      const ry = lerp(1.3 - Math.atan(sideways / FOCAL), 0, clamp(o));
      paper.put(this.canopy, 0, -far, { c: silk, z, on: z - 6, s: u.s, ry });
      paper.put(this.panels, 0, -far, { c: print, z: z + 1, on: z, s: u.s, ry });
      paper.pop();
    }
    const z = 30;
    paper.put(this.foot, 0, 0, { c: INK.sky, z: 8 });
    paper.put(this.glass, 0, 0, { c: INK.sky, z });
    // In a pointed glass less of it is the same shape, only smaller.
    paper.put(this.drink, 0, 151 * (1 - full), { c: INK.poppy, z: z + 1, on: z, s: full });
    paper.put(this.cherry, 34 * full, 151 - 89 * full, { c: INK.beetroot, z: z + 2, on: z + 1 });
    paper.put(this.shine, 0, 0, { c: INK.white, z: z + 2, on: z + 1 });
    paper.pop();
  }
}
