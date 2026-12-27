import { apart } from '../../contrast.js';
import type { InkName } from '../../ink.js';
import { hash } from '../../math.js';
import { lost } from '../../things/grounds.js';
import type { Thing } from '../../things/things.js';
import { clerks, eyes } from './crowds.js';
import type { Design } from './designs.js';
import { dolls, figure, mouth } from './faces.js';
import { type Pen, wordsOf } from './letters.js';
import { jaws, parade, shadow, slope, strings } from './perils.js';
import { trimmed } from './press.js';
import { type Scheme, schemeOf } from './schemes.js';

/** What the parcel says about one poster. */
export interface Told {
  readonly line: string;
  readonly thing?: Thing | undefined;
  readonly when?: string | undefined;
  readonly ink?: InkName | undefined;
}

export interface Poster {
  readonly scheme: Scheme;
  readonly paint: (c: Pen) => void;
}

/** In this order no two that hang side by side have anything in common, the last and the first included. */
const DECK: readonly Design[] = [jaws, figure, parade, dolls, slope, clerks, shadow, mouth, eyes, strings];

/** The paper one sees most of. */
const sheetOf = (design: Design, main: InkName): InkName => (design === mouth ? schemeOf(main).cool : main);

/** Deals out designs and main colours. The same lines always get the same posters. */
export const dealt = (posters: readonly Told[]): readonly Poster[] => {
  const n = posters.length;
  const from = [...posters.map((p) => p.line).join('')].reduce((sum, char) => (sum * 31 + (char.codePointAt(0) ?? 0)) % 9973, 7) % DECK.length;
  const designs = posters.map((_, i) => DECK[(from + i) % DECK.length] ?? jaws);
  const mains: (InkName | undefined)[] = posters.map((p) => p.ink);
  posters.forEach(({ thing }, i) => {
    const design = designs[i] ?? jaws;
    if (mains[i]) return;
    const beside = [(i + n - 1) % n, (i + 1) % n].flatMap((k) => { const main = mains[k]; const other = designs[k]; return main && other ? [sheetOf(other, main)] : []; });
    const cost = (ink: InkName, rank: number): number =>
      rank * 0.1 + mains.filter((m) => m === ink).length + (thing && lost(thing, ink) ? 0.5 : 0) + beside.reduce((sum, other) => sum + Math.max(0, 0.24 - apart(sheetOf(design, ink), other)) * 9, 0);
    mains[i] = design.inks.map((ink, rank) => ({ ink, cost: cost(ink, rank) })).reduce((a, b) => (b.cost < a.cost ? b : a)).ink;
  });
  return posters.map(({ line, thing, when }, i) => {
    const design = designs[i] ?? jaws;
    const scheme = schemeOf(mains[i] ?? 'raspberry');
    const seed = i + Math.floor(hash(line.length, i) * 90);
    return {
      scheme,
      paint: (c) => {
        design.draw(c, { words: wordsOf(line), thing, when, seed }, scheme);
        trimmed(c, design.tear, seed);
      },
    };
  });
};
