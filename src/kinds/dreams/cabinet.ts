import type { Chapter } from '../../content.js';
import { along, cut, disc, pts } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { fitted, placard } from '../../lettering.js';
import { clamp, lerp, smooth } from '../../math.js';
import type { Look, RectLook } from '../../paper.js';
import type { Shape } from '../../sdf.js';
import type { Stage } from '../../types.js';
import { type Place, limb } from './common.js';

/** The filing cabinet: a face, and below it as many labelled drawers as the parcel says. */

type Pages = Extract<Chapter, { readonly kind: 'dreams' }>['pages'][number];
export type Drawer = NonNullable<Extract<Pages, { readonly view: 'drawers' }>['drawers']>[number];

/** One drawer, in the cabinet's own units, measured from its middle. */
interface Front {
  readonly part: 'dreams' | 'eyes' | 'mouth' | 'own' | 'blank';
  /** Which of the parcel's own drawers it is. */
  readonly i: number;
  readonly y: number;
  readonly h: number;
}

export interface Pose {
  /** Turns the front away, in radians. Past a quarter turn there is nothing to see. */
  readonly yaw?: number;
  readonly lean?: number;
  /** How far the mouth hangs open, 0 to 1. */
  readonly snore?: number;
  /** How far each of the parcel's own drawers is out, 0 to 1. */
  readonly out?: (i: number) => number;
  /** The top drawer, where the dreams are kept. */
  readonly open?: number;
  /** 0 open, 1 shut, the left eye and the right. */
  readonly lids?: readonly [number, number];
  /** Where the eyes look, -1 to 1 across and down. */
  readonly look?: readonly [number, number];
  /** 1 has the tip of the nightcap on the right, -1 on the left. */
  readonly side?: number;
  /** An arm with a pencil, 0 when there is none. */
  readonly arm?: number;
  /** The pencil makes a mark, 0 to 1. */
  readonly mark?: number;
  readonly z?: number;
}

const WIDE = 276;
const GAP = 10;
/** How wide the labels of the drawers are, at least and at most, and how much of that is margin. */
const LABEL = { least: 236, most: 340, air: 26 } as const;
/** Letters smaller than this, in CSS pixels, are left out. */
const LEGIBLE = 5;
/** How high the parcel's own drawers are when there are so many of them. */
const HIGH = [100, 100, 100, 100, 84, 74, 66] as const;
const FACE = [['dreams', 92], ['eyes', 128], ['mouth', 92]] as const;

export class Cabinet {
  readonly h: number;
  /** Where the last drawer that can be opened ends, and the covers begin. */
  readonly waist: number;
  private readonly fronts: readonly Front[];
  private readonly labels: readonly { readonly texture: WebGLTexture; readonly em: number }[];
  private readonly label: { readonly w: number; readonly h: number };
  private readonly cap: Shape;
  private readonly pom: Shape;
  private readonly lid: Shape;
  private readonly lashes: Shape;
  private readonly eye: Shape;
  private readonly pupil: Shape;
  private readonly pull: Shape;

