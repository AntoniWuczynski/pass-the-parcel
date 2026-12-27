import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { ahead, fitted, set, wide } from '../../lettering.js';
import { type RGB, clamp, lerp, mix3, settle } from '../../math.js';
import { fill } from '../../say.js';
import type { Stage } from '../../types.js';
import { type Side, Guesser } from './guesser.js';
import { type Props, lie } from './judge.js';

/** Presses before the judge has an opinion. */
const ENOUGH = 20;
const ON_STRIP = 20;
/** The strip in places for one press, with some paper to spare. */
const LENGTH = ON_STRIP + 0.6;
const KEYS = [INK.straw, INK.pink] as const;
const UNDER: readonly [RGB, RGB] = [mix3(INK.marigold, INK.beetroot, 0.55), mix3(INK.raspberry, INK.beetroot, 0.35)];

/** Bridge of the nose, size of the head, edge of the desk. */
export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly s: number;
  readonly desk: number;
}

interface Press {
  readonly side: Side;
  readonly guess: Side;
  readonly at: number;
}

/** Two keys, and somebody who writes down which one it is going to be. */
export class Game {
  /** Wrong guesses in a row. */
  wrongs = 0;
  private readonly guesser = new Guesser();
  private next: Side;
  private readonly presses: Press[] = [];
  private hits = 0;
  private clock = 0;
  /** Words of one or two letters can go on the strip as they are. */
  private readonly brief: boolean;
  private readonly initials: readonly string[];

  constructor(private readonly stage: Stage, private readonly bits: Props, private readonly env: Env, private readonly names: readonly [string, string]) {
    this.next = this.guesser.guess();
    this.brief = names.every((n) => wide(n) < 1.15);
    this.initials = names.map((n) => ([...n][0] ?? '').toLowerCase());
    const { say } = env;
    const score = fill(say.criticScore, { hits: env.number(12345), all: env.number(67890) });
    for (const text of [...names, score, say.criticCoin, say.criticStart, say.criticSoon, say.criticLow, say.criticChance, say.criticSome, say.criticHigh]) ahead(stage, text);
  }

  /** The latest press and how long ago it was, if there was one. */
  get last(): { readonly right: boolean; readonly ago: number } | undefined {
    const one = this.presses.at(-1);
    return one && { right: one.guess === one.side, ago: this.since(one.at) };
  }

  private since(at: number): number {
    return this.stage.still ? 99 : this.clock - at;
  }

  private press(side: Side): void {
    const guess = this.next;
    const right = guess === side;
    this.presses.push({ side, guess, at: this.clock });
    if (right) this.hits++;
    this.wrongs = right ? 0 : this.wrongs + 1;
    this.guesser.learn(side);
    this.next = this.guesser.guess();
    this.stage.sound.hit(right ? 'tap' : 'wrong');
  }

  /** The first letter of a word presses its key, if the two begin differently. */
  typed(key: string): void {
    const side = this.initials.indexOf(key.toLowerCase());
    if (side >= 0 && this.initials[0] !== this.initials[1]) this.press(side === 1 ? 1 : 0);
  }

  /** How high the strip is. It has to leave room for the keys. */
  private strip(at: Pose): number {
    const { art, safe } = this.stage;
    return Math.min((art.w / LENGTH) * 1.36, (safe.y + safe.h - at.desk) * 0.2);
  }

  /** Half-way down what the strip leaves of the desk. */
  middle(at: Pose): number {
    const { safe } = this.stage;
    return lerp(at.desk + 14 + this.strip(at), safe.y + safe.h, 0.5);
  }

  /** How large a key is. Where the desk is low, they get wide. */
  private size(at: Pose): readonly [w: number, h: number] {
    const { art, safe } = this.stage;
    const w = art.w * 0.31;
    const h = Math.min(w, safe.y + safe.h - at.desk - this.strip(at) - 60);
    return [Math.min(w, h * 1.7), h];
  }

