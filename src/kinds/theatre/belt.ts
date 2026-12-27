import { INK } from '../../ink.js';
import { EM, type Setting, ahead, baseline, fitted, laid, set } from '../../lettering.js';
import { hash, lerp, mix3 } from '../../math.js';
import type { Stage } from '../../types.js';
import { STAGE } from './parts.js';
import { Typist } from './typist.js';

const LETTER = 58;
/** What can be seen of the belt at any moment, less a little air. */
const ROOM = { w: 432, h: 68 } as const;
const MIDDLE = STAGE.road + 37;
/** Letters that have sunk into the belt and wait to be typed. */
const SLOT = mix3(INK.aubergine, INK.lilac, 0.42);
const INKS = [INK.white, INK.straw, INK.pink, INK.mint] as const;

/** A letter of the phrase, or a word where the letters hang together. */
interface Piece {
  readonly text: string;
  /** Where it goes, seen from the middle of the phrase. */
  readonly x: number;
  readonly y: number;
  readonly cut: number;
  /** How many letters have to be typed before it lights up. */
  readonly due: number;
}

/** The phrase, going round and round under the donkey's hooves. */
export class Belt {
  /** From one phrase to the next. */
  readonly pitch: number;
  private readonly setting: Setting;
  private readonly pieces: readonly Piece[];

  constructor(private readonly stage: Stage, phrase: string) {
    this.setting = fitted(phrase, ROOM.w, ROOM.h, LETTER, { rows: 2 });
    const { lines, size, w } = this.setting;
    const least = w + Math.max(20, size * 0.62);
    // Where the belt stops, no sliver of the next phrase may look in at its end.
    const next = Math.floor((STAGE.half - w / 2) / least) + 1;
    const seen = STAGE.half + 4 + w / 2 - next * least;
    this.pitch = least + (seen > 0 && seen < size ? seen / next : 0);
    let due = 0;
    this.pieces = lines.flatMap((line, i) => {
      const { pieces, wide } = laid(line);
      return pieces.map(({ text, pen }, n) => ({ text, x: ((pen - wide / 2) / EM) * size, y: baseline(this.setting, i), cut: n + i, due: (due += Typist.letters(text)) }));
    }).filter(({ text }) => text.trim());
    ahead(stage, phrase);
  }

  /** `sunk` is 1 when only the phrase in the middle is left, dark, waiting to be typed. */
  draw(way: number, night: number, sunk: number, typed: number): void {
    const { stage, setting, pitch, pieces } = this;
    const { paper } = stage;
    paper.rect(0, STAGE.road + 38, 500, 78, { c: INK.aubergine, z: 16, on: 10, off: 0 });
    paper.rect(0, STAGE.road + 3, 500, 6, { c: mix3(INK.straw, INK.lilac, night * 0.6), z: 17, on: 16, off: 0 });
    const half = STAGE.half + setting.w / 2;
    for (let i = Math.ceil((way - half) / pitch); i * pitch - way < half; i++) {
      const c = mix3(i % 2 ? INK.white : INK.straw, INK.aubergine, night * 0.25);
      const x = i * pitch - way;
      const middle = Math.abs(x) < pitch / 2;
      if (!middle && sunk >= 1) continue;
      const cut = Math.abs(i);
      if (sunk <= 0) set(stage, setting, x, MIDDLE, { c, z: 18, on: 16 }, { cut });
      else if (!middle) set(stage, setting, x, MIDDLE, { c: mix3(c, INK.aubergine, sunk), z: 18, on: 16 }, { cut });
      else
        pieces.forEach((piece, n) => {
          const lit = typed > 0 && typed >= piece.due;
          const look = lit ? { c: INKS[n % 4] ?? INK.white, z: 22, on: 16, r: (hash(n, 3) - 0.5) * 0.12 } : { c: mix3(c, SLOT, sunk), z: lerp(18, 16.6, sunk), on: 16 };
          stage.write(piece.text, x + piece.x, MIDDLE + piece.y, setting.size, look, { narrow: true, cut: piece.cut + cut });
        });
    }
  }
}
