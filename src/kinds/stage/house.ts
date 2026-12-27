import { cut, disc, pts, star } from '../../cut.js';
import { INK } from '../../ink.js';
import { clamp, glide, hash, lerp, mix3 } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import { scissors } from '../../scissors.js';
import type { Atlas, Shape } from '../../sdf.js';

/** The front of the house. The opening is 600 units high, (0, 0) is the middle of its lower edge, and it can be as wide as the window likes. */

/** How wide the towers at either side are, how high everything over the opening is, and everything under it. */
export const TOWER = 74;
export const OVER = 196;
export const UNDER = 86;
/** How far the gable stands out towards the eye. */
export const GABLE = 58;
const BEAM = 80;
const PLEATS = 7;
/** What an open curtain still takes up on either side. */
const DRAWN = 42;

const BOARD = INK.cornflower;
const DEEP = mix3(INK.cornflower, INK.night, 0.5);
const FOLD = mix3(INK.poppy, INK.beetroot, 0.55);

interface Evening {
  readonly wide: number;
  /** How high the board under the stage is, `UNDER` or more. */
  readonly under: number;
  /** What the house is called. It is written over the stage. */
  readonly sign: (x: number, y: number, room: number) => number;
  /** 0 shut, 1 open. */
  readonly curtain: number;
  /** How dark it is, 0 to 1. The footlights are lit by then. */
  readonly dark: number;
  readonly t: number;
}

export class House {
  private readonly pelmet: Shape;
  private readonly trim: Shape;
  private readonly tassel: Shape;
  private readonly gable: Shape;
  private readonly inner: Shape;
  private readonly medal: Shape;
  private readonly star: Shape;
  private readonly bead: Shape;
  private readonly finial: Shape;
  private readonly foot: Shape;
  private readonly alcove: Shape;
  private readonly parapet: Shape;
  private readonly drape: Shape;
  private readonly shell: Shape;
  private readonly rib: Shape;
  private readonly hood: Shape;
  private readonly mouth: Shape;

  constructor(atlas: Atlas) {
    const curve = (d: string, res: number, step = 14, seed = 1): Shape => cut(atlas, scissors(d, step, 0.6, seed), res);
    this.pelmet = curve('M -51 -42 L 51 -42 L 51 -6 C 40 22 22 36 0 38 C -22 36 -40 22 -51 -6 Z', 170, 13, 2);
    this.trim = curve('M -51 -8 C -40 20 -22 34 0 36 C 22 34 40 20 51 -8 L 51 6 C 40 34 22 48 0 50 C -22 48 -40 34 -51 6 Z', 170, 13, 3);
    this.tassel = cut(atlas, [pts('-6,-14 6,-14 8,-2 5,2 10,26 4,22 0,28 -4,22 -10,26 -5,2 -8,-2')], 60);
    this.gable = curve('M -232 0 L -236 -22 C -206 -26 -200 -54 -170 -54 C -150 -54 -146 -36 -128 -40 C -96 -50 -84 -112 0 -116 C 84 -112 96 -50 128 -40 C 146 -36 150 -54 170 -54 C 200 -54 206 -26 236 -22 L 232 0 Z', 460, 17, 4);
    this.inner = curve('M -118 -8 C -96 -28 -72 -88 0 -92 C 72 -88 96 -28 118 -8 Z', 240, 15, 5);
    this.medal = cut(atlas, [star(14, 40, 30, 0.03, 6)], 110);
    this.star = cut(atlas, [star(5, 16, 7, 0.05, 7)], 50);
    this.bead = cut(atlas, [disc(9, 9, 0.05, 8)], 36);
    this.finial = curve('M -22 0 L -20 -9 L -9 -14 C -30 -24 -26 -50 -6 -53 L -4 -62 L 4 -62 L 6 -53 C 26 -50 30 -24 9 -14 L 20 -9 L 22 0 Z', 90, 7, 9);
    this.foot = cut(atlas, [pts('-34,14 -34,2 -26,-2 -24,-14 24,-14 26,-2 34,2 34,14', 0.8, 10)], 80);
    this.alcove = curve('M -34 60 L -34 -26 C -32 -56 -14 -66 0 -66 C 14 -66 32 -56 34 -26 L 34 60 Z', 140, 12, 11);
    this.parapet = curve('M -46 -26 L 46 -26 L 46 -14 L 41 -12 C 42 14 26 30 0 32 C -26 30 -42 14 -41 -12 L -46 -14 Z', 130, 12, 12);
    this.drape = curve('M -46 -40 C -20 -48 20 -48 46 -40 L 50 -14 L 36 -24 L 24 -8 L 10 -22 L 0 -6 L -10 -22 L -24 -8 L -36 -24 L -50 -14 Z', 130, 12, 13);
    this.shell = curve('M -13 4 L -26 -14 C -28 -26 -18 -34 0 -36 C 18 -34 28 -26 26 -14 L 13 4 Z', 80, 9, 14);
    this.rib = cut(atlas, [pts('-2,2 -3,-31 3,-31 2,2')], 44);
    this.hood = curve('M -58 4 C -60 -30 -34 -52 0 -54 C 34 -52 60 -30 58 4 Z', 140, 13, 15);
    this.mouth = curve('M -44 6 C -44 -20 -26 -38 0 -40 C 26 -38 44 -20 44 6 Z', 110, 12, 16);
  }

