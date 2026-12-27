import type { Sound } from './audio.js';
import type { GooseHow } from './goose.js';
import type { GL } from './gl.js';
import type { InkName } from './ink.js';
import type { Look, Paper, View } from './paper.js';
import type { PROOFS } from './schema.js';
import type { Atlas, Shape } from './sdf.js';
import type { Thing, ThingHow } from './things/things.js';

/** Where the words sit. On a tall screen everything becomes top, bottom or centre. */
export type Place = 'left' | 'right' | 'top' | 'bottom' | 'centre' | 'high-left' | 'high-right' | 'low-left' | 'low-right';

/** How a claim is known. Every claim carries one. */
export type Proof = (typeof PROOFS)[number];

export interface Beat {
  /** Cut from paper, letter by letter. A line break is a line break, *stars* take the accent colour. */
  readonly title?: string;
  readonly size?: 'xl' | 'l' | 'm' | 's';
  /** The same for a tall screen, if it should differ. */
  readonly tallSize?: 'xl' | 'l' | 'm' | 's';
  readonly narrow?: boolean;
  /** Paragraphs split by a blank line. *stars* are italic. */
  readonly body?: string;
  readonly at?: Place;
  /** On a tall screen, overrides where the words go. */
  readonly tall?: 'top' | 'bottom' | 'centre';
  /** On a tall screen, the part of the height that the picture cannot do without, if it needs more than most. */
  readonly share?: number;
  readonly ink?: InkName;
  readonly accent?: InkName;
  readonly text?: InkName;
  readonly proof?: Proof;
  /** Small print: where the claim comes from. */
  readonly source?: string;
  /** Lays the words on their own piece of paper. */
  readonly card?: InkName;
  /** What is behind the words, if the scene has covered the layer's own ground by then. */
  readonly ground?: InkName;
  /** The same on a tall screen, if there is something else behind them down there. */
  readonly foot?: InkName;
}

/** The wrapping: what the parcel wears before this layer is torn off. */
export interface Wrapping {
  readonly face: InkName;
  readonly back: InkName;
  /** Paints one tile of the pattern, `size` pixels square, seamless at the edges. */
  readonly paint: (c: CanvasRenderingContext2D, size: number) => void;
  /** What the pattern is made of, for the small print. */
  readonly meaning: string;
  /** The gift tag. */
  readonly tag: string;
  readonly tagInk?: InkName;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Pointer {
  /** Scene units. */
  readonly x: number;
  readonly y: number;
  /** CSS pixels. */
  readonly px: number;
  readonly py: number;
  readonly down: boolean;
  /** False on a touch screen until a finger is down. */
  readonly here: boolean;
  /** Pixels per second. */
  readonly vx: number;
  readonly vy: number;
}

export interface Frame {
  readonly dt: number;
  /** Seconds since the layer opened. */
  readonly t: number;
  /** Seconds since this beat began. */
  readonly bt: number;
  readonly beat: number;
  /** For each beat, 0 before it and 1 once it has begun, moving in between. Runs backwards when the reader does. */
  readonly on: readonly number[];
  readonly pointer: Pointer;
}

export interface Lettering {
  readonly align?: 'left' | 'middle' | 'right';
  readonly narrow?: boolean;
  /** Which of the three cuts of each letter to start from. Change it over time and the line jitters like stop motion. */
  readonly cut?: number;
}

export interface Slip {
  /** CSS pixels, 300 by default. It shrinks to fit short text. */
  readonly width?: number;
  readonly paper?: InkName;
  readonly ink?: InkName;
  /** Which side of the point it prefers. It moves if there is no room. */
  readonly side?: 'above' | 'below' | 'left' | 'right';
}

export interface Stage {
  readonly gl: GL;
  readonly paper: Paper;
  /** Shapes that live as long as the layer. */
  readonly atlas: Atlas;
  readonly sound: Sound;
  readonly still: boolean;
  /** CSS pixels. */
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  /** The margin of the page, the side of one of its buttons, and how far those for turning the page stay from the right. */
  readonly edge: number;
  readonly bit: number;
  readonly corner: number;
  readonly tall: boolean;
  /** Scene units: (0, 0) is the middle, 1000 units high on a wide screen, 640 wide on a tall one. */
  readonly view: View;
  /** Half the page in scene units. */
  readonly hw: number;
  readonly hh: number;
  /** The part of the page the words leave free, in scene units. Moves smoothly between beats. */
  readonly art: Rect;
  /** `art` with the page's own buttons kept off it. Put anything that has to be read or tapped in here. */
  readonly safe: Rect;
  /** Where the words are, in scene units, for whatever stands outside of `art`. Moves with it. */
  readonly words: Rect;
  /** Sets a line in cut letters as part of the picture. `size` is the em in scene units, x is the left edge unless told otherwise. Returns the width. */
  write(text: string, x: number, y: number, size: number, look?: Look, how?: Lettering): number;
  /**
   * A real button laid over the picture, so that a thing can be tapped, tabbed to and read aloud. Middle and size in scene units.
   * Call it every frame while the thing is there. Returns true while it is pointed at or focused, so the picture can answer.
   */
  spot(id: string, label: string, x: number, y: number, w: number, h: number, act: () => void): boolean;
  /**
   * Holds up a slip of paper with something to read beside a point. *stars* are italic, a blank line starts a paragraph.
   * Call it every frame while it should be up. Only one at a time, the last call wins.
   */
  slip(text: string, x: number, y: number, how?: Slip): void;
  /** A picture painted once with an ordinary 2D canvas, for `paper.print`. Thrown away when the layer closes. */
  picture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): WebGLTexture;
  /** A thing made of cut paper, from the library or drawn for this parcel. It stands on (x, y), `size` units tall. */
  thing(thing: Thing, x: number, y: number, size: number, how?: ThingHow): void;
  /** The same thing as one flat shape in a box from -100 to 100 and -200 to 0. */
  silhouette(thing: Thing): Shape;
  /** She is somewhere in every layer. `size` is her standing height. Tapping her is taken care of. */
  goose(x: number, y: number, size: number, how?: GooseHow): void;
  /** In how many layers she has been found. */
  readonly geese: number;
  /** Makes everything on the page dance for eleven seconds. */
  boogie(): void;
  /** For real controls a scene needs that are not covered by `spot`. Emptied when the layer closes. */
  readonly props: HTMLElement;
  next(): void;
}

export interface Scene {
  frame(f: Frame): void;
  /** A tap or click that no control wanted. Return true to keep it from turning the page. */
  tap?(x: number, y: number): boolean;
  /** Asked when a finger or the mouse goes down on the picture. Return true to keep the drag, so that no swipe turns the page. */
  grab?(x: number, y: number): boolean;
  key?(key: string): boolean;
  beat?(index: number): void;
  /** Asked when somebody wants to turn the page. Return true to refuse. */
  hold?(): boolean;
  dispose?(): void;
}

export interface Layer {
  /** Hash route. */
  readonly id: string;
  readonly name: string;
  readonly ground: InkName;
  readonly wrapping: Wrapping;
  readonly beats: readonly Beat[];
  readonly open: (stage: Stage) => Scene;
  /** What the pictures say that the words do not, for a browser that cannot draw them. */
  readonly plain?: readonly (readonly [what: string, more: string])[];
  /** Things to type that turn the page. */
  readonly typed?: readonly string[];
}
