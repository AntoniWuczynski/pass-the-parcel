import { INK } from '../../ink.js';
import { type RGB, clamp, lerp, mix3, settle, smooth, wobble } from '../../math.js';
import type { Look, Paper, RectLook } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Counter } from './counter.js';
import { type Parts, make } from './parts.js';

/** The puppet theatre. Its wheels stand on (0, 0), and it folds up into the box it stands on. */

export const WIDE = 790;
/** With its spires up, and with its spires let down. */
export const HIGH = 938;
export const LOW = 752;
/** The top of the left tower, and how far its spire can sink. */
export const SPIRE = 927;
export const SUNK = 330;
/** The top of the right tower and how far it reaches to the side up there, both ways. */
export const RIGHT = { high: [874, 330], low: [684, 398] } as const;
/** The towers, and the sill of the window in each. */
export const TOWER = 318;
export const SILL = -374;

const UNDERLAY = [[91, INK.raspberry], [140, INK.leaf], [189, INK.poppy], [238, INK.leaf], [287, INK.raspberry], [336, INK.leaf]] as const;

export interface TheatreState {
  /** 0 folded into its box, 1 standing. */
  readonly rise: number;
  /** 1 if the spires have been let down because there is no room for them. */
  readonly low: number;
  /** Runs from 0 to 1 while the windows go out one after another. */
  readonly dark: number;
  /** The shutters: 0 shut, 1 open. The person is behind the left ones, the goose behind the right ones. */
  readonly left: number;
  readonly right: number;
  /** How hard the pennants are blown, 0 to 1. */
  readonly wind: number;
  /** How fast the belt runs, on the gauge in the gable: 0 stopped, 1 as far as it goes. */
  readonly gauge: number;
  /** How far the bell has swung, in radians. */
  readonly bell: number;
  /** Angle of the wheels. */
  readonly roll: number;
  readonly t: number;
}

const { aubergine, night, raspberry, leaf, bottle, straw, white, cornflower, sky, mint, poppy, pink, marigold } = INK;
/** What a window looks like when everyone has gone to bed. */
const OUT = mix3(night, cornflower, 0.12);
const LAMPS = 9;
/** The colours of the gauge, from asleep to asking for trouble. */
const ZONES = [leaf, leaf, straw, straw, marigold, poppy, poppy] as const;
/** How far the needle turns to either side. */
const SWEEP = 2.1;

export class Building {
  private readonly s: Parts;
  /** Taken off every height, or the eye would see the high pieces slide off their shadows. */
  private deep = 0;

  constructor(atlas: Atlas, private readonly paper: Paper) {
    this.s = make(atlas);
  }

  private put(shape: Shape, x: number, y: number, c: RGB, z: number, on: number, more?: Look): void {
    this.paper.put(shape, x, y, { c, z: z - this.deep, on: on - this.deep, ...more });
  }

  private slab(x: number, y: number, w: number, h: number, c: RGB, z: number, on: number, more?: RectLook): void {
    this.paper.rect(x, y, w, h, { c, z: z - this.deep, on: on - this.deep, off: 1.1, seed: Math.round(x + y * 3 + w), ...more });
  }

  /** Everything that lies deeper than the stage. */
  behind({ roll }: TheatreState): void {
    const { s } = this;
    this.deep = 4;
    for (const [i, x] of [-300, -112, 112, 300].entries()) {
      const r = roll + i * 0.7;
      this.put(s.wheel, x, -35, aubergine, 5, 0, { r });
      this.put(s.spokes, x, -35, straw, 7, 5, { r });
      this.put(s.hub, x, -35, raspberry, 9, 7, { r });
    }
    this.slab(0, -300, 500, 400, night, 2, 0);
  }