  /** The box it all happens in. */
  back(paper: Paper, wide: number, under: number): void {
    paper.rect(0, -300 + (under - BEAM) / 2, wide + TOWER * 2 - 10, 600 + BEAM + under - 10, { c: INK.aubergine, z: 44, shade: 1.3 });
  }

  /** Everything in front of the actors. */
  front(paper: Paper, evening: Evening, goose: (where: 'left' | 'right' | 'prompter' | 'roof', x: number, y: number) => void): void {
    const { wide, under, sign, curtain, dark, t } = evening;
    const edge = wide / 2;
    this.curtains(paper, edge, curtain);

    // Everything on the front hides whoever is on the roof and has just ducked.
    const crown = clamp(wide / 600, 0.86, 1.1);
    goose('roof', -168 * crown, -600 - BEAM - 26 * crown);

    // ------------------------------------------------ the boxes
    const board: Look = { c: BOARD, z: 46 };
    for (const side of [-1, 1] as const) {
      const x = side * (edge + TOWER / 2);
      paper.rect(x, -290 + (under - BEAM) / 2, TOWER, 600 + BEAM + under - 20, { ...board, seed: side + 3 });
      paper.rect(x - side * (TOWER / 2 - 5), -300, 7, 590, { c: INK.straw, z: 48, on: 46 });
      this.tower(paper, x, side, goose);
    }
    paper.rect(0, -600 - BEAM / 2, wide + TOWER * 2 + 12, BEAM, { ...board, z: 50, seed: 2 });
    paper.rect(0, -604, wide + 8, 8, { c: INK.straw, z: 52, on: 50 });
    paper.rect(0, -600 - BEAM + 5, wide + TOWER * 2 + 26, 13, { c: INK.straw, z: 54, on: 50, seed: 5 });

    // ------------------------------------------------ what hangs from the beam
    const many = Math.max(4, Math.round(wide / 98));
    const s = wide / many / 100;
    for (let i = 0; i < many; i++) {
      const x = -edge + (i + 0.5) * s * 100;
      paper.put(this.trim, x, -572, { c: INK.straw, z: 41, s, seed: i });
      paper.put(this.pelmet, x, -572, { c: i % 2 ? FOLD : INK.poppy, z: 43, on: 41, s, seed: i });
      if (i) paper.put(this.tassel, x - s * 50, -556, { c: INK.straw, z: 45, on: 43, s: 1.1, r: Math.sin(t * 1.1 + i) * 0.05 });
    }

    // ------------------------------------------------ the name, the stars and the gable
    const half = sign(0, -600 - BEAM / 2 + 6, wide - 70) / 2;
    for (const side of [-1, 1]) for (let x = edge - 12, i = 0; x > half + 34; x -= 54, i++)
      paper.put(i % 2 ? this.bead : this.star, side * x, -634, { c: i % 2 ? INK.poppy : INK.white, z: 52, on: 50, seed: i });
    paper.push(0, -600 - BEAM + 8, 0, crown);
    paper.put(this.gable, 0, 0, { c: INK.straw, z: GABLE, on: 50 });
    paper.put(this.inner, 0, 0, { c: INK.white, z: 60, on: GABLE });
    paper.put(this.medal, 0, -42, { c: INK.poppy, z: 63, on: 60, r: 0.05 });
    paper.put(this.star, 0, -41, { c: INK.white, z: 65, on: 63, s: 1.35 });
    for (const side of [-1, 1]) paper.put(this.bead, side * 172, -28, { c: INK.poppy, z: 60, on: GABLE, s: 1.25 });
    paper.pop();

    // ------------------------------------------------ under the stage
    paper.rect(0, under / 2 - 2, wide + TOWER * 2 + 12, under, { ...board, z: 50, seed: 8 });
    paper.rect(0, 1, wide + TOWER * 2 + 22, 11, { c: INK.straw, z: 54, on: 50, seed: 9 });
    paper.rect(0, under - 5, wide + TOWER * 2 + 22, 13, { c: DEEP, z: 53, on: 50, seed: 10 });
    const panels = 2 * Math.max(2, Math.round(wide / 230));
    for (let i = 0; i < panels; i++) {
      const w = (wide + TOWER * 2 - 20) / panels;
      const x = (i - (panels - 1) / 2) * w;
      paper.rect(x, under / 2 + 2, w - 18, 40, { c: DEEP, z: 51, on: 50, shade: 0.4, seed: i });
      paper.put(this.star, x, under / 2 + 3, { c: INK.straw, z: 53, on: 51, s: 0.8, seed: i });
    }
    const lamps = Math.max(4, 2 * Math.round(wide / 170));
    for (let i = 0; i < lamps; i++) {
      const x = (i - (lamps - 1) / 2) * ((wide - 40) / lamps);
      if (Math.abs(x) < 66) continue;
      const lit = dark > 0.4 && hash(Math.floor(t * 6) + i * 31, 4) > 0.12;
      const c = mix3(INK.lilac, lit ? INK.straw : INK.marigold, dark);
      paper.put(this.shell, x, -1, { c, z: 57, on: 50, seed: i });
      for (const r of [-0.55, 0, 0.55]) paper.put(this.rib, x, 0, { c: lit ? INK.white : INK.snow, z: 58, on: 57, r, s: 0.92 });
    }
    paper.put(this.hood, 0, 0, { c: INK.poppy, z: 58, on: 50 });
    paper.put(this.mouth, 0, 0, { c: INK.aubergine, z: 59, on: 58, shade: 0 });
    goose('prompter', 0, 6);
    paper.rect(0, 4, 122, 12, { c: INK.straw, z: 64, on: 54, seed: 12 });
  }

