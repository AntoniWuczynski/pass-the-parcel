import { type Outline, boundsOf, mirror, move, pts } from '../../cut.js';
import { INK, type InkName, type PatternName } from '../../ink.js';
import { type Setting, fitted, placard } from '../../lettering.js';
import { type RGB, clamp, lerp, mix3 } from '../../math.js';
import type { Paper, RectLook } from '../../paper.js';
import type { Shape } from '../../sdf.js';
import { type Thing, Things } from '../../things/things.js';
import type { Stage } from '../../types.js';
import { type Sheet, cutAll, sharpness } from '../../pieces.js';

/** Gravestones. One for any thing, with the thing itself carved into it, and a few ordinary ones. */

interface Piece {
  readonly shape: Shape;
  /** Lighter than the stone above 0, darker below. */
  readonly tone: number;
  readonly z: number;
  /** What was printed on the thing, in the colours of the stone. */
  readonly pattern?: PatternName;
  readonly repeat?: number;
  readonly tone2?: number;
}

/** A polished field with the name on it, where there is no thing to look at. */
interface Panel {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly print: WebGLTexture;
}

/** Feet at (0, 0), about 150 wide. */
export interface Stone {
  /** All of it in one piece, for the side of a block this thick. */
  readonly side: Shape;
  readonly pieces: readonly Piece[];
  readonly w: number;
  readonly h: number;
  /** How high it is over the middle, where a bird would sit down. */
  readonly crest: number;
  readonly panel?: Panel;
  /** The front of the plate it stands on, with what is carved into it, and how far down that reaches. */
  readonly plate: WebGLTexture;
  readonly foot: number;
  /** The smallest letters on it. */
  readonly em: number;
}

/** How much larger than usual the plate under it is. */
export const wideOf = (stone: Pick<Stone, 'w'> | undefined): number => Math.max(0.92, (stone?.w ?? 150) / 150);

export interface Grave {
  readonly name: string;
  readonly years?: string | undefined;
  readonly words?: string | undefined;
  readonly thing?: Thing | undefined;
}

/** What all stones together may cost of the atlas, in texels, and what one may at most. */
const TEXELS = 1_350_000;
const EACH = 190_000;
/** The front of a plate: how wide it is, where it begins, and how much of it stays empty round a name. */
const FRONT = { w: 180, top: 33, rim: 8 } as const;

const lightness = ([r, g, b]: RGB): number => r * 0.3 + g * 0.55 + b * 0.15;

/** A stone before it is cut. The first sheet is the side of the block. */
interface Plan {
  readonly w: number;
  readonly h: number;
  readonly sheets: readonly Sheet[];
  readonly looks: readonly Omit<Piece, 'shape'>[];
  readonly panel?: Panel;
  readonly em?: number;
}

/** The thing itself, in stone, on a plinth that lifts the low ones over the flowers. */
const carved = (thing: Thing, texels: number): Plan | null => {
  const outlines = Things.outlines(thing);
  const every = outlines.flat();
  if (!every.length) return null;
  const b = boundsOf(every);
  const k = Math.min(162 / b.w, 200 / b.h, 158 / Math.sqrt(b.w * b.h));
  const [w, h] = [b.w * k, b.h * k];
  const plinth = clamp(156 - h, 17, 66);
  const place = (o: Outline): Outline => move(o, -(b.x + b.w / 2) * k, -plinth - (b.y + b.h) * k, k);
  const fine = sharpness(outlines, texels, 1.25);
  const parts = Things.drawing(thing).parts.flatMap((part, i) => {
    const own = outlines[i] ?? [];
    if (!own.length) return [];
    const { w: pw, h: ph } = boundsOf(own);
    return [{ part, own, light: lightness(INK[part.ink]), area: pw * ph, side: Math.max(pw, ph) }];
  });
  const mean = parts.reduce((sum, p) => sum + p.light * p.area, 0) / parts.reduce((sum, p) => sum + p.area, 0);
  const tone = (light: number): number => clamp((light - mean) * 0.95, -0.6, 0.42);
  const foot = Math.max(w * 0.62, 78) / 2;
  const base: Outline = [[-foot - 8, 2], [-foot - 5, -plinth + 1], [foot + 6, -plinth], [foot + 8, 2]];
  return {
    w: Math.max(w, foot * 2 + 16), h: h + plinth,
    sheets: [
      { groups: [[base], ...parts.map((p) => p.own.map(place))], res: Math.max(w, h) * 0.62 },
      { groups: [[base]], res: 70 },
      ...parts.map((p) => ({ groups: [p.own.map(place)], res: Math.max(20, p.side * fine) })),
    ],
    looks: [
      { tone: -0.3, z: 4 },
      ...parts.map(({ part, light }, i) => ({
        tone: tone(light), z: 5 + i * 1.3,
        ...(part.pattern && part.ink2 ? { pattern: part.pattern, repeat: (part.repeat ?? 20) * k, tone2: tone(lightness(INK[part.ink2])) } : {}),
      })),
    ],
  };
};