  /** The front with its hole, laid over the finished stage. */
  front(state: TheatreState): void {
    const { s, paper } = this;
    const { rise, t } = state;
    const z = 22;
    this.deep = 14;
    for (const side of [-1, 1]) {
      const look: Look = { c2: raspberry, pattern: 'stripes', repeat: 26, mirror: side > 0 };
      this.put(s.drape, side * 226, -486, poppy, 13, 8, look);
      this.put(s.knot, side * 226, -304, straw, 15, 13, { mirror: side > 0 });
      this.put(s.tassel, side * 214, -282, straw, 16, 13, { r: wobble(t * 0.7, side) * 0.05 });
    }
    for (const x of [-150, 150, 0]) {
      const y = x ? -462 : -482;
      this.put(s.swagTrim, x, y, straw, 14, 8);
      this.put(s.swag, x, y, raspberry, 15, 14, { c2: poppy, pattern: 'stripes', repeat: 26 });
    }
    this.put(s.lobed, 0, 0, straw, 18, 6);
    this.put(s.dark, 0, 0, aubergine, 20, 18);
    this.attic(state, 1 - settle(clamp(rise * 1.25 - 0.12)));
    this.deep = 20;
    this.put(s.face, 0, 0, raspberry, z, 20);
    for (const side of [-1, 1]) {
      paper.push(side * 208, -474);
      for (const turn of [0.05, 1.02]) this.put(s.leaf, 0, 0, leaf, z + 2, z, { r: side * turn, mirror: side > 0 });
      this.put(s.bloom, 0, 0, white, z + 3.5, z);
      this.put(s.bloomMid, 0, 0, straw, z + 5, z + 3.5, { r: 0.4 });
      paper.pop();
    }
    for (const side of [-1, 1]) {
      const x = side * 246;
      this.slab(x, -304, 20, 380, straw, z + 6, z, { c2: raspberry, pattern: 'stripes', repeat: 30, mirror: side > 0 });
      this.slab(x, -496, 32, 13, white, z + 8, z);
      this.slab(x, -486, 26, 9, aubergine, z + 7, z);
      this.slab(x, -126, 32, 18, white, z + 8, z);
    }
    this.slab(0, -521, 520, 17, straw, z + 5, z, { c2: poppy, pattern: 'zigzag', repeat: 13 });
    this.slab(0, -510, 508, 7, aubergine, z + 6, z + 5);
  }

  /** Gable, gauge, cocks, bell and star, behind the front so that they can fold away into it. */
  private attic(state: TheatreState, down: number): void {
    const { s, paper } = this;
    const { t, wind, gauge, bell, dark, low } = state;
    const z = 12;
    const y = down * 330;
    this.deep = 12;
    // Nothing of it may be seen through the hole in the front.
    paper.clip(-WIDE / 2, -HIGH - 40, WIDE, HIGH + 40 - 502);
    paper.push(0, y);
    // The belfry folds a second time.
    paper.push(0, Math.max(down * 160, low * (HIGH - LOW)));
    this.slab(0, -858, 5, 40, aubergine, z - 2, 0);
    this.put(s.star, 0, -888, raspberry, z + 2, 0, { r: Math.sin(t * 0.5) * 0.12 });
    this.put(s.starMid, 0, -888, white, z + 5, z + 2, { r: 0.39 - Math.sin(t * 0.5) * 0.12 });
    this.put(s.starEye, 0, -888, poppy, z + 7, z + 5);
    this.put(s.onion, 0, -752, cornflower, z, 0);
    this.put(s.onionMid, 0, -752, straw, z + 2, z);
    this.put(s.onionThin, 0, -752, raspberry, z + 4, z + 2);
    this.put(s.arcadeBack, 0, -668, night, z - 4, 0);
    paper.push(0, -738, bell);
    this.put(s.clapper, 0, 50, aubergine, z - 2, z - 4);
    this.put(s.bell, 0, 46, straw, z - 1, z - 4);
    paper.pop();
    this.put(s.arcade, 0, -664, white, z + 2, z - 4);
    for (const side of [-1, 1]) this.slab(side * 46, -708, 12, 84, raspberry, z + 4, z + 2, { c2: straw, pattern: 'stripes', repeat: 15 });
    this.slab(0, -754, 130, 11, raspberry, z + 5, z);
    this.slab(0, -763, 112, 7, straw, z + 6, z + 5);
    paper.pop();

    for (const side of [-1, 1]) this.turret(side * 198, -574, z - 2, 1.25, side < 0 ? 0.2 : 1.1, state);
    this.put(s.gable, 0, -528, leaf, z + 4, 0);
    this.put(s.gableTrim, 0, -528, straw, z + 6, z + 4);
    this.slab(0, -578, 332, 92, white, z + 8, z + 4, { off: 0 });
    for (const side of [-1, 1]) this.cock(side * 108, -536, side, z + 8, wind, t);
    paper.push(0, -581);
    this.put(s.dialRays, 0, 0, raspberry, z + 10, z + 8);
    this.put(s.dial, 0, 0, aubergine, z + 12, z + 10);
    this.put(s.dialFace, 0, 0, mix3(sky, white, 1 - dark), z + 13, z + 12);
    ZONES.forEach((c, i) => this.put(s.zone, 0, 0, mix3(c, night, dark * 0.35), z + 13.6, z + 13, { r: lerp(-SWEEP, SWEEP, i / (ZONES.length - 1)) }));
    this.put(s.needle, 0, 0, aubergine, z + 15, z + 13, { r: lerp(-SWEEP, SWEEP, gauge) });
    this.put(s.hub, 0, 0, raspberry, z + 16, z + 15, { s: 0.7 });
    paper.pop();
    paper.pop();
    paper.clip();
  }