  private curtains(paper: Paper, edge: number, open: number): void {
    const u = glide(open);
    const whole = lerp(edge + 6, DRAWN, u);
    const w = whole / PLEATS;
    for (const side of [-1, 1]) {
      for (let i = PLEATS - 1; i >= 0; i--) {
        const x = side * (edge - (i + 0.5) * w);
        const sway = Math.sin(u * Math.PI) * side * (i / PLEATS) * 0.05;
        const look = { z: 33 + (i % 2) * 3, on: 6, r: sway, seed: i };
        paper.rect(x, -300, w * 1.25 + 2, 604, { ...look, c: i % 2 ? FOLD : INK.poppy });
        paper.rect(x, -34, w * 1.25 + 2, 15, { ...look, c: INK.straw, shade: 0, z: look.z + 0.5 });
      }
      if (open < 0.98) continue;
      paper.rect(side * (edge - DRAWN / 2), -214, DRAWN + 8, 13, { c: INK.straw, z: 40, on: 36, off: 1, seed: 3 });
      paper.put(this.tassel, side * (edge - DRAWN / 2 - 12), -196, { c: INK.straw, z: 41, on: 36, s: 1.25 });
    }
  }

  private tower(paper: Paper, x: number, side: -1 | 1, goose: (where: 'left' | 'right', x: number, y: number) => void): void {
    const pole = (y: number, h: number): void => {
      paper.rect(x, y, 28, h, { c: INK.white, c2: INK.poppy, pattern: 'stripes', repeat: 40, z: 52, on: 46, seed: side + 6 });
      for (const [end, up] of [[y - h / 2, -1], [y + h / 2, 1]] as const) paper.put(this.foot, x, end + up * 4, { c: INK.straw, z: 55, on: 46, s: 0.84, r: up < 0 ? Math.PI : 0 });
    };
    pole(-118, 188);
    pole(-498, 122);
    paper.put(this.alcove, x, -334, { c: INK.aubergine, z: 47, on: 46, s: 0.9, shade: 0 });
    goose(side < 0 ? 'left' : 'right', x, -284);
    paper.put(this.parapet, x, -270, { c: INK.straw, z: 57, on: 46, s: 0.8 });
    paper.put(this.bead, x, -268, { c: INK.poppy, z: 59, on: 57 });
    paper.put(this.drape, x, -382, { c: INK.poppy, z: 56, on: 46, s: 0.76 });
    paper.put(this.star, x, 40, { c: INK.white, z: 56, on: 46, s: 1.1 });
    paper.put(this.finial, x, -600 - BEAM + 2, { c: INK.straw, z: 52, on: 0 });
  }
}