  constructor(private readonly stage: Stage, drawers: readonly Drawer[]) {
    const { atlas } = stage;
    const high = HIGH[drawers.length] ?? 66;
    const rows: (readonly [Front['part'], number, number])[] = [...FACE.map(([part, h]) => [part, h, -1] as const), ...drawers.map((_, i) => ['own', high, i] as const)];
    while (rows.length < 6) rows.push(['blank', 100, -1]);
    this.h = rows.reduce((sum, [, h]) => sum + h + GAP, GAP + 8);
    let y = -this.h / 2 + GAP;
    this.fronts = rows.map(([part, h, i]) => {
      const front = { part, h, i, y: y + h / 2 };
      y += h + GAP;
      return front;
    });
    const last = this.fronts.findLast(({ part }) => part !== 'blank');
    this.waist = last ? last.y + last.h / 2 : 0;
    // Cut out, that many of them would fill the atlas.
    const h = high * 0.71;
    const words = drawers.map(({ label }) => fitted(label, LABEL.most - LABEL.air, h - 4, Infinity, { rows: 2 }));
    const w = Math.max(LABEL.least, ...words.map((label) => label.w + LABEL.air));
    this.label = { w, h };
    this.labels = words.map((label) => ({ texture: placard(stage, label, w, h, 'aubergine'), em: label.size }));

    this.cap = cut(atlas, along('M -128 6 C -132 -40 -104 -92 -50 -122 C 20 -160 122 -146 176 -84 C 214 -40 224 26 214 92 L 186 90 C 184 44 170 8 138 -10 C 128 -6 128 0 128 6 Z', 24, 1.5, 3), 260);
    this.pom = cut(atlas, [pts('0,-34 10,-20 26,-24 22,-8 36,2 20,12 24,28 8,22 -4,36 -12,20 -28,24 -22,8 -36,-2 -20,-12 -22,-28 -8,-20')], 80);
    this.lid = cut(atlas, [pts('-46,8 -44,-14 -30,-32 -8,-40 14,-39 34,-28 45,-10 46,8')], 110);
    this.lashes = cut(atlas, [pts('-44,0 44,0 50,16 40,6 30,24 22,7 10,28 2,8 -10,28 -18,7 -30,23 -36,6 -50,15')], 110);
    this.eye = cut(atlas, [disc(36, 11, 0.04, 5)], 80);
    this.pupil = cut(atlas, [disc(13, 8, 0.06, 6)], 48);
    this.pull = cut(atlas, [pts('-52,-9 52,-10 50,8 34,9 32,1 -32,2 -34,10 -51,8')], 90);
  }

  /** The middle of one of the parcel's own drawers, or of the top one, in its own units. */
  middle(i: number): number {
    return this.fronts.find((f) => (i < 0 ? f.part === 'dreams' : f.i === i))?.y ?? 0;
  }

  /** The height of one of the parcel's own drawers. */
  high(i: number): number {
    return this.fronts.find((f) => f.i === i)?.h ?? 0;
  }

  /** Which of the parcel's own drawers a point is on, or -1. */
  drawerAt({ x, y, s }: Place, lean: number, px: number, py: number, out: (i: number) => number): number {
    const [dx, dy] = [(px - x) / s, (py - y) / s];
    const [c, sin] = [Math.cos(-lean), Math.sin(-lean)];
    const [u, v] = [dx * c - dy * sin, dx * sin + dy * c];
    if (Math.abs(u) > WIDE / 2 + 12) return -1;
    return this.fronts.find((f) => f.part === 'own' && v > f.y - f.h / 2 - GAP / 2 && v < f.y + f.h / 2 + GAP / 2 + out(f.i) * 40)?.i ?? -1;
  }

