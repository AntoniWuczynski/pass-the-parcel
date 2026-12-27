/** Listens to somebody typing the phrase. Capitals, accents, spaces and full stops do not matter. */

const plain = (text: string): string => text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
const squeezed = (text: string): string => text.replace(/\s/g, '').toLowerCase();
/** Written with the help of a list to choose from, so that a page never hears the letters. */
const CHOSEN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\p{Extended_Pictographic}]/u;

/** Everything a page of the parcel should understand. Nobody hears the spaces, because a space turns the page. */
export const heard = (phrase: string): readonly string[] => [...new Set([phrase, squeezed(phrase)])];

export class Typist {
  /** How many of the letters are there. */
  reached = 0;
  private readonly letters: readonly string[];
  readonly possible: boolean;

  constructor(phrase: string) {
    this.letters = Array.from(plain(phrase) || squeezed(phrase));
    this.possible = !CHOSEN.test(phrase) && matchMedia('(any-hover: hover)').matches;
  }

  /** How many letters a piece of the phrase takes. */
  static letters(piece: string): number {
    return Array.from(plain(piece)).length;
  }

  /** How many letters there are to type. */
  get wanted(): number {
    return this.letters.length;
  }

  get done(): boolean {
    return this.reached >= this.wanted;
  }

  /** True if the key was the next letter. With `strict` any other letter means starting again. */
  key(key: string, strict: boolean): boolean {
    const letter = plain(key) || key;
    if (Array.from(key).length !== 1) return false;
    if (letter === this.letters[this.reached]) {
      this.reached++;
      return true;
    }
    if (strict) this.reached = letter === this.letters[0] ? 1 : 0;
    return false;
  }

  back(): void {
    this.reached = Math.max(0, this.reached - 1);
  }
}
