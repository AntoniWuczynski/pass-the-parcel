import { type Outline, cut, disc, pts, toPath } from '../../cut.js';
import { HEX, INK } from '../../ink.js';
import { type RGB, mix3 } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';

/** The judge. Drawn around the bridge of the nose at (0, 0), about 850 units from crown to chin. */

export type Mouth = 'tight' | 'smug' | 'sour';

/** Everything in the face that moves. Heights go up, tilts are in radians, inner ends down. */
export interface Mood {
  lookX: number;
  lookY: number;
  /** Turns the head a little to either side by sliding the features across it. */
  turn: number;
  nod: number;
  browL: number;
  browR: number;
  tiltL: number;
  tiltR: number;
  /** 0 wide open, 1 shut. */
  lid: number;
  /** How far up the face the red has come. */
  flush: number;
}

const SKULL = '-150,-424 -60,-448 60,-446 156,-416 226,-342 252,-236 246,-130 252,-40 278,50 312,140 326,232 306,312 236,366 132,362 92,398 -84,402 -128,364 -238,370 -312,314 -330,226 -314,132 -280,46 -256,-50 -250,-140 -256,-240 -228,-344';
const SHADE = '60,-446 156,-416 226,-342 252,-236 246,-130 252,-40 278,50 312,140 326,232 306,312 236,366 132,362 92,398 24,399 46,330 14,262 34,200 30,20 22,-110 74,-226 38,-330';
const EAR = '16,-74 -30,-104 -72,-90 -88,-40 -80,16 -54,64 -18,84 14,54';
const HOLE = '4,-48 -30,-72 -58,-52 -62,-14 -40,6 -48,28 -24,44 -8,10 -26,-14 -8,-30';
const TUFT = '-196,-392 -262,-452 -254,-404 -326,-430 -294,-368 -366,-358 -306,-318 -360,-280 -300,-268 -334,-212 -278,-210 -290,-146 -246,-116 -226,-190 -224,-300';
const STRANDS = [
  '-236,-306 -150,-398 -10,-430 118,-404 190,-352 112,-393 -10,-418 -142,-386',
  '-238,-276 -176,-346 -50,-392 70,-388 150,-352 212,-286 142,-341 66,-376 -48,-380 -166,-332',
  '-234,-240 -186,-300 -90,-344 14,-344 86,-318 14,-333 -86,-331 -174,-284',
];
const BROW = '-8,26 -16,-24 6,-44 40,-34 48,-56 86,-42 102,-68 136,-48 160,-72 186,-46 226,-62 216,-30 252,-26 226,-4 246,20 204,14 150,28 92,36 28,42';
const EYE = '-74,8 -50,-34 0,-48 48,-40 78,-4 54,32 0,44 -48,34';
const LID = '-88,12 -84,-36 -46,-72 12,-80 62,-64 92,-20 94,8 44,16 -34,18';
const BAGS = [
  '-86,10 -72,92 -20,130 46,122 94,72 100,0 42,28 -34,32',
  '-82,4 -66,62 -16,94 44,86 86,46 94,-6 42,22 -34,26',
  '-78,-2 -56,36 -10,58 44,50 80,20 90,-12 42,16 -34,20',
];
const NOSE = '-20,-130 26,-134 44,-10 92,86 100,140 56,172 2,188 -64,170 -104,134 -90,80 -40,-8';
const NOSE_SIDE = '26,-134 44,-10 92,86 100,140 56,172 2,188 22,120 8,40 14,-60';
const NOSTRIL = '-20,6 -4,-12 18,-8 24,6 4,12';
const FOLD = '-94,112 -146,178 -160,246 -144,306 -138,244 -124,188';
const MOUTHS: Record<Mouth, string> = {
  tight: '-64,7 -34,-5 8,-7 46,-6 66,4 36,7 -4,6 -38,10',
  smug: '-66,8 -20,4 28,-2 58,-12 80,-27 79,-9 54,7 10,14 -38,14',
  sour: '-92,40 -74,2 -36,-18 -4,-6 28,-20 70,0 94,44 62,18 30,2 -2,14 -38,4 -66,20',
};
const LIP = '-34,0 32,-3 20,10 -18,11';
const CREASE = '-5,-34 5,-36 7,30 0,40 -6,28';
const WRINKLE = '-110,6 -40,-6 50,-8 116,4 50,-1 -40,2';

const COAT = '-120,320 -250,232 -410,238 -540,320 -604,500 -660,1300 660,1300 604,500 540,320 410,238 250,232 120,320 0,470';
const SHIRT = '-150,380 150,376 60,1000 -60,1000';
const LAPEL = '-196,300 -262,420 -214,508 -252,540 -60,1080 -20,1000 -130,470';
const WING = '6,412 -120,360 -216,288 -262,346 -204,478 -92,516';
const KNOT = '-50,408 50,406 34,486 -30,488';
const TIE = '-32,484 34,482 84,980 0,1060 -84,980';

