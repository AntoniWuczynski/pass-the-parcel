import type { Shape } from '../../sdf.js';
import type { Atlas } from '../../sdf.js';
import { INK } from '../../ink.js';
import { type RGB, clamp, lerp } from '../../math.js';
import type { Look, Paper } from '../../paper.js';
import { CURL, DARK, DEEP, LIT, type Leaves, SHADE, VEIN, one } from './marble.js';

type Put = (shape: Shape, x: number, y: number, c: RGB, z: number, on?: number, more?: Look) => void;

/** Curls: x, y, turn, size, paper. Later ones lie over earlier ones. */
const CURLS: readonly (readonly [number, number, number, number, RGB])[] = [
  [150, -386, 0.42, 1.15, VEIN], [40, -408, 0.2, 1.3, LIT], [-80, -404, -0.06, 1.3, VEIN], [-190, -352, -0.42, 1.25, LIT],
  [-160, 62, 1.8, 0.86, VEIN], [-222, 58, 1.62, 0.92, LIT],
  [-112, -20, 1.9, 1, VEIN], [-172, -28, 1.78, 1.08, LIT], [-236, -40, 1.62, 1.1, VEIN],
  [-64, -132, 2, 0.98, SHADE], [-126, -124, 1.92, 1.12, LIT], [-188, -112, 1.8, 1.16, VEIN], [-250, -104, 1.62, 1.08, LIT],
];

/** Two rows of laurel leaves from the nape to the forehead. */
const CROWN: readonly (readonly [number, number, number])[] = Array.from({ length: 18 }, (_, i) => {
  const t = Math.floor(i / 2) / 8.6;
  const u = 1 - t;
  const x = u * u * -292 + 2 * u * t * -120 + t * t * 246;
  const y = u * u * -96 + 2 * u * t * -300 + t * t * -312;
  const along = Math.atan2(2 * u * -204 + 2 * t * -12, 2 * u * 172 + 2 * t * 366);
  return [x, y, along + (i % 2 ? 0.42 : -0.5)] as const;
});

interface BustPose {
  /** 0 shut, 1 as far as it goes. */
  readonly open?: number;
  /** Sideways grinding. */
  readonly chew?: number;
  /** Where the eye looks, each -1 to 1. */
  readonly gaze?: readonly [number, number];
  /** 0 the shoulders are where they should be, 1 they have dropped out of the picture. */
  readonly fall?: number;
  /** 0 to 1 while something goes down the throat, -1 when nothing does. */
  readonly gulp?: number;
  /** Drawn on the tongue, behind the jaw. */
  readonly inside?: () => void;
}

/** A marble head with an appetite. Cut round its ear, facing right, about 700 units from laurel to chin. */
export class Bust {
  private readonly skull: Shape;
  private readonly jaw: Shape;
  private readonly jawShade: Shape;
  private readonly hair: Shape;
  private readonly cheek: Shape;
  private readonly curl: Shape;
  private readonly ear: Shape;
  private readonly earCut: Shape;
  private readonly mouth: Shape;
  private readonly tongue: Shape;
  private readonly tooth: Shape;
  private readonly socket: Shape;
  private readonly eye: Shape;
  private readonly pupil: Shape;
  private readonly lid: Shape;
  private readonly nostril: Shape;
  private readonly wing: Shape;
  private readonly neck: Shape;
  private readonly neckShade: Shape;
  private readonly lump: Shape;
  private readonly chest: Shape;
  private readonly collar: Shape;
  private readonly cloth: Shape;
  private readonly folds: Shape;
  private readonly creases: Shape;