  /** The hand on the pack is as large as the pack asks for, but never smaller than the face. */
  paw(at: Pose): number {
    return clamp(this.size(at)[1] / 335, 0.42, 0.86);
  }

  /** The keys, the cards, and the strip of everything pressed so far. `lower` is how far the desk still has to rise. */
  draw(dt: number, at: Pose, lower: number, shown: number, live: boolean): void {
    this.clock += dt;
    if (shown <= 0) return;
    const { stage, presses, names, bits } = this;
    const { paper, art } = stage;
    const pitch = art.w / LENGTH;
    const strip = this.strip(at);
    const [w, size] = this.size(at);
    const base = this.middle(at);
    const last = presses.at(-1);

    paper.push((1 - shown) * (stage.hw * 2 + 40), lower);
    const stripY = at.desk + 14 + strip / 2;
    paper.rect(art.x + art.w / 2, stripY, art.w + 8, strip, { c: INK.white, ...lie(7.5, 2.5), off: 3, seed: 4 });
    for (let i = 1; i < ON_STRIP; i++) paper.rect(art.x + (i + 0.3) * pitch, stripY, 2, strip * 0.56, { c: INK.sky, ...lie(7.7, 0.1) });
    const slide = last ? 1 - settle(this.since(last.at) / 0.4) : 0;
    const from = Math.max(0, presses.length - ON_STRIP);
    for (let i = from; i < presses.length; i++) {
      const one = presses[i];
      if (!one) continue;
      const fresh = i === presses.length - 1 ? slide : 0;
      const place = presses.length <= ON_STRIP ? i : i - from + slide;
      this.token(one, art.x + (place + 0.8) * pitch, stripY - fresh * 60, strip / 1.36, fresh, i);
    }

    const long = (w / size) * 200;
    for (const side of [0, 1] as const) {
      const x = art.x + w * (side ? 1.6 : 0.53);
      const hot = live && stage.spot(`key${side}`, names[side], x, base, w, size, () => this.press(side));
      const down = last?.side === side ? 1 - settle(this.since(last.at) / 0.35) : 0;
      const high = 17 - down * 13 + (hot ? 6 : 0);
      paper.push(x, base, side ? 0.025 : -0.03, size / 200);
      paper.rect(4, 10, long, 196, { c: UNDER[side], ...lie(7.5, 5), off: 4, seed: 11 + side });
      paper.rect(0, -high * 0.7, long - 4, 188, { c: KEYS[side], ...lie(8 + high * 0.3, 1 + high * 0.7), off: 4, seed: 21 + side });
      set(stage, fitted(names[side], long - 30, 164, 196, { narrow: !this.brief }), 0, -high * 0.7, { c: INK.night, ...lie(8.2 + high * 0.3, 1.2) });
      paper.pop();
    }

    const card = Math.min(art.w * 0.15, size * 0.56);
    const cy = base - size * 0.06;
    if (last) {
      const t = settle(this.since(last.at) / 0.5);
      const right = last.guess === last.side;
      paper.push(art.x + art.w * lerp(0.88, 0.745, t), cy, lerp(0.3, -0.06, t), card / 100);
      const face = { ...lie(8 + (1 - t) * 60, 5 + (1 - t) * 60), ry: (1 - t) * Math.PI };
      paper.rect(0, 0, 100, 150, { ...face, c: KEYS[last.guess], c2: INK.lilac, off: 2, seed: 7 });
      if (t > 0.6) {
        set(stage, fitted(names[last.guess], 88, 78, 88, { narrow: !this.brief }), 0, -28, { c: INK.night, ...lie(face.z + 0.3, 0.8) });
        paper.put(right ? bits.tick : bits.cross, 0, 42, { c: INK.poppy, ...lie(face.z + 0.3, 0.8), s: 1.1 });
      }
      paper.pop();
    }
    const fresh = last ? settle((this.since(last.at) - 0.15) / 0.5) : 1;
    paper.rect(art.x + art.w * 0.92, cy + 26 + (1 - fresh) * 50, card, card * 1.5, { c: INK.lilac, ...lie(8, 3), off: 2, r: 0.1, seed: 9 });
    paper.pop();
  }