const PALM = '-58,-12 58,-16 82,50 78,112 -74,116 -80,46';
const FINGER = '-19,-16 19,-16 22,56 16,100 0,112 -15,101 -21,56';
const NAIL = '-11,68 11,67 12,92 0,102 -11,92';
const THUMB = '-20,-10 20,-12 24,50 14,86 -4,94 -20,80 -24,44';
const CUFF = '-86,-74 84,-80 78,6 -80,10';
const SLEEVE = '-104,-900 116,-900 100,-58 -98,-54';
const FIST = '-62,-50 50,-58 70,-10 62,60 -44,66 -72,20';
const GRIP = '-46,-15 40,-17 50,0 40,16 -44,15 -52,0';

const DARK = INK.aubergine;
const SHADOWED = mix3(INK.mint, INK.leaf, 0.34);
const HOOD = mix3(INK.mint, INK.lilac, 0.42);
const BAG_INKS = [mix3(INK.lilac, INK.white, 0.34), INK.lilac, mix3(INK.lilac, INK.aubergine, 0.32)] as const;
const FINGERS = [[-57, 0.86, 0.08], [-19, 1.02, 0.02], [20, 0.98, -0.03], [58, 0.76, -0.1]] as const;

const TWEED = { c: INK.night, c2: mix3(INK.night, INK.petrol, 0.6), pattern: 'zigzag', repeat: 34 } as const;

/** Close to the table, so that shadows stay put near the edge of the window, however far the piece stands off. */
export const lie = (z: number, drop: number): { readonly z: number; readonly on: number } => ({ z, on: z - drop });

/** One sleepless eye, looking to the right or left, printed 180 units wide. */
export const printEye = (c: CanvasRenderingContext2D, look: number): void => {
  const layers: readonly (readonly [string, string, number, number])[] = [
    [BAGS[0] ?? '', HEX.lilac, 0, 16],
    [BAGS[2] ?? '', HEX.aubergine, 0, 16],
    [EYE, HEX.white, 0, 0],
    ['-24,-10 -8,-25 12,-23 25,-6 20,14 2,25 -17,18', HEX.night, look * 30, 4],
    [LID, HEX.bottle, 0, -20],
    [BROW, HEX.night, -86, -84],
  ];
  for (const [shape, ink, x, y] of layers) {
    c.save();
    c.translate(x, y);
    c.fillStyle = ink;
    c.fill(toPath([pts(shape)]));
    c.restore();
  }
};

export class Judge {
  private readonly shapes: Record<'skull' | 'shade' | 'ear' | 'hole' | 'tuft' | 'brow' | 'eye' | 'pupil' | 'lid' | 'nose' | 'side' | 'nostril' | 'fold' | 'lip' | 'crease' | 'wrinkle' | 'coat' | 'shirt' | 'lapel' | 'wing' | 'knot' | 'tie' | 'palm' | 'finger' | 'nail' | 'thumb' | 'cuff' | 'sleeve' | 'fist' | 'grip' | Mouth, Shape>;
  private readonly strands: readonly Shape[];
  private readonly bags: readonly Shape[];

  constructor(atlas: Atlas) {
    const shape = (list: string, res: number, by = 1.2): Shape => cut(atlas, [pts(list, by, list.length)], res);
    this.shapes = {
      skull: shape(SKULL, 420), shade: shape(SHADE, 420, 0), ear: shape(EAR, 120), hole: shape(HOLE, 90), tuft: shape(TUFT, 200),
      brow: shape(BROW, 200), eye: shape(EYE, 120), pupil: cut(atlas, [disc(25, 9, 0.06, 4)], 60), lid: shape(LID, 130),
      nose: shape(NOSE, 220), side: shape(NOSE_SIDE, 220, 0), nostril: shape(NOSTRIL, 44), fold: shape(FOLD, 130), lip: shape(LIP, 50), crease: shape(CREASE, 60), wrinkle: shape(WRINKLE, 140, 0.5),
      tight: shape(MOUTHS.tight, 120, 0.4), smug: shape(MOUTHS.smug, 120, 0.4), sour: shape(MOUTHS.sour, 130, 0.4),
      coat: shape(COAT, 300), shirt: shape(SHIRT, 200), lapel: shape(LAPEL, 220), wing: shape(WING, 160), knot: shape(KNOT, 70), tie: shape(TIE, 180),
      palm: shape(PALM, 110), finger: shape(FINGER, 90), nail: shape(NAIL, 32, 0.4), thumb: shape(THUMB, 80), cuff: shape(CUFF, 100), sleeve: shape(SLEEVE, 240), fist: shape(FIST, 100), grip: shape(GRIP, 70),
    };
    this.strands = STRANDS.map((s) => shape(s, 260, 0.6));
    this.bags = BAGS.map((s) => shape(s, 130));
  }

