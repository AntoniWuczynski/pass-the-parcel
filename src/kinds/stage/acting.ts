import type { DonkeyPose, Donkey, Person, PersonPose } from '../../cast.js';
import { clamp } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Actor, Deed } from './blocking.js';

/** What the two regulars do. Everything on twos. */

/** How far somebody wanders while walking. */
const BEAT = 46;

interface Turn {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** Looks the other way than usual. */
  readonly back: boolean;
}

const HERE: Turn = { x: 0, y: 0, r: 0, back: false };

const turn = (does: Deed, t: number): Turn => {
  if (does === 'walk') return { ...HERE, x: Math.sin(t * 0.62) * BEAT, back: Math.cos(t * 0.62) < 0 };
  if (does === 'push') return { ...HERE, x: Math.max(0, Math.sin(t * 1.7)) * 7, r: 0.1 };
  if (does === 'dance') return { ...HERE, y: -Math.abs(Math.sin(t * 4.2)) * 17, r: Math.sin(t * 4.2) * 0.09, back: Math.sin(t * 1.05) < 0 };
  return HERE;
};

const person = (does: Deed, t: number): PersonPose => {
  if (does === 'walk') return { walk: 0.9 };
  if (does === 'wave') return { far: -1.98 + Math.sin(t * 6.5) * 0.3, nod: -0.06 };
  if (does === 'push') return { arm: -1.42, far: -1.62, walk: 0.22, nod: 0.1 };
  if (does === 'dance') return { arm: 2.1 + Math.sin(t * 4.2) * 0.5, far: -2.1 + Math.sin(t * 4.2) * 0.5, walk: 0.5 };
  if (does === 'sleep') return { arm: -0.62, far: 0.1, lids: 1, nod: -0.12 };
  return { arm: 0.12 + Math.max(0, Math.sin(t * 0.5) - 0.8) * -3 };
};

const donkey = (does: Deed, t: number): DonkeyPose => {
  if (does === 'walk') return { pace: 1, ears: 0.4 };
  if (does === 'wave') return { front: true, ears: Math.sin(t * 6.5) };
  if (does === 'push') return { pace: 0.7, ears: -0.7, nod: 0.62 };
  if (does === 'dance') return { pace: 1.7, ears: 0.9, nod: -0.16 };
  if (does === 'sleep') return { sit: 1, lids: 1, ears: -0.8, nod: 0.42 };
  return { ears: 0.3 + Math.sin(t * 0.8) * 0.3, front: Math.sin(t * 0.33) > 0.72 };
};

interface Standing {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly flip: boolean;
  /** On the way in or out, at a walk. */
  readonly going: boolean;
  readonly z: number;
  readonly on: number;
  /** Dressed for out of doors. */
  readonly coat: boolean;
}

/** Draws whoever it is, and returns how far they have moved from their place. */
export const act = (paper: Paper, cast: { readonly person: () => Person; readonly donkey: () => Donkey }, { name, does }: Actor, { x, y, size, flip, going, z, on, coat }: Standing, t: number): number => {
  const now = going && does !== 'sleep' ? 'walk' : does;
  const at = going ? HERE : turn(does, t);
  const way = flip ? -1 : 1;
  const left = flip !== at.back;
  const dx = at.x * way;
  const lean = at.r * way;
  if (name === 'donkey') cast.donkey().draw(paper, x + dx, y + at.y, size, t, { ...donkey(now, t), flip: left, r: lean * (left ? -1 : 1), z, on });
  else {
    const flat = now === 'sleep';
    // Flat on the back, the way a cardboard figure goes to bed.
    const pose = { ...person(now, t), flip: left, z, on, coat };
    if (flat) cast.person().draw(paper, x + way * size * 0.5, y - size * 0.14, size, t, { ...pose, r: -Math.PI / 2 });
    else cast.person().draw(paper, x + dx, y + at.y, size, t, { ...pose, r: clamp(lean * (left ? -1 : 1), -0.2, 0.2) });
  }
  return dx;
};