  /** One press on the strip. Red if the judge knew. Long words become a slip of the key's own colour, high for the left one and low for the right. */
  private token({ side, guess }: Press, x: number, y: number, room: number, fresh: number, seed: number): void {
    const { stage, names, bits } = this;
    const up = lie(8 + fresh * 60, 0.8 + fresh * 60);
    const knew = guess === side;
    if (this.brief) {
      set(stage, fitted(names[side], room * 0.9, room * 1.3, room * 1.16), x, y, { c: knew ? INK.poppy : INK.night, ...up });
      return;
    }
    const at = y + (side ? 0.24 : -0.24) * room;
    stage.paper.rect(x, at, room * 0.8, room * 0.62, { c: side ? KEYS[1] : KEYS[0], ...up, off: 1.5, seed });
    if (knew) stage.paper.put(bits.tick, x, at, { c: INK.poppy, ...lie(up.z + 0.2, 0.6), s: (room * 0.62) / 66 });
  }

  /** The count in red pencil, and what the judge makes of it, paid out from the corner of the mouth like a till receipt. */
  remarks(at: Pose, shown: number): void {
    if (shown <= 0) return;
    const { stage, hits, presses: { length: all }, env: { say, number } } = this;
    const { art, safe, tall, paper } = stage;
    const away = 1 - shown;
    const size = tall ? 29 : 38;
    const end = at.x - at.s * 60;
    const most = Math.min(size * 8.4, end - art.x);
    // The paper gets as long as the words need, so one line more costs nothing.
    const said = fitted(this.verdict(), most - size, size * 4.4, size, { rows: 4, worth: 1.03 });
    const high = said.h + size * 0.75;
    const mouth = Math.min(at.y + at.s * 262 - (tall ? 0 : 14), at.desk - high / 2 - 8);
    // The two pieces of paper share the height above the desk, unless there is room for them side by side.
    const beside = end - most - art.x > 310;
    const w = Math.min(at.x - at.s * (tall ? 290 : 350) - art.x, tall ? 200 : 290, Math.max(130, ((beside ? at.desk : mouth - high / 2) - safe.y) * 1.22));
    const y = safe.y + (tall ? clamp(at.y + at.s * 262 - 126 - safe.y, w * 0.38, 78) : w * 0.36);
    paper.push(art.x + w / 2, y - away * 400, -0.03 - away * 0.3, w / 290);
    paper.rect(0, 0, 290, 209, { c: INK.white, c2: INK.sky, pattern: 'squared', repeat: 24, z: 6, off: 4, seed: 3 });
    // Nobody has pressed anything yet, so there is nothing to count.
    const t = all ? 1 : 0;
    if (all) set(stage, fitted(fill(say.criticScore, { hits: number(hits), all: number(all) }), 236, 78, 82, { rows: 1 }), 0, -42, { c: INK.poppy, ...lie(6.2, 0.8) });
    set(stage, fitted(say.criticCoin, 236, lerp(150, 76, t), lerp(58, 34, t), { rows: 2 }), 0, 46 * t, { c: INK.night, ...lie(6.2, 0.8) });
    paper.pop();

    paper.clip(art.x - 40, at.y, end - art.x + 40, stage.hh);
    paper.push(end - most / 2 + away * (most + 20), mouth, -0.02);
    paper.rect(0, 0, most, high, { c: INK.white, ...lie(8, 12), off: 3, seed: 12 });
    set(stage, said, size * 0.5 - most / 2, 0, { c: INK.night, ...lie(8.2, 0.8) }, { align: 'left' });
    paper.pop();
    paper.clip();
  }

  private verdict(): string {
    const { env: { say }, hits, presses } = this;
    if (presses.length < ENOUGH) return presses.length ? say.criticSoon : say.criticStart;
    const rate = Math.round((hits / presses.length) * 100);
    return rate < 45 ? say.criticLow : rate < 55 ? say.criticChance : rate < 65 ? say.criticSome : say.criticHigh;
  }
}
