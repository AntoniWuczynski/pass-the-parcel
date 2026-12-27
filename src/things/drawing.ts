import type { InkName, PatternName } from '../ink.js';

/** One piece of paper in a drawing: SVG path data in a box from -100 to 100 across and -200 to 0 down, standing on y = 0. */
export interface Part {
  readonly d: string;
  readonly ink: InkName;
  /** The second colour of a printed pattern. */
  readonly ink2?: InkName;
  readonly pattern?: PatternName;
  /** Size of one repeat of the pattern, in the units of the box. */
  readonly repeat?: number;
}

/** Laid down in order, back to front. */
export interface Drawing {
  readonly parts: readonly Part[];
  /** For whatever has a face: the pair of round eyes that would cover its own, as the point between them and the radius of one. */
  readonly eyes?: readonly [x: number, y: number, r: number];
}

/** Everything on one subject, by name. */
export type Shelf = Readonly<Record<string, Drawing>>;
