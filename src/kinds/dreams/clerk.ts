import { along, cut, disc, pts } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { TAU, lerp, smooth, wobble } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import { limb, twos } from './common.js';

interface Clerking {
  /** -1 looks at the folder, 1 looks down at the belt. */
  readonly gaze: number;
  /** 0 at work, 1 with its head on the desk. */
  readonly sleep: number;
  readonly t: number;
  readonly z: number;
}

/** A moth of the lower civil service. The desk top is at y = 0, and it stands behind that. */
export class Clerk {
  private readonly wing: Shape;
  private readonly band: Shape;
  private readonly drop: Shape;
  private readonly pips: Shape;
  private readonly chest: Shape;
  private readonly ruff: Shape;
  private readonly head: Shape;
  private readonly visor: Shape;
  private readonly feeler: Shape;
  private readonly eye: Shape;
  private readonly glint: Shape;
  private readonly lash: Shape;
  private readonly printer: Shape;
  private readonly dial: Shape;
  private readonly wheel: Shape;

  constructor(private readonly paper: Paper, atlas: Atlas) {
    this.wing = cut(atlas, [pts('0,-70 40,-150 110,-226 206,-278 300,-286 286,-248 312,-226 284,-190 304,-160 270,-132 284,-100 246,-78 250,-40 206,-30 196,10 120,30 0,40')], 320);
    this.band = cut(atlas, [pts('40,-90 110,-182 204,-236 266,-244 258,-206 206,-196 130,-140 84,-70')], 220);
    this.drop = cut(atlas, [pts('60,-30 104,-86 168,-124 222,-120 216,-70 160,-30 100,-8')], 180);
    this.pips = cut(atlas, [pts('112,-42 120,-62 128,-46 120,-28'), pts('142,-58 152,-82 162,-62 152,-42'), pts('176,-74 188,-102 200,-78 187,-54')], 110);
    this.chest = cut(atlas, [pts('-54,-90 -40,-120 40,-120 54,-90 70,-60 58,-52 78,-24 64,-18 80,20 -80,20 -64,-18 -78,-24 -58,-52 -70,-60')], 160);
    this.ruff = cut(atlas, [pts('0,-34 24,-30 34,-40 46,-22 64,-24 62,-4 80,4 62,16 64,34 44,30 32,46 16,32 0,48 -16,32 -32,46 -44,30 -64,34 -62,16 -80,4 -62,-4 -64,-24 -46,-22 -34,-40 -24,-30')], 150);
    this.head = cut(atlas, along('M -62 -10 C -70 -52 -36 -78 0 -78 C 36 -78 70 -52 62 -10 C 54 26 30 40 0 42 C -30 40 -54 26 -62 -10 Z', 17, 1.2, 6), 150);
    this.visor = cut(atlas, [pts('-74,-6 -66,-34 -40,-48 0,-54 40,-49 66,-35 75,-6 92,16 52,4 0,0 -52,5 -93,17')], 160);
    this.feeler = cut(atlas, [pts('-4,0 0,-40 14,-80 40,-112 34,-92 56,-116 48,-92 74,-108 58,-82 86,-90 62,-68 84,-68 50,-52 24,-36 8,0')], 150);
    this.eye = cut(atlas, [disc(25, 10, 0.05, 8)], 70);
    this.glint = cut(atlas, [disc(7, 6, 0.06, 9)], 30);
    this.lash = cut(atlas, [pts('-27,-8 -14,3 0,6 14,3 27,-8 24,2 28,10 18,7 17,17 8,10 0,20 -8,10 -17,17 -18,7 -28,10 -24,2')], 80);
    this.printer = cut(atlas, [pts('-20,-118 18,-119 22,-92 48,-86 58,-60 52,-22 40,-4 -42,-2 -54,-22 -58,-62 -46,-86 -22,-92')], 130);
    // Every hole in the wheel is a letter it can print.
    this.dial = cut(atlas, [disc(30, 12, 0.03, 3), ...Array.from({ length: 7 }, (_, i) => disc(4, 6, 0.05, i).map(([x, y]): readonly [number, number] => [x + Math.cos((i / 7) * TAU) * 20, y + Math.sin((i / 7) * TAU) * 20]))], 80);
    this.wheel = cut(atlas, [disc(26, 10, 0.04, 6)], 70);
  }

