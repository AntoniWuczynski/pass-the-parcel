import { type Outline, along, cut, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { wide } from '../../lettering.js';
import { clamp, glide, hash, lerp, settle } from '../../math.js';
import { fill } from '../../say.js';
import { PROOFS } from '../../schema.js';
import type { Shape } from '../../sdf.js';
import type { Frame, Proof, Stage } from '../../types.js';

/** How each label is cut, in shares of its width and height, and what it is cut from. The style sheet does the same for the labels under the words. */
const LABELS: Readonly<Record<Proof, { readonly cut: Outline; readonly paper: InkName; readonly handle: InkName }>> = {
  counted: { cut: [[0.02, 0.06], [0.97, 0], [1, 0.9], [0.05, 1]], paper: 'white', handle: 'cornflower' },
  estimated: { cut: [[0, 0.16], [0.08, 0], [0.92, 0.04], [1, 0.5], [0.93, 0.98], [0.06, 1]], paper: 'straw', handle: 'poppy' },
  told: { cut: [[0, 0.06], [0.96, 0], [1, 0.8], [0.94, 1], [0.03, 0.94]], paper: 'mint', handle: 'raspberry' },
  opinion: { cut: [[0.03, 0], [1, 0.1], [0.95, 1], [0, 0.9]], paper: 'pink', handle: 'leaf' },
};

/** Where the labels go on the sheet when there are this many of them, in shares of the sheet from its middle. */
const PLACES: readonly (readonly (readonly [x: number, y: number, r: number])[])[] = [
  [[0, -0.1, -0.06]],
  [[-0.1, -0.23, -0.07], [0.09, 0.12, 0.05]],
  [[-0.2, -0.29, -0.07], [0.13, -0.03, 0.06], [-0.1, 0.23, -0.09]],
  [[-0.19, -0.35, -0.06], [0.14, -0.13, 0.05], [-0.13, 0.08, -0.07], [0.12, 0.29, 0.04]],
];

const SHEET = { w: 700, h: 640 };
/** The room she takes up in the row. */
const GOOSE = 168;
/** The height of a label's letters if there are one to four of them. */
const LETTERS = [112, 92, 76, 66] as const;
/** The print of a goose, going up. */
export const FOOT = pts('-2,21 -7,8 -22,-10 -10,-9 0,-23 9,-10 21,-11 7,8 3,21');

interface Known {
  readonly proof: Proof;
  readonly text: string;
  readonly says: string;
}

/** The ways of knowing things that turn up in this parcel, and what each of them means. */
export const known = ({ proofs, say }: Env): readonly Known[] => {
  const says = { counted: say.calendarCounted, estimated: say.calendarEstimated, told: say.calendarTold, opinion: say.calendarOpinion };
  const used = PROOFS.filter((p) => proofs.has(p));
  return (used.length ? used : (['opinion'] as const)).map((proof) => ({ proof, text: say[proof], says: says[proof] }));
};

interface Stamp extends Known {
  readonly label: Shape;
  /** Width of the text at size 1. */
  readonly wide: number;
  readonly size: number;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** Seconds since it was last used. */
  busy: number;
}

interface Print {
  readonly stamp: Stamp;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  age: number;
}

/** A sheet with one label for every way this parcel knows things, and the rubber stamps they came from. Tap one and it prints again. */
export class Stamps {
  private readonly stamps: readonly Stamp[];
  private readonly shapes: Readonly<Record<'head' | 'grip' | 'gleam' | 'foot', Shape>>;
  private readonly prints: Print[] = [];
  /** The stamp that is explaining itself, and for how much longer. */
  private says: { readonly stamp: Stamp; left: number } | null = null;
  /** How far the goose has walked over the sheet. */
  private steps = 3;
  private t = 0;
  /** The sheet on the page, and how large everything on it is. */
  private sheet = { x: 0, y: 0, w: 0, h: 0, s: 0 };

  constructor(private readonly stage: Stage, private readonly env: Env) {
    const { atlas } = stage;
    const all = known(env);
    this.stamps = all.map(({ proof, text, says }, i): Stamp => {
      const long = wide(text);
      const size = Math.min(LETTERS[all.length - 1] ?? 66, (SHEET.w * 0.8) / long);
      const [x, y, r] = PLACES[all.length - 1]?.[i] ?? [0, 0, 0];
      const [w, h] = [long + 1.15, 1.62];
      const label = cut(atlas, [LABELS[proof].cut.map(([a, b]) => [(a - 0.5) * w, (b - 0.5) * h] as const)], 240);
      return { proof, text, says, label, wide: long, size, x: x * Math.min(1, (SHEET.w - w * size) / 260), y, r, busy: 9 };
    });
    this.shapes = {
      head: cut(atlas, [pts('-86,-24 -78,-46 80,-44 88,-22 84,30 -84,32')], 130),
      grip: cut(atlas, along('M -34 0 C -20 -40 -22 -70 -44 -98 C -62 -124 -44 -160 0 -162 C 46 -160 62 -124 42 -98 C 22 -70 20 -40 34 0 Z', 14, 0.8, 8), 150),
      gleam: cut(atlas, along('M -26 -104 C -40 -124 -26 -146 -4 -150 C -18 -138 -22 -122 -14 -106 Z', 10, 0.4, 2), 50),
      foot: cut(atlas, [FOOT], 40),
    };
  }

  private printed({ proof, text, label, size }: Stamp, x: number, y: number, r: number, z: number, s: number): void {
    const { paper } = this.stage;
    paper.push(x, y, r, s * size);
    paper.put(label, 0, 0, { c: INK[LABELS[proof].paper], z, on: z - 1.5 });
    this.stage.write(text, 0, 0.36, 1, { c: INK.aubergine, z: z + 1, on: z, shade: 0.6 }, { align: 'middle', narrow: true });
    paper.pop();
  }

  /** `on` goes from 0 to 1 while the sheet comes in. `up` is whether this is the page the reader is on. */
  draw(f: Frame, on: number, up: boolean): void {
    const { stage, stamps, shapes, prints, env } = this;
    const { art, safe, tall, paper } = stage;
    const top = tall ? safe.y : art.y;
    const room = Math.min(art.y + art.h, safe.y + safe.h + 60) - top;
    const foot = Math.min(safe.y + safe.h - 30, art.y + art.h - 30);
    const s = Math.min(art.w / (tall ? 700 : 900), room / (tall ? 900 : 960), (foot - safe.y) / 850);
    const x = art.x + art.w / 2;
    const y = Math.max(top + room * 0.41, safe.y + (SHEET.h / 2) * s);
    const come = settle((on - 0.12) / 0.7);
    const w = SHEET.w * s;
    const h = SHEET.h * s;
    this.t = f.t;
    this.sheet = { x, y, w, h, s };
    paper.push(x, y + (1 - come) * stage.hh * 2, lerp(-0.5, 0.035, come));
    paper.rect(9, 11, w, h, { c: INK.lilac, z: 4, off: 4, seed: 2 });
    paper.rect(0, 0, w, h, { c: INK.snow, c2: INK.sky, pattern: 'ruled', repeat: 58 * s, z: 9, off: 4, on: 4 });
    this.walk(w, h, s);
    paper.pop();

    const turn = (i: number): number => f.bt - 0.55 - i * 0.42;
    stamps.forEach((stamp, i) => {
      const t = stage.still ? 9 : up ? turn(i) - 0.2 : on > 0.9 ? 9 : -1;
      if (t > 0) this.printed(stamp, x + stamp.x * w, y + stamp.y * h, stamp.r, 11, s);
    });
    for (const p of prints) {
      p.age += f.dt;
      if (p.age > 0.16 || stage.still) this.printed(p.stamp, x + p.x * w, y + p.y * h, p.r, 13, s * 0.55);
    }

    // The goose stands at the end of the row, waiting for her turn.
    const slot = Math.min(228, (art.w / s - GOOSE) / stamps.length);
    const size = Math.min(1.06, slot / 190);
    const left = x - ((stamps.length * slot + GOOSE) / 2) * s;
    const at = (i: number): number => left + (i + 0.5) * slot * s;
    if (this.says) {
      this.says.left -= f.dt;
      const i = stamps.indexOf(this.says.stamp);
      if (this.says.left < 0 || !up) this.says = null;
      else if (this.says.left < 7.6) stage.slip(this.says.stamp.says, at(i), foot - 190 * size * s, { width: 290 });
    }
    stamps.forEach((stamp, i) => {
      const home = { x: at(i), y: foot };
      const first = turn(i);
      stamp.busy += f.dt;
      const last = prints.findLast((p) => p.stamp === stamp);
      // Up over the paper, down with a thud, and back to its place.
      const opening = up && first < 0.75 && !stage.still;
      const p = opening ? clamp(first / 0.75) : clamp(stamp.busy / 0.62);
      const there = opening ? stamp : last ?? stamp;
      const trip = p < 0.27 ? glide(p / 0.27) : p < 0.4 ? 1 : 1 - glide((p - 0.4) / 0.6);
      const label = fill(env.say.calendarStamp, { label: stamp.text });
      const hot = stage.spot(`stamp${i}`, label, home.x, home.y - 70 * size * s, 180 * size * s, 210 * size * s, () => this.use(stamp));
      const high = Math.sin(Math.PI * clamp(p / 0.32)) * 130 + (hot && !stage.still ? 14 : 0);
      paper.push(lerp(home.x, x + there.x * w, trip), lerp(home.y + (1 - come) * 320, y + there.y * h, trip), (i - (stamps.length - 1) / 2) * 0.05 * (1 - trip), s * size);
      const z = 26 + high;
      paper.put(shapes.grip, 0, -20, { c: INK[LABELS[stamp.proof].handle], z: z + 5, on: high * 0.6 });
      paper.put(shapes.gleam, 0, -20, { c: INK.white, z: z + 6, on: z + 5, a: 0.85 });
      paper.put(shapes.head, 0, 0, { c: INK.marigold, z: z + 8, on: z });
      paper.rect(0, 26, 172, 17, { c: INK[LABELS[stamp.proof].paper], z: z + 9, on: z + 8, off: 2 });
      paper.pop();
    });
    stage.goose(left + (stamps.length * slot + 68) * s, foot + 34 * size * s + (1 - come) * 320, 208 * s, { z: 24 });
  }

  /** A tap on one of the labels is as good as a tap on its stamp. */
  tap(px: number, py: number): boolean {
    const { x, y, w, h, s } = this.sheet;
    const stamp = this.stamps.find((o) => Math.abs(px - x - o.x * w) < ((o.wide + 1.15) * o.size * s) / 2 && Math.abs(py - y - o.y * h) < 0.95 * o.size * s);
    if (stamp) this.use(stamp);
    return stamp !== undefined;
  }

  private use(stamp: Stamp): void {
    const { prints, t } = this;
    if (stamp.busy < 0.6) return;
    stamp.busy = 0;
    if (prints.length > 11) prints.shift();
    // It lands where there is still some paper to be seen.
    const others = [...this.stamps, ...prints];
    const free = (x: number, y: number): number => Math.min(...others.map((o) => Math.hypot((x - o.x) * 0.6, y - o.y)));
    const [x, y] = Array.from({ length: 24 }, (_, i) => [(hash(i, t) - 0.5) * 0.7, (hash(i, t + 3) - 0.56) * 0.76] as const).reduce((a, b) => (free(...b) > free(...a) ? b : a));
    prints.push({ stamp, x, y, r: (hash(x, t) - 0.5) * 0.6, age: 0 });
    this.steps = Math.min(this.steps + 1, 13);
    this.stage.sound.hit('stamp');
    this.says = { stamp, left: 8 };
  }

  /** She has signed for it as well, and goes a step further with every stamp. */
  private walk(w: number, h: number, s: number): void {
    for (let i = 0; i < this.steps; i++) {
      const a = i / 13;
      const side = i % 2 ? 1 : -1;
      this.stage.paper.put(this.shapes.foot, w * (0.43 - a * 0.05) + side * 18 * s, h * (0.44 - a * 0.95), { c: INK.raspberry, z: 9.4, on: 9.2, shade: 0, r: -0.05 + side * 0.14, s: s * 1.3, a: 0.9 });
    }
  }
}