interface Ordinary {
  readonly w: number;
  readonly h: number;
  readonly blocks: readonly { readonly o: readonly Outline[]; readonly tone: number; readonly z: number }[];
  /** Middle and size of the field for the name. */
  readonly panel: readonly [x: number, y: number, w: number, h: number];
}

/** Stones as they are found anywhere. */
const ORDINARY: readonly Ordinary[] = [
  {
    w: 118, h: 200, panel: [0, -114, 88, 82],
    blocks: [{ o: [pts('-58,0 -60,-130 -53,-162 -33,-187 0,-199 33,-188 53,-163 60,-129 58,0')], tone: 0, z: 5 }],
  },
  {
    w: 92, h: 222, panel: [0, -92, 78, 66],
    blocks: [
      { o: [pts('-46,0 -43,-30 42,-31 46,0')], tone: -0.26, z: 4 },
      { o: [pts('-31,-29 -21,-192 0,-221 21,-193 31,-29')], tone: 0.06, z: 6 },
      { o: [pts('-21,-192 0,-221 21,-193 0,-186')], tone: -0.24, z: 7 },
    ],
  },
  {
    w: 150, h: 148, panel: [-2, -82, 100, 62],
    blocks: [
      { o: [pts('-72,1 -78,-46 -64,-96 -36,-130 4,-147 40,-136 66,-104 77,-52 70,1')], tone: -0.06, z: 5 },
      { o: [pts('-64,-96 -36,-130 4,-147 -6,-126 -34,-112 -48,-84'), pts('52,-20 77,-52 70,1 40,1')], tone: -0.22, z: 6 },
    ],
  },
  {
    w: 128, h: 190, panel: [0, -96, 94, 74],
    blocks: [
      { o: [pts('-60,0 -63,-126 -50,-134 -46,-152 -27,-160 -15,-182 0,-189 15,-183 27,-161 46,-153 50,-134 63,-127 60,0')], tone: 0, z: 5 },
      { o: [pts('0,-176 11,-162 0,-148 -11,-162')], tone: -0.4, z: 6 },
    ],
  },
  {
    w: 96, h: 194, panel: [0, -88, 84, 60],
    blocks: [
      { o: [pts('-47,0 -45,-19 45,-20 47,0')], tone: -0.3, z: 4 },
      { o: [pts('-31,-17 -31,-172 -20,-186 -8,-168 6,-193 17,-174 31,-181 31,-17')], tone: 0.05, z: 6 },
      { o: [pts('-20,-22 -20,-164 -14,-164 -14,-22'), pts('-3,-22 -3,-170 3,-170 3,-22'), pts('14,-22 14,-166 20,-166 20,-22')], tone: -0.24, z: 7 },
    ],
  },
];

/** The same as a thing, in case one of them has to get up and walk. */
export const ordinaryThing = (i: number): Thing => ({
  parts: (ORDINARY[i % ORDINARY.length]?.blocks ?? []).flatMap(({ o, tone }) => ({ ink: tone < -0.1 ? 'lilac' : 'snow', d: o.map((own) => `M${own.map((p) => p.join(' ')).join('L')}Z`).join('') } as const)),
});

const ordinary = (stage: Stage, name: string, i: number): Plan => {
  const { w, h, blocks, panel: [x, y, pw, ph] } = ORDINARY[i % ORDINARY.length] ?? { w: 0, h: 0, blocks: [], panel: [0, 0, 1, 1] };
  // Every second time round they are cut the other way.
  const way = Math.floor(i / ORDINARY.length) % 2 ? mirror : (o: Outline): Outline => o;
  const groups = blocks.map(({ o }) => o.map(way));
  const size = (own: readonly Outline[]): number => Math.max(boundsOf(own).w, boundsOf(own).h);
  const words = fitted(name, pw - 10, ph - 8, 30, { rows: 3 });
  return {
    w, h, em: words.size,
    sheets: [{ groups, res: h * 0.7 }, ...groups.map((own) => ({ groups: [own], res: size(own) }))],
    looks: blocks.map(({ tone, z }) => ({ tone, z })),
    panel: { x, y, w: pw, h: ph, print: placard(stage, words, pw, ph, 'night') },
  };
};