  /** Coat, collar and tie. The head goes on top, the wings of the collar over that. */
  body(paper: Paper): void {
    const s = this.shapes;
    paper.put(s.coat, 0, 0, { ...TWEED, ...lie(1, 14) });
    paper.put(s.shirt, 0, 0, { c: INK.snow, ...lie(1.5, 1) });
    for (const mirrored of [false, true]) paper.put(s.lapel, 0, 0, { c: INK.night, ...lie(2, 5), mirror: mirrored });
    paper.put(s.tie, 0, 0, { c: INK.poppy, ...lie(2, 4) });
  }

  collar(paper: Paper): void {
    const s = this.shapes;
    for (const mirrored of [false, true]) paper.put(s.wing, 0, 0, { c: INK.white, ...lie(6, 10), mirror: mirrored, seed: mirrored ? 3 : 8 });
    paper.put(s.knot, 0, 0, { c: INK.poppy, ...lie(7, 6) });
  }

  head(paper: Paper, m: Mood, mouth: Mouth): void {
    const s = this.shapes;
    const line = mix3(SHADOWED, INK.bottle, 0.42);
    const t = m.turn;
    paper.push(0, 330, m.nod);
    paper.push(0, -330);
    this.bust(paper, t, INK.mint, SHADOWED, line, 1);
    if (m.flush > 0.01) {
      const level = 430 - m.flush * 900;
      paper.clip(-420, level, 840, 1000);
      this.bust(paper, t, INK.pink, mix3(INK.pink, INK.raspberry, 0.42), INK.raspberry, 0.2);
      paper.clip();
    }
    const fold = mix3(line, INK.raspberry, m.flush);
    this.strands.forEach((strand, i) => paper.put(strand, -t * 12, 0, { c: DARK, ...lie(3.6, 3 + i) }));
    paper.put(s.wrinkle, t * 18 + 8, -238, { c: line, ...lie(3.2, 0.5) });

    const face = t * 26;
    for (const mirrored of [false, true]) paper.put(s.fold, t * 24, 0, { c: fold, ...lie(3.2, 0.8), mirror: mirrored });
    for (const side of [-1, 1]) {
      const x = side * 122 + face;
      const y = -30;
      const mirrored = side < 0;
      this.bags.forEach((bag, i) => paper.put(bag, x, y + 16, { c: BAG_INKS[i], ...lie(3.6 + i * 0.3, 4), mirror: mirrored }));
      paper.put(s.eye, x, y, { c: INK.white, ...lie(4.6, 3), mirror: mirrored });
      paper.put(s.pupil, x + m.lookX * 38, y + 2 + m.lookY * 17, { c: DARK, ...lie(4.8, 0.8) });
      paper.put(s.lid, x, y - 34 + m.lid * 58, { c: HOOD, ...lie(5, 5), mirror: mirrored });
    }
    for (const side of [-1, 1]) paper.put(s.crease, t * 34 + side * 15, -190, { c: line, ...lie(3.2, 0.8), r: side * 0.14 });
    paper.put(s.brow, 24 + face, -106 - m.browR, { c: DARK, ...lie(5.5, 13), r: -m.tiltR });
    paper.put(s.brow, -24 + face, -106 - m.browL, { c: DARK, ...lie(5.5, 13), r: m.tiltL, mirror: true });

    paper.put(s[mouth], t * 36, 262, { c: DARK, ...lie(3.4, 1.2), s: 1.2 });
    paper.put(s.lip, t * 36, mouth === 'sour' ? 324 : 302, { c: line, ...lie(3.2, 0.8) });
    paper.pop();
    paper.pop();
  }

  /** Apart from the head, because it hangs over whatever comes out of the mouth. */
  nose(paper: Paper, m: Mood): void {
    const s = this.shapes;
    paper.push(0, 330, m.nod);
    paper.push(0, -330);
    const nx = m.turn * 52;
    paper.put(s.nose, nx, 0, { c: INK.raspberry, ...lie(5.5, 13) });
    paper.put(s.side, nx, 0, { c: mix3(INK.raspberry, INK.beetroot, 0.5), ...lie(5.6, 0.4) });
    for (const side of [-1, 1]) paper.put(s.nostril, nx + side * 46, 152, { c: INK.beetroot, ...lie(5.7, 0.4), mirror: side < 0 });
    paper.pop();
    paper.pop();
  }