  constructor(atlas: Atlas, private readonly leaves: Leaves) {
    const all = (list: string, res: number): Shape => one(atlas, list, res);
    this.skull = all('96,150 104,120 300,122 340,114 348,94 324,74 330,54 396,50 420,24 408,-16 378,-74 344,-124 320,-152 330,-198 318,-262 288,-326 150,-396 -40,-406 -190,-346 -268,-220 -278,-60 -236,80 -150,170 -20,168', 420);
    this.jaw = all('60,96 300,118 334,128 340,150 314,174 320,196 338,222 326,264 280,290 172,266 34,200 -14,120', 260);
    this.jawShade = all('-14,120 60,96 196,112 150,176 196,226 172,266 34,200', 160);
    this.hair = all('306,-314 268,-372 172,-420 40,-442 -104,-428 -220,-366 -292,-254 -312,-118 -292,14 -250,108 -204,172 -190,118 -166,158 -150,92 -112,122 -112,50 -64,70 -78,-2 -40,-70 14,-104 40,-30 66,-6 80,-66 112,-120 128,-190 196,-214 208,-268 262,-250 264,-300 306,-268', 420);
    this.cheek = all('66,-10 110,-100 176,-112 164,-60 208,-8 168,62 196,122 104,120 96,150 -20,168 -150,170 -200,120 -120,40 -40,40', 240);
    this.curl = all('0,0 16,-26 48,-38 92,-30 122,-6 92,-12 66,-4 88,14 54,14 24,18', 90);
    this.ear = all('-40,-46 -16,-80 26,-78 48,-44 38,-2 20,24 16,58 -10,66 -28,44 -22,12', 130);
    this.earCut = all('-22,-42 -2,-62 22,-56 30,-34 14,-44 -2,-36 6,-14 -6,4 6,20 0,40 -12,14 -14,-12', 80);
    this.mouth = all('70,80 304,80 304,132 288,170 286,236 200,246 96,206', 160);
    this.tongue = all('96,20 150,-26 214,-34 262,-18 280,10 240,40 120,44', 110);
    this.tooth = all('-18,-20 18,-22 16,16 -14,18', 40);
    this.socket = all('176,-176 250,-188 316,-176 322,-152 300,-122 268,-96 214,-94 186,-124', 130);
    this.eye = all('194,-128 226,-158 270,-160 298,-138 284,-112 246,-100 212,-104', 110);
    this.pupil = all('-15,-17 6,-21 18,-4 12,17 -6,20 4,2 -4,-8', 50);
    this.lid = all('180,-138 212,-176 270,-182 318,-160 304,-136 268,-150 226,-146 196,-122', 110);
    this.nostril = all('342,40 356,22 380,28 384,42 362,48', 50);
    this.wing = all('322,52 312,22 330,-6 352,2 344,24 356,46', 60);
    this.neck = all('-196,60 -182,220 -196,340 -60,430 90,420 178,330 156,250 170,150 40,60', 240);
    this.neckShade = all('-196,60 -182,220 -196,340 -60,430 -10,424 -44,318 36,300 150,250 168,170 40,60', 220);
    this.lump = all('-30,-40 20,-34 40,0 22,36 -30,40', 60);
    this.chest = all('-130,262 -210,284 -306,330 -356,416 -368,640 420,640 406,436 348,342 240,290 150,262 70,344 -44,344', 300);
    this.collar = all('-150,258 -44,336 72,334 160,254 190,276 78,376 -50,380 -186,276', 180);
    this.cloth = all('-368,640 -362,420 -316,322 -204,276 -150,302 -112,378 -8,470 150,540 414,588 420,640', 300);
    this.folds = all('-316,322 -262,298 -236,392 -150,500 0,590 130,640 20,640 -130,570 -244,470 -306,392', 220);
    this.creases = all('-204,276 -176,288 -146,382 -44,484 110,560 300,606 300,622 90,586 -72,510 -178,404', 220);
  }

  draw(paper: Paper, x: number, y: number, s: number, { open = 0, chew = 0, gaze = [0, 0], fall = 0, gulp = -1, inside }: BustPose): void {
    // Small copies throw small shadows.
    const near = Math.min(1, s);
    const put: Put = (shape, px, py, c, z, on = 0, more) => paper.put(shape, px, py, { ...more, c, z: z * near, on: on * near });
    paper.push(x, y, 0, s);
    if (gulp >= 0) put(this.lump, 150 + 10 * gulp, lerp(190, 330, gulp), LIT, 9, 8);
    put(this.neck, 0, 0, LIT, 10);
    put(this.neckShade, 0, 0, SHADE, 10.5, 10);
    if (fall < 1) this.dress(put, fall * 900);

    const drop = open * 118;
    const lean = { r: open * 0.05 };
    put(this.mouth, 0, 0, DARK, 11, 10);
    for (const [tx, ts, tr] of [[158, 0.86, 0.03], [196, 1, -0.02], [234, 1.06, 0.04], [274, 0.96, -0.05]] as const) put(this.tooth, tx, 136, LIT, 12, 11, { s: ts, r: tr });
    for (const [tx, ts, tr] of [[176, 0.8, 3.1], [214, 0.9, 3.2]] as const) put(this.tooth, tx, 112 + drop, VEIN, 12, 11, { s: ts, r: tr });
    put(this.tongue, 0, 118 + drop, INK.poppy, 13, 11);
    inside?.();
    put(this.jaw, chew, drop, LIT, 18, 11, lean);
    put(this.jawShade, chew, drop, SHADE, 18.5, 18, lean);

    put(this.skull, 0, 0, LIT, 20, 12);
    put(this.cheek, 0, 0, SHADE, 20.5, 20);
    put(this.wing, 0, 0, SHADE, 20.6, 20);
    put(this.nostril, 0, 0, DEEP, 20.8, 20);
    put(this.socket, 0, 0, DEEP, 20.6, 20);
    put(this.eye, 0, 0, LIT, 21.4, 20.6);
    put(this.pupil, 252 + clamp(gaze[0], -1, 1) * 22, -128 + clamp(gaze[1], -1, 1) * 12, DEEP, 21.6, 21.4, { shade: 0.5 });
    put(this.lid, 0, 0, LIT, 24, 21);
    put(this.hair, 0, 0, CURL, 23, 20);
    for (const [lx, ly, r, ls, c] of CURLS) put(this.curl, lx, ly, c, 25, 23, { r, s: ls });
    put(this.ear, 34, -6, LIT, 27, 23);
    put(this.earCut, 34, -6, DEEP, 27.4, 27);
    for (const [lx, ly, r] of CROWN) this.leaves.put(paper, lx, ly, r, 1.12, 31 * near, 25 * near);
    paper.pop();
  }

  /** A toga, thrown over one shoulder. */
  private dress(put: Put, y: number): void {
    put(this.chest, 0, y, VEIN, 12, 5);
    put(this.collar, 0, y, LIT, 14, 12);
    put(this.cloth, 0, y, LIT, 20, 12);
    put(this.folds, 0, y, SHADE, 20.5, 20);
    put(this.creases, 0, y, DEEP, 20.6, 20);
  }
}
