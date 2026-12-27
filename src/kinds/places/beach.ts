import { type Outline, along, cut, disc, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { type RGB, clamp, lerp, mix3, span, wobble } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import { type Thing, Things } from '../../things/things.js';
import { type Anatomy, anatomy } from '../../alive.js';

/** The furniture of a holiday, each piece drawn round its own (0, 0). */

const curve = (atlas: Atlas, d: string, seed: number, res = 150, step = 12): Shape => cut(atlas, along(d, step, 0.8, seed), res);
const poly = (atlas: Atlas, list: string, res = 90): Shape => cut(atlas, [pts(list)], res);

export const SAND = mix3(INK.straw, INK.white, 0.42);

/** A bank of sand seen from a cliff, 800 across and 330 deep. */
export const bank = (atlas: Atlas): Shape => curve(atlas, 'M -370 40 C -330 -60 -200 -104 -40 -120 C 120 -134 290 -100 372 -20 C 432 50 424 104 352 150 L 262 192 L -330 200 C -390 160 -400 90 -370 40 Z', 5, 420, 46);

/** Something on a sunbed, and where its face would be. */
interface Guest extends Pick<Anatomy, 'box' | 'eyes'> {
  readonly thing: Thing;
}

/** The beach: a parasol, somebody's feet, and a sunbed for each of the others who came along. */
export class Beach {
  private readonly bank: Shape;
  private readonly parasol: Shape;
  private readonly wedges: Shape;
  private readonly bed: Shape;
  private readonly glasses: Shape;
  private readonly hem: Shape;
  private readonly foot: Shape;
  private readonly strap: Shape;
  private readonly guests: Things;
  private readonly beds: readonly Guest[];

  constructor(atlas: Atlas, things: readonly Thing[]) {
    this.bank = bank(atlas);
    const rim = disc(118, 12, 0.02, 4);
    this.parasol = cut(atlas, [rim], 210);
    this.wedges = cut(atlas, Array.from({ length: 6 }, (_, i): Outline => [[0, 0], rim[i * 2] ?? [0, 0], rim[i * 2 + 1] ?? [0, 0]]), 210);
    this.bed = poly(atlas, '-52,-128 50,-131 54,126 -49,129', 160);
    this.glasses = poly(atlas, '-34,-9 34,-10 33,4 25,13 10,12 4,0 -4,0 -9,12 -25,13 -33,5', 80);
    this.hem = poly(atlas, '-50,-70 44,-74 66,62 52,70 -46,74 -62,66', 150);
    this.foot = curve(atlas, 'M -15 0 C -20 -22 -20 -44 -6 -54 C 10 -58 19 -42 17 -22 C 17 -8 14 4 6 8 C -4 10 -12 8 -15 0 Z', 7, 70, 9);
    this.strap = poly(atlas, '-20,-30 19,-34 19,-12 -19,-9', 40);
    this.guests = new Things(atlas, 130);
    this.beds = things.map((thing) => ({ thing, ...anatomy(thing) }));
  }

  /** Something tall stands on the sand at `taken`, so nobody lies there. `spin` turns the parasol. */
  draw(paper: Paper, x: number, y: number, k: number, t: number, skin: RGB, taken: number, spin: number): void {
    paper.push(x, y, 0, k);
    paper.put(this.bank, 0, 0, { c: SAND, z: 10 });

    paper.push(-236, 66, 0.62);
    for (const side of [-1, 1]) {
      const wag = side > 0 ? Math.max(0, Math.sin((Math.floor(t * 12) / 12) * 1.3)) * 0.2 : 0;
      paper.rect(side * 21, 78, 17, 50, { c: skin, z: 12, on: 10, off: 1.5, seed: side + 3 });
      paper.push(side * 23, 98, Math.PI - side * (0.24 + wag));
      paper.put(this.foot, 0, 0, { c: INK.marigold, z: 16, on: 10 });
      paper.put(this.strap, 0, 0, { c: INK.poppy, z: 17, on: 16 });
      paper.pop();
    }
    paper.put(this.hem, 0, 0, { c: INK.raspberry, c2: INK.straw, pattern: 'dots', repeat: 24, z: 14, on: 10 });
    paper.pop();

    const many = Math.max(1, this.beds.length);
    const small = [1, 1, 0.8, 0.68, 0.6][many] ?? 1;
    const [from, to] = [-52 + 60 * small, 356 - 60 * small];
    const [left, right] = [Math.max(from, taken - 74), Math.max(from, taken + 78)];
    const room = left - from + Math.max(0, to - right);
    // Arms and legs may hang out, but nobody lies on top of a neighbour.
    const wide = many === 1 ? 160 : clamp(room / (many - 1) / small + 26, 110, 160);
    for (let i = 0; i < many; i++) {
      const at = many === 1 ? Math.min(44, left) : from + (room * i) / (many - 1);
      this.sunbed(paper, at > left ? at - left + right : at, 26 + (i % 2) * 14 * (many > 2 ? 1 : 0), small, this.beds[i], wide, i);
    }

    const turn = 0.2 + wobble(t * 0.4, 3) * 0.05 + spin;
    paper.put(this.parasol, -140, -46, { c: INK.white, z: 64, on: 10, r: turn, shade: 1.5 });
    paper.put(this.wedges, -140, -46, { c: INK.raspberry, z: 65, on: 64, r: turn });
    paper.rect(-140, -46, 18, 18, { c: INK.straw, z: 68, on: 65, r: 0.5, off: 1.5 });
    paper.pop();
  }

  /** Whatever lies on it wears sunglasses. If nobody does, they have been left behind. */
  private sunbed(paper: Paper, x: number, y: number, k: number, guest: Guest | undefined, wide: number, i: number): void {
    const stripes = [INK.cornflower, INK.leaf, INK.poppy, INK.petrol][i % 4] ?? INK.cornflower;
    paper.push(x, y, 0.3 - i * 0.07, k);
    paper.put(this.bed, 0, 0, { c: INK.white, c2: stripes, pattern: 'stripes', repeat: 46, z: 26, on: 10, seed: i });
    paper.rect(0, -98, 82, 38, { c: INK.pink, z: 28, on: 26, off: 2, seed: i + 3 });
    if (guest) {
      const { thing, box, eyes } = guest;
      const size = Math.min(wide / box.w, 204 / box.h);
      // The head lies on the pillow, or at least at the edge of it.
      const top = lerp(-68, -104, span(box.h * size, 60, 204));
      const place = (px: number, py: number): readonly [number, number] => [(px - box.x - box.w / 2) * size, (py - box.y) * size + top];
      const look = { on: 38, r: (i % 2 ? 1 : -1) * 0.06 };
      const s = clamp((eyes.r * size) / 17, 0.55, 1);
      this.guests.draw(paper, thing, ...place(0, 0), 200 * size, { z: 30, on: 26, edge: 'white' });
      paper.put(this.glasses, ...place(eyes.x, eyes.y), { ...look, c: INK.white, z: 52, s: 1.22 * s });
      paper.put(this.glasses, ...place(eyes.x, eyes.y), { ...look, c: INK.night, z: 53, on: 52, s: 0.98 * s });
    } else {
      paper.put(this.glasses, 4, -94, { c: INK.night, z: 31, on: 28, r: -0.2 });
      paper.rect(-8, 34, 48, 66, { c: INK.poppy, z: 28, on: 26, r: -0.24, off: 1.5 });
      paper.rect(-5, 31, 43, 60, { c: INK.white, z: 28.6, on: 28, r: -0.22, off: 1 });
    }
    paper.pop();
  }
}

/** Laid for two, and nobody has ever sat there. Feet at (0, 0), 200 wide with its chairs. */
export class Table {
  private readonly cloth: Shape;
  private readonly top: Shape;
  private readonly chair: Shape;
  private readonly candle: Shape;
  private readonly flame: Shape;

  constructor(atlas: Atlas) {
    this.cloth = poly(atlas, '-66,-84 66,-86 78,-14 60,-22 44,-8 24,-20 4,-6 -16,-19 -36,-7 -56,-20 -77,-12', 150);
    this.top = poly(atlas, '-68,-86 -52,-97 54,-98 70,-87 54,-78 -50,-77', 120);
    this.chair = cut(atlas, [pts('-14,-128 -4,-130 4,-62 40,-62 42,-52 37,-52 40,0 32,0 29,-50 2,-50 -2,0 -10,0 -6,-56')], 110);
    this.candle = poly(atlas, '-5,0 5,0 4,-34 -4,-35', 40);
    this.flame = poly(atlas, '0,0 -5,-6 -4,-14 1,-23 5,-13 5,-5', 30);
  }

  chairs(paper: Paper, z: number): void {
    paper.put(this.chair, -112, 0, { c: INK.aubergine, z });
    paper.put(this.chair, 112, 0, { c: INK.aubergine, z, mirror: true });
  }

  draw(paper: Paper, z: number, lit: number, t: number): void {
    paper.put(this.cloth, 0, 0, { c: INK.white, z: z + 3 });
    paper.put(this.top, 0, 0, { c: INK.snow, z: z + 5, on: z + 3 });
    paper.rect(-22, -126, 1.8, 9, { c: INK.aubergine, z: z + 5, r: 0.2 });
    if (lit > 0) paper.put(this.flame, -21, -124, { c: INK.poppy, z: z + 7, s: lit, r: wobble(Math.floor(t * 12) / 12 * 3) * 0.16 });
    paper.put(this.candle, -22, -87, { c: INK.raspberry, z: z + 6, on: z + 4 });
  }
}

/** Comes for the bread and looks the other way. Feet at (0, 0), facing left. */
export class Gull {
  private readonly body: Shape;
  private readonly folded: Shape;
  private readonly wing: Shape;
  private readonly bill: Shape;
  private readonly eye: Shape;

  constructor(atlas: Atlas) {
    this.body = curve(atlas, 'M -46 -66 C -48 -84 -24 -90 -14 -76 C -8 -64 4 -56 24 -50 L 74 -40 L 68 -30 C 44 -14 0 -12 -22 -24 C -40 -34 -34 -52 -46 -66 Z', 2, 140, 8);
    this.folded = poly(atlas, '-14,-54 20,-54 86,-36 40,-26 4,-28', 90);
    this.wing = poly(atlas, '-14,0 -26,-46 -4,-84 58,-112 34,-70 22,-26 18,0', 120);
    this.bill = poly(atlas, '-44,-76 -70,-66 -68,-60 -44,-64', 40);
    this.eye = cut(atlas, [disc(3.4, 7, 0.08, 4)], 24);
  }

  /** `air` is 1 in flight and 0 standing. */
  draw(paper: Paper, x: number, y: number, k: number, t: number, air: number): void {
    const flap = Math.sin((Math.floor(t * 14) / 14) * 11);
    const dusk = mix3(INK.snow, INK.night, 0.3);
    paper.push(x, y, air * 0.16, k);
    const z = 16 + air * 40;
    if (air > 0.04) paper.put(this.wing, 12, -40, { c: mix3(INK.snow, INK.night, 0.18), z: z - 2, rx: flap * 1.1 * air + (1 - air) * 1.2, r: 0.2 });
    else for (const lx of [-4, 14]) paper.rect(lx, -8, 4, 22, { c: INK.marigold, z, off: 0.5 });
    paper.put(this.body, 0, 0, { c: INK.white, z });
    paper.put(this.bill, 0, 0, { c: INK.marigold, z });
    paper.put(this.eye, -32, -74, { c: INK.night, z: z + 1, on: z });
    if (air > 0.04) paper.put(this.wing, 8, -36, { c: dusk, z: z + 2, on: z, rx: flap * 1.1 * air + (1 - air) * 1.2 });
    else paper.put(this.folded, 0, 0, { c: dusk, z: z + 2, on: z });
    paper.pop();
  }
}