  /** As in a paper cutting: a black cock with a tail in every colour, looking at the gauge. */
  private cock(x: number, y: number, side: number, on: number, wind: number, t: number): void {
    const { s, paper } = this;
    const m = side > 0;
    const k = 0.76;
    paper.push(x, y, 0, k);
    const tail = [[cornflower, 0.75], [leaf, 0.42], [marigold, 0.08], [raspberry, -0.3]] as const;
    for (const [i, [c, r]] of tail.entries()) this.put(s.plume, side * 24, -40, c, on + 2 + i, on, { r: -side * (r + wobble(t * 1.4, i) * 0.03 * wind), mirror: m });
    this.put(s.legs, side * -2, 0, aubergine, on + 2, on, { mirror: m });
    this.put(s.comb, 0, 0, raspberry, on + 3, on, { mirror: m });
    this.put(s.wattle, 0, 0, raspberry, on + 3, on, { mirror: m });
    this.put(s.cock, 0, 0, aubergine, on + 5, on, { mirror: m });
    this.put(s.wing, 0, 0, straw, on + 7, on + 5, { mirror: m });
    this.put(s.clapper, side * -35, -84, white, on + 7, on + 5, { s: 0.6 });
    paper.pop();
  }

  private turret(x: number, y: number, z: number, k: number, seed: number, { wind, t, dark }: TheatreState): void {
    const { s, paper } = this;
    paper.push(x, y, 0, k);
    this.pennant(0, -118, z - 1, seed, wind, t, 0.62);
    this.put(s.turretRoof, 0, -46, raspberry, z + 1, 0);
    this.slab(0, -24, 24, 50, white, z, 0);
    this.put(s.slit, 0, -8, mix3(cornflower, OUT, dark), z + 1, z);
    this.slab(0, -46, 31, 6, aubergine, z + 3, z);
    paper.pop();
  }

  private pennant(x: number, y: number, z: number, seed: number, wind: number, t: number, k = 1): void {
    const { s, paper } = this;
    const beat = Math.floor(t * 12) / 12;
    paper.push(x, y, 0, k);
    this.slab(0, 4, 3.4, 46, aubergine, z, 0);
    const limp = lerp(1.15, 0, clamp(wind * 1.6));
    this.put(s.pennant, 1, -10, white, z + 1, 0, { r: Math.PI - limp + wobble(beat * 9, seed) * 0.16 * wind, ry: wobble(beat * 7, seed + 3) * 0.5 * wind });
    paper.pop();
  }