  /** `s` is how large one of its own units is. */
  draw({ x, y, s }: Place, { yaw = 0, lean = 0, snore = 0, out, open = 0, lids = [1, 1], look = [0, 0], side = 1, arm = 0, mark = 0, z = 6 }: Pose): void {
    const { paper } = this.stage;
    const { h } = this;
    const c = Math.cos(yaw);
    const flat = (ink: InkName, up: number, on = 0): Look => ({ c: INK[ink], ry: yaw, z: z + up, on: on ? z + on : 0 });
    const put = (shape: Shape, px: number, py: number, how: Look, mirror = false): void => paper.put(shape, px * c, py, { ...how, mirror });
    const rect = (px: number, py: number, rw: number, rh: number, how: Look, seed: number, off = 2): void => paper.rect(px * c, py, rw, rh, { ...how, off, seed });
    // The smaller it is, the larger its labels, until they are wider than the cabinet itself.
    const pixel = s * this.stage.view.k;
    const small = smooth(pixel, 0.5, 0.3);
    const grown = lerp(Math.min(0.8, LABEL.least / this.label.w), 1, small);
    const [wide, high] = [this.label.w * grown, this.label.h * grown];
    paper.push(x, y, lean, s);
    for (const foot of [-92, 92]) rect(foot, h / 2 + 6, 40, 30, flat('aubergine', 0), foot, 3);
    rect(0, 0, WIDE, h, flat('aubergine', 0), 3, 3);
    // The lower ones first, so that an open drawer hangs over the one below it.
    for (let j = this.fronts.length - 1; j >= 0; j--) {
      const f = this.fronts[j];
      if (!f) continue;
      const far = f.part === 'dreams' ? open : f.part === 'mouth' ? snore * 0.62 : f.part === 'own' ? out?.(f.i) ?? 0 : 0;
      if (far > 0) rect(0, f.y, 240, f.h, flat('night', 0.5), j, 1);
      if (f.part === 'dreams' && far > 0) {
        // What the night has been filed under. Nobody is going to read it.
        const up = Math.min(1, far * 1.4);
        rect(-50, f.y - 26 * up + 12, 118, 60, flat('straw', 1, 0.5), 21, 4);
        rect(48, f.y - 18 * up + 12, 116, 60, flat('snow', 1.5, 1), 22, 5);
      }
      paper.push(0, f.y + far * 46, 0, 1 + far * 0.06);
      const up = 2.5 + far * 20;
      const on = (more: number): number => up + more;
      rect(0, 0, 246, f.h, flat('pink', up, far > 0 ? 0.5 : 0.1), 30 + j, 2.5);
      if (f.part === 'eyes') {
        for (const i of [0, 1] as const) {
          const shut = clamp(lids[i]);
          const px = i ? 60 : -60;
          if (shut < 0.96) {
            put(this.eye, px, 6, flat('white', 3, 2.5));
            put(this.pupil, px + look[0] * 16, 12 + look[1] * 11, flat('aubergine', 3.4, 3));
          }
          put(this.lashes, px, lerp(-32, 24, shut), flat('aubergine', 3.8, 3));
          put(this.lid, px, lerp(-6, 18, shut), { ...flat('lilac', 5.5, 3.5), s: 1.06 });
        }
        rect(0, 40, 40, 24, flat('snow', 4, 2.5), 41);
      } else if (f.part === 'mouth') {
        put(this.pull, 0, 6, flat('aubergine', on(2), up));
        for (const cheek of [-88, 88]) put(this.pupil, cheek, -14, { ...flat('raspberry', on(0.4), up), s: 1.5 });
      } else if (f.part === 'own') {
        const label = this.labels[f.i];
        const py = 5 + (high - f.h) / 2;
        if (label) {
          rect(0, py, wide + 9, high + 7, flat('aubergine', on(0.5), up), 50 + j, 1.4);
          const card: RectLook = { ...flat('white', on(1), on(0.5)), off: 0.8, seed: j };
          if (label.em * grown * pixel < LEGIBLE) paper.rect(0, py, wide, high, card);
          else paper.print(label.texture, 0, py, wide, high, card);
        }
        put(this.pull, 0, f.h * lerp(0.33, 0.405, small), { ...flat('aubergine', on(2), up), s: Math.sqrt(f.h / 130) });
      } else {
        put(this.pull, 0, 20, flat('aubergine', on(2), up));
        rect(0, -16, 74, 30, flat('snow', on(0.8), up), 40 + j, 1.5);
      }
      paper.pop();
    }
    const top = -h / 2 - 3;
    put(this.cap, 0, top, { ...flat('marigold', 5, 0.1), c2: INK.straw, pattern: 'stripes', repeat: 62 }, side < 0);
    rect(0, top, 296, 44, flat('white', 7, 5), 12, 6);
    put(this.pom, 200 * side, top + 110, { ...flat('white', 7, 0.1), r: 0.2 * side });
    if (arm > 0) {
      const [hx, hy] = [-228 * c + mark * 12, lerp(150, -40, arm) - mark * 24];
      limb(paper, -128 * c, 20, hx, hy, 24, { c: INK.aubergine, z: z + 10 });
      paper.push(hx, hy, -0.45 + mark * 0.5);
      paper.rect(0, -38, 26, 132, { c: INK.marigold, z: z + 14, off: 1 });
      paper.rect(0, -112, 27, 24, { c: INK.raspberry, z: z + 14.4, off: 1 });
      paper.pop();
    }
    paper.pop();
  }
}