/** Where the outside of something crosses its middle for the first time. */
const crestOf = (outlines: readonly Outline[]): number => -Math.min(...outlines.flatMap((o) => o.flatMap(([ax, ay], i) => {
  const [bx, by] = o.at(i - 1) ?? [ax, ay];
  return ax < 0 === bx < 0 ? [] : [lerp(ay, by, ax / (ax - bx))];
})));

/** A stone for every grave, all cut in one go. */
export const cutStones = (stage: Stage, graves: readonly Grave[]): readonly Stone[] => {
  let plain = 0;
  const plans = graves.map(({ name, years, thing }) => {
    const own = thing === undefined ? null : carved(thing, Math.min(EACH, TEXELS / graves.length));
    const front: Setting = fitted((own ? name : years) ?? '', FRONT.w - FRONT.rim * 2, 40, 27, { rows: 2 });
    return { ...(own ?? ordinary(stage, name, plain++)), front };
  });
  // One height for all plates, so that they stand in line. Names on two lines need a higher one.
  const deep = Math.max(20, ...plans.map(({ front }) => front.h)) + 6;
  const shapes = cutAll(stage.atlas, plans.flatMap((p) => p.sheets));
  let at = 0;
  return plans.flatMap(({ sheets, looks, front, em = Infinity, ...rest }) => {
    const [side, ...own] = shapes.slice(at, at + sheets.length);
    at += sheets.length;
    return side ? [{
      ...rest, side, pieces: own.flatMap((shape, i) => { const look = looks[i]; return look ? [{ ...look, shape }] : []; }),
      crest: crestOf(sheets[0]?.groups.flat() ?? []), plate: placard(stage, front, FRONT.w, deep, 'snow'), foot: FRONT.top + deep, em: Math.min(em, (front.size || Infinity) * wideOf(rest)),
    }] : [];
  });
};

/** The colours of stone, dealt out so that no two neighbours share one. */
const QUARRY: readonly InkName[] = ['snow', 'petrol', 'lilac', 'sky', 'lilac', 'snow', 'petrol', 'snow', 'sky', 'lilac', 'snow', 'sky'];
export const stoneInk = (i: number): RGB => {
  const name = QUARRY[i % QUARRY.length] ?? 'snow';
  return name === 'petrol' ? mix3(INK.petrol, INK.sky, 0.24) : INK[name];
};

export interface Weather {
  readonly r?: number;
  /** How much of the night has got into it, and what colour the night is. */
  readonly dim?: number;
  readonly dusk?: RGB;
  /** Picked up a little. */
  readonly lift?: number;
  /** Too far away for anybody to read what is on it. */
  readonly blank?: boolean;
}

const shade = (c: RGB, tone: number): RGB => (tone < 0 ? mix3(c, INK.night, -tone) : mix3(c, INK.white, tone));

/** Puts a stone down on its plate. `warm` is how much candlelight falls on it. */
export const putStone = (paper: Paper, stone: Stone, slab: Shape, x: number, y: number, s: number, ink: RGB, warm: number, { r = 0, dim = 0.46, dusk = INK.night, lift = 0, blank = false }: Weather = {}): void => {
  const tint = (tone: number, extra = 0): RGB => {
    const c = shade(ink, tone);
    return mix3(mix3(c, dusk, dim), mix3(mix3(c, INK.night, 0.1), INK.marigold, 0.14 + extra), warm);
  };
  const w = wideOf(stone);
  const field = (print: WebGLTexture, fx: number, fy: number, fw: number, fh: number, look: RectLook): void => (blank ? paper.rect(fx, fy, fw, fh, look) : paper.print(print, fx, fy, fw, fh, look));
  paper.push(x, y, 0, s);
  paper.put(slab, 0, 0, { c: tint(-0.2, 0.12), z: 2, s: w });
  field(stone.plate, 0, ((FRONT.top + stone.foot) / 2) * w, FRONT.w * w, (stone.foot - FRONT.top) * w, { c: tint(-0.64), z: 3, on: 1, off: 1.4 });
  paper.push(0, 6 - lift * 7, r);
  paper.put(stone.side, 8, -3, { c: tint(-0.48), z: 3 + lift * 9 });
  for (const { shape, tone, z, pattern = 'plain', repeat = 20, tone2 = tone } of stone.pieces) paper.put(shape, 0, 0, { c: tint(tone), c2: tint(tone2), pattern, repeat, z, on: z - 2 });
  if (stone.panel) {
    const p = stone.panel;
    field(p.print, p.x, p.y, p.w, p.h, { c: tint(0.32), z: 9, on: 6, off: 1 });
  }
  paper.pop();
  paper.pop();
};