  private window(x: number, y: number, on: number, lit: number, colours: readonly [RGB, RGB, RGB]): void {
    const { large: w } = this.s;
    this.put(w.frame, x, y + 6, straw, on + 2, on);
    for (const [i, side] of [-1, 1].entries()) this.put(w.pane, x + side * w.w * 0.225, y - 3, mix3(OUT, colours[i] ?? straw, lit), on + 2.5, on + 2);
    this.put(w.eye, x, y - w.h * 0.745, mix3(OUT, colours[2], lit), on + 2.5, on + 2);
    this.put(w.tracery, x, y, aubergine, on + 4, on + 2);
  }

  /** One tower. `inside` draws whoever is at the window, between the dark room and the sill. */
  tower(side: -1 | 1, state: TheatreState, inside: () => void): void {
    const { s, paper } = this;
    const { rise, dark, wind, t } = state;
    const open = side < 0 ? state.left : state.right;
    const z = 27;
    const lit = (n: number): number => 1 - clamp(dark * (LAMPS + 1) - n);
    const fold = (n: number): number => 1 - settle(clamp(rise * 1.35 - n * 0.1));
    const left = side < 0;
    this.deep = 24;
    paper.push(side * TOWER, 0);

    paper.push(0, fold(2) * 170 + fold(1) * 160);
    // Whatever of a spire has sunk is behind the battlements. Before there is no more than its tip above them, it goes down all the way.
    const tip = left ? 0.42 : 0.28;
    paper.clip(-100, -1000, 200, 358);
    paper.push(0, Math.max(fold(3), lerp(state.low, 1, smooth(state.low, tip - 0.08, tip))) * SUNK - fold(2) * 30);
    if (left) this.spire(z - 8, wind, t);
    else this.bulb(z - 8, lit(0), wind, t);
    paper.pop();
    paper.clip();
    this.slab(0, -586, 108, 116, cornflower, z - 4, 6);
    for (const [i, x] of [-23, 23].entries()) {
      this.put(s.small.frame, x, -546, straw, z - 2, z - 4);
      this.put(s.small.pane, x, -552, mix3(OUT, i ? raspberry : mint, lit((left ? 1 : 2) + i * 5)), z - 1, z - 2);
    }
    for (const x of [-49, 0, 49]) this.slab(x, -582, 9, 112, white, z - 0.5, z - 4, { c2: raspberry, pattern: 'stripes', repeat: 13 });
    this.put(s.fringe3, 0, -634, raspberry, z, z - 4);
    this.slab(0, -646, 136, 10, straw, z + 1, z - 4);
    this.put(s.gallery, 0, -648, white, z + 2, z - 8);
    paper.pop();

    paper.push(0, fold(1) * 170);
    this.slab(0, -446, 130, 172, raspberry, z, 6);
    for (const x of [-57, 57]) this.slab(x, -444, 13, 166, straw, z + 2, z, { c2: leaf, pattern: 'stripes', repeat: 18, mirror: x > 0 });
    this.put(s.nicheFrame, 0, SILL + 8, white, z + 2, z);
    this.put(s.niche, 0, SILL, mix3(mix3(OUT, straw, lit(left ? 4 : 3)), aubergine, open), z + 3, z + 2);
    const swing = settle(open) * 2.45;
    for (const hinge of [-1, 1]) this.put(s.shutter, hinge * 44, SILL, leaf, z + 4 + swing, z + 3, { c2: swing > 1.5 ? mint : bottle, pattern: 'ruled', repeat: 15, mirror: hinge > 0, ry: hinge * swing });
    if (open > 0) inside();
    this.slab(0, SILL + 5, 118, 11, white, z + 9, z);
    this.slab(0, SILL + 13, 104, 7, aubergine, z + 8, z);
    this.put(s.fringe2, 0, -520, white, z + 4, z);
    this.slab(0, -531, 152, 13, straw, z + 6, z, { c2: poppy, pattern: 'zigzag', repeat: 11 });
    this.slab(0, -540, 138, 7, aubergine, z + 5, z);
    paper.pop();

    this.slab(0, -222, 146, 236, cornflower, z + 4, 4);
    for (const x of [-62, 62]) {
      this.slab(x, -224, 17, 216, white, z + 6, z + 4, { c2: raspberry, pattern: 'stripes', repeat: 24, mirror: x > 0 });
      this.slab(x, -128, 23, 14, straw, z + 8, z + 6);
    }
    this.window(0, -146, z + 4, lit(left ? 7 : 6), left ? [raspberry, straw, mint] : [straw, mint, pink]);
    this.put(s.fringe1, 0, -324, white, z + 8, z + 4);
    this.slab(0, -338, 168, 14, straw, z + 10, z + 4, { c2: poppy, pattern: 'zigzag', repeat: 12 });
    this.put(s.crest, 0, -343, raspberry, z + 9, z);
    paper.pop();
  }

