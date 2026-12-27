/** The left key or the right one. */
export type Side = 0 | 1;

const LONGEST = 5;
const FADE = 0.85;
/** Takes two recent sightings that agree. */
const SURE = 1.7;

/** Learns what follows what in a row of presses. People avoid runs and repeat their own little tunes. */
export class Guesser {
  private past = '';
  /** For each stretch, above 0 if the right key followed it and below if the left one did. The latest time counts most. */
  private readonly lean = new Map<string, number>();

  /** What it expects next, from the longest stretch it is sure about. If there is none, it expects a change. */
  guess(): Side {
    for (let n = Math.min(LONGEST, this.past.length); n > 0; n--) {
      const lean = this.lean.get(this.past.slice(-n)) ?? 0;
      if (Math.abs(lean) > SURE) return lean > 0 ? 1 : 0;
    }
    return this.past.endsWith('1') ? 0 : 1;
  }

  learn(side: Side): void {
    for (let n = 1; n <= Math.min(LONGEST, this.past.length); n++) {
      const stretch = this.past.slice(-n);
      this.lean.set(stretch, (this.lean.get(stretch) ?? 0) * FADE + (side === 1 ? 1 : -1));
    }
    this.past += side;
  }
}