  draw(x: number, y: number, size: number, { gaze, sleep, t, z }: Clerking): void {
    const { paper } = this;
    const beat = twos(t);
    const breath = wobble(beat * 0.9) * 0.02;
    const fold = 0.12 + breath + sleep * 0.34;
    const pair = (shape: Shape, ink: InkName, up: number, on: number): void => {
      const look: Look = { c: INK[ink], c2: INK[ink], z: z + up, on: on ? z + on : 0, r: sleep * 0.2 };
      paper.put(shape, 0, -60, { ...look, ry: -fold });
      paper.put(shape, 0, -60, { ...look, ry: fold, mirror: true, r: -sleep * 0.2 });
    };
    paper.push(x, y, 0, size);
    pair(this.wing, 'snow', 0, 0);
    pair(this.band, 'night', 1.5, 0.5);
    pair(this.drop, 'pink', 1.5, 0.5);
    pair(this.pips, 'aubergine', 2, 1.5);
    paper.put(this.chest, 0, -10 + sleep * 40, { c: INK.aubergine, z: z + 5, on: z });
    paper.push((gaze * 6 - 2) * (1 - sleep), lerp(-150 + Math.max(0, gaze) * 16, -44 + breath * 120, sleep), lerp(gaze < 0 ? 0.12 * gaze : 0.05 * gaze, 0.3, sleep));
    for (const side of [-1, 1]) paper.put(this.feeler, side * 24, -56, { c: INK.aubergine, z: z + 6, r: side * (0.05 + sleep * 0.9 + wobble(beat * 1.6, side) * 0.05), mirror: side < 0 });
    paper.put(this.ruff, 0, 34, { c: INK.white, z: z + 8, on: z + 5 });
    paper.put(this.head, 0, 0, { c: INK.lilac, z: z + 11, on: z + 6 });
    for (const side of [-1, 1]) {
      const ex = side * 29;
      if (sleep > 0.7) {
        paper.put(this.lash, ex, 4, { c: INK.aubergine, z: z + 12, on: z + 11, r: side * -0.08 });
        continue;
      }
      paper.put(this.eye, ex, -2, { c: INK.aubergine, z: z + 12, on: z + 11 });
      paper.put(this.glint, ex + gaze * 3 - 5, -2 + Math.max(0, gaze) * 10 - Math.max(0, -gaze) * 2, { c: INK.white, z: z + 12.5, on: z + 12 });
      if (sleep > 0.3) paper.put(this.eye, ex, lerp(-44, -8, smooth(sleep, 0.3, 0.7)), { c: INK.lilac, z: z + 13, shade: 0, s: 1.1 });
    }
    paper.put(this.visor, 0, -26, { c: INK.marigold, z: z + 20, on: z + 11 });
    paper.pop();
    paper.pop();
  }

  /** The arm is long and goes over everything. At the end of it is the label printer. */
  reach(x: number, y: number, size: number, [hx, hy]: readonly [number, number], turn: number, click: number, z: number): void {
    const { paper } = this;
    paper.push(x, y, 0, size);
    limb(paper, 62, -34, hx + Math.sin(turn) * 104, hy - Math.cos(turn) * 104, 18, { c: INK.aubergine, z });
    paper.push(hx, hy, turn);
    paper.put(this.printer, 0, 0, { c: INK.raspberry, z: z + 6 });
    paper.rect(0, -10, 74, 9, { c: INK.night, z: z + 6.5, shade: 0, off: 1 });
    paper.put(this.dial, 0, -52, { c: INK.straw, z: z + 9, on: z + 6, r: click * 2.4 });
    paper.pop();
    paper.pop();
  }

  /** One of the wheels under the belt. */
  roll(x: number, y: number, size: number, turn: number): void {
    this.paper.put(this.wheel, x, y, { c: INK.lilac, z: 14, s: size * 1.5, r: turn });
    this.paper.rect(x, y, 46 * size, 9 * size, { c: INK.night, z: 15, on: 14, r: turn, off: 1 });
  }
}