  /** The taller tower: a spire in a ring of turrets, with a crown threaded on to it. */
  private spire(z: number, wind: number, t: number): void {
    const { s } = this;
    this.pennant(0, -912, z - 1, 0.6, wind, t, 0.8);
    this.put(s.spire, 0, -652, leaf, z, 0, { c2: bottle, pattern: 'scales', repeat: 13 });
    this.put(s.spireMid, 0, -652, bottle, z + 2, z);
    this.put(s.spireThin, 0, -652, straw, z + 4, z + 2);
    this.put(s.crown, 0, -744, straw, z + 7, z);
    this.put(s.ball, 0, -893, raspberry, z + 5, 0);
    for (const x of [-52, 52, -24, 24]) {
      const near = Math.abs(x) < 40;
      const y = near ? -652 : -648;
      this.put(s.turretRoof, x, y - 26, near ? raspberry : cornflower, z + (near ? 7 : 3), z);
      this.slab(x, y - 12, 24, 32, white, z + (near ? 6 : 2), z);
      this.put(s.slit, x, y, aubergine, z + (near ? 7 : 3), z + 2, { s: 0.7 });
    }
  }

  /** The lower one, with a little room on top of its dome. */
  private bulb(z: number, lit: number, wind: number, t: number): void {
    const { s } = this;
    this.pennant(0, -858, z - 1, 2.4, wind, t, 0.8);
    this.put(s.turretRoof, 0, -776, raspberry, z + 1, 0, { s: 0.95 });
    this.slab(0, -754, 34, 48, straw, z, 0);
    this.put(s.slit, 0, -736, mix3(OUT, white, lit), z + 1, z);
    this.slab(0, -778, 46, 7, aubergine, z + 3, z);
    this.put(s.bulb, 0, -654, leaf, z + 2, 0, { c2: bottle, pattern: 'scales', repeat: 15 });
    this.put(s.bulbMid, 0, -654, bottle, z + 4, z + 2);
    this.put(s.bulbThin, 0, -654, straw, z + 6, z + 4);
    this.slab(0, -735, 52, 8, white, z + 6, z);
  }

  /** The box it all stands on, and folds into. In the middle a heart, unless there is something to count. */
  plinth(counter: Counter | undefined, turned: number): void {
    const { s } = this;
    const z = 36;
    this.deep = 30;
    this.put(s.skirt, 0, -44, straw, z, 6);
    this.slab(0, -78, 780, 66, cornflower, z + 2, 6);
    for (const [i, [x, c]] of UNDERLAY.entries()) for (const side of [-1, 1]) this.slab(side * x, -78, i % 2 ? 30 : 48, 44, c, z + 3, z + 2);
    this.put(s.lace, 0, -78, white, z + 4, z + 2);
    this.slab(0, -114, 796, 14, aubergine, z + 5, z);
    this.slab(0, -46, 788, 8, raspberry, z + 5, z);
    if (counter) counter.draw(0, -80, turned, z + 7 - this.deep, z + 4 - this.deep);
    else {
      this.put(s.heart, 0, -80, raspberry, z + 7, z + 4, { s: 1.12 });
      this.put(s.heartMid, 0, -81, straw, z + 9, z + 7);
    }
  }

  /** Somebody in the tall tower has a trumpet, and blows it whenever the phrase is said again. */
  trumpet(out: number, blow: number): void {
    if (out > 0.01) this.put(this.s.trumpet, -TOWER + 20 + out * 14 + blow * 16, -586, straw, 34, 26, { r: -0.22 - blow * 0.2, s: out * (1 + blow * 0.35) });
  }
}