  /** The bare head: once in its own colour, and again in red up to wherever the temper has risen. */
  private bust(paper: Paper, t: number, light: RGB, dark: RGB, deep: RGB, shade: number): void {
    const s = this.shapes;
    for (const side of [-1, 1]) {
      const mirrored = side > 0;
      const x = side * 258 - t * 16;
      paper.put(s.ear, x, -34, { c: mirrored ? dark : light, ...lie(2, 14), mirror: mirrored, shade });
      paper.put(s.hole, x, -34, { c: mirrored ? deep : dark, ...lie(2.2, 1), mirror: mirrored, shade });
      paper.put(s.tuft, -t * 10, 0, { c: DARK, ...lie(2.5, 14), mirror: mirrored, shade });
    }
    paper.put(s.skull, 0, 0, { c: light, ...lie(3, 14), shade });
    paper.put(s.shade, 0, 0, { c: dark, ...lie(3.1, 0.4), shade: shade * 0.5 });
  }

  /** Resting on the desk. The fingers point down before `turn`, and `lift` says how far each is off the table. */
  hand(paper: Paper, x: number, y: number, turn: number, scale: number, up: number, lift: (finger: number) => number): void {
    const s = this.shapes;
    const z = 9 + up;
    paper.push(x, y, turn, scale);
    paper.put(s.sleeve, 0, 0, { ...TWEED, ...lie(z + 1, 12 + up) });
    paper.put(s.cuff, 0, 0, { c: INK.white, ...lie(z, 8 + up) });
    paper.put(s.thumb, -66, 36, { c: SHADOWED, ...lie(z, 5 + up), r: 0.8 });
    FINGERS.forEach(([fx, long, splay], i) => {
      const h = lift(i);
      paper.push(fx, 104, splay);
      paper.put(s.finger, 0, 0, { c: INK.mint, ...lie(z + h * 20, 6 + up + h * 20), rx: -h * 0.7, s: long });
      paper.put(s.nail, 0, 0, { c: INK.lilac, ...lie(z + h * 20, 0.6), rx: -h * 0.7, s: long });
      paper.pop();
    });
    paper.put(s.palm, 0, 0, { c: INK.mint, ...lie(z + 0.5, 5 + up) });
    paper.pop();
  }

  /** The other arm, raised, with a fist round a stick at (0, 0). `between` draws what the fist holds. */
  fist(paper: Paper, x: number, y: number, turn: number, scale: number, between: () => void): void {
    const s = this.shapes;
    paper.push(x, y, 0, scale);
    paper.push(0, 0, turn + Math.PI);
    paper.put(s.sleeve, 0, -40, { ...TWEED, ...lie(8, 16) });
    paper.put(s.cuff, 0, -40, { c: INK.white, ...lie(7.5, 12) });
    paper.pop();
    paper.put(s.fist, 0, 0, { c: SHADOWED, ...lie(8, 12) });
    between();
    for (let i = 0; i < 4; i++) paper.put(s.grip, 4 - i * 2, -44 + i * 30, { c: INK.mint, ...lie(9, 5), r: 0.05 - i * 0.03, s: i === 3 ? 0.84 : 1, seed: i });
    paper.pop();
  }
}

/** How a tile tears. */
const TEAR = '-50,4 -30,-10 -14,8 4,-8 18,10 34,-6 50,6';
export const TICK = pts('-26,2 -14,-10 -4,8 24,-30 32,-20 -2,30', 1, 2);
export const CROSS = pts('-26,-20 -18,-27 0,-8 20,-28 27,-20 9,1 27,20 19,28 0,10 -19,28 -27,20 -9,1', 1, 3);

const TILE = { x: -50, y: -50, w: 100, h: 100 } as const;

/** What lies about the judge: the marks, a red pencil, one piece of confetti. */
export const props = (atlas: Atlas) => {
  const shape = (list: string, res: number, by = 1): Shape => cut(atlas, [pts(list, by, list.length)], res);
  const tear = pts(TEAR);
  const upper: Outline = [[50, -49], [-49, -50], ...tear];
  const lower: Outline = [...tear, [49, 50], [-50, 49]];
  /** The cross went on before the tile was torn. */
  const half = (of: Outline): Shape => atlas.draw((c) => {
    c.fill(toPath([CROSS]));
    c.globalCompositeOperation = 'destination-in';
    c.fill(toPath([of]));
    c.globalCompositeOperation = 'source-over';
  }, TILE, 90);
  return {
    tick: cut(atlas, [TICK], 50), cross: cut(atlas, [CROSS], 50),
    upper: cut(atlas, [upper], 60), lower: cut(atlas, [lower], 60), crossUpper: half(upper), crossLower: half(lower),
    wood: shape('-20,-13 22,-4 24,4 -20,13', 34, 0.3), lead: shape('0,-4 14,0 0,4', 16, 0),
    confetti: shape('-16,-11 14,-14 18,9 -13,13', 30),
  };
};
export type Props = ReturnType<typeof props>;
