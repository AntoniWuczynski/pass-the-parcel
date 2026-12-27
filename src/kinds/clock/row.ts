import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { type RGB, clamp, follow, hash, leave, lerp, smooth } from '../../math.js';
import { fill } from '../../say.js';
import type { Frame, Stage } from '../../types.js';
import { type Fence, LETTERS, hanging } from './fence.js';
import { dark, inOrder, minutes, skyOf, sleepy, teller } from './hours.js';
import { PLUMAGES, type Plumage, type Rooster } from './rooster.js';

/** How long one crow takes. */
export const CROW = 1.7;
/** Up quickly, held, and down again. */
export const crowing = (left: number): number => smooth(CROW - left, 0, 0.22) * smooth(left, 0, 0.4);

/** How far a bird reaches from its feet: back to the tip of the tail, forward to the beak or, if it sleeps, to the comb, and up. */
const TAIL = 290;
const BEAK = 166;
const COMB = 206;
const HIGH = 445;
/** The least from one bird to the next. The tails lie on top of each other then. */
const CLOSE = 212;
/** From the feet of one row to the tails of the row below it on a tall screen, for the tags. */
const TAGS = 104;

interface Bird {
  readonly at: number;
  readonly time: string;
  readonly says: string;
  readonly wears: Plumage;
  readonly sleep: number;
  readonly dark: number;
  readonly sky: RGB;
  /** Seconds left of a crow. More than one crow's worth means that it waits for its turn. */
  shout: number;
  lift: number;
}

export interface Perch {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** A stretch of the fence with one colour of sky behind it. */
interface Stretch {
  readonly x0: number;
  x1: number;
  readonly top: number;
  readonly foot: number;
  readonly birds: number[];
  readonly sky: RGB;
  readonly dark: number;
}

type Told = readonly { readonly time: string; readonly what?: string | undefined }[];

/** Whether the sky behind the words is that of the night: it is if most of the birds are up late. */
export const mostlyDark = (told: Told): boolean => told.reduce((sum, { time }) => sum + dark(minutes(time)), 0) / told.length > 0.5;

/** Roosters on a fence, in the order of the clock. */
export class Row {
  private readonly birds: readonly Bird[];
  /** How far the last bird reaches forward. */
  private readonly reach: number;
  private readonly heard = new Set<number>();
  /** Whose words are being held up, and for how much longer. */
  private told = { bird: 0, left: 0 };
  /** Seconds left of all of them at once. */
  private chorus = 0;
  /** If that makes them much bigger, they stand beside the page's arrows instead of above them. */
  private beside = false;

  constructor(private readonly stage: Stage, private readonly env: Env, told: Told, private readonly ground: InkName, private readonly rooster: Rooster, private readonly fence: Fence) {
    const tell = teller(env);
    this.birds = inOrder(told.map((b) => ({ ...b, at: minutes(b.time) }))).map(({ at, what }, i, { length }): Bird => ({
      at, time: tell(at), says: what ?? env.say.clockCrow, sleep: sleepy(at), dark: dark(at), sky: skyOf(at), shout: 0, lift: 0,
      wears: PLUMAGES[Math.floor((i * PLUMAGES.length) / length)] ?? PLUMAGES[0],
    }));
    this.reach = lerp(BEAK, COMB, this.birds.at(-1)?.sleep ?? 0);
  }

  /** The bird that was up at about this time, for the page that follows it home. */
  nearest(at: number): number {
    const far = (b: Bird): number => Math.min(Math.abs(b.at - at), 1440 - Math.abs(b.at - at));
    return this.birds.reduce((best, b, i) => (far(b) < far(this.birds[best] ?? b) ? i : best), 0);
  }

  wears(i: number): Plumage | undefined {
    return this.birds[i]?.wears;
  }

  perch(i: number): Perch | undefined {
    return this.perches()[i];
  }

  /** How big the tags are. */
  private get print(): number {
    return this.stage.tall ? 0.86 : Math.max(0.94, 0.43 / this.stage.view.k);
  }

  /** How big `n` birds can be in a row this wide, if there is `high` above it. */
  private size(n: number, wide: number, high: number): number {
    return Math.min(wide / ((n - 1) * CLOSE + this.reach + 164), high / HIGH, 1.2);
  }

  /** Where they stand. With room to spare the gaps are all the same, without it the first tail leaves the picture. */
  private slot(i: number, n: number, wide: number, size: number): number {
    const gap = (wide - n * (TAIL + this.reach) * size) / (n + 1);
    const from = Math.max(gap, -126 * size) + TAIL * size;
    // The tag of a small bird is wider than the bird.
    return -this.stage.hw + lerp(from, wide - Math.max(gap, 8) - Math.max(this.reach * size, 70 * this.print), i / (n - 1));
  }

  /** The one row on a wide screen, above the page's arrows or beside them. */
  private row(beside: boolean): { readonly y: number; readonly wide: number; readonly size: number } {
    const { art, hw, hh, edge, bit, corner, view } = this.stage;
    const y = beside ? hh - 36 - 87 * this.print : Math.min(262, hh - (edge + bit * 1.22 + 12) / view.k - TAGS);
    const wide = hw * 2 - (beside ? (corner + bit * 2.6 + 142) / view.k : 0);
    return { y, wide, size: this.size(this.birds.length, wide, y - art.y - 14) };
  }

  /** One row on a wide screen, two on a tall one unless that makes the birds much smaller. */
  private perches(): readonly Perch[] {
    const { stage: { art, safe, tall, hw }, birds: { length: n } } = this;
    const vary = (i: number): number => 1 - 0.12 * hash(i, 6);
    if (tall) {
      const half = Math.ceil(n / 2);
      const low = safe.y + safe.h - 96;
      const room = low - art.y - TAGS - 14;
      const [one, two] = [this.size(n, hw * 2, room + TAGS), this.size(half, hw * 2, room / 2)];
      // A few big birds are better than two rows of small ones, but six tags side by side are a crowd.
      const many = two > Math.max(0.28, one * (n < 6 ? 0.8 : 0.65)) ? half : n;
      const size = Math.max(0.28, many < n ? two : one);
      const upper = low - TAGS - size * HIGH - Math.max(0, room - size * HIGH * 2) * 0.3;
      return this.birds.map((_, i) => ({ x: this.slot(i % many, many, hw * 2, size), y: many < n && i < many ? upper : low, size: size * vary(i) }));
    }
    const { y, wide, size } = this.row(this.beside);
    const large = Math.max(0.36, size);
    return this.birds.map((_, i) => ({ x: this.slot(i, n, wide, large), y, size: large * vary(i) }));
  }

  /** What hangs behind the birds. Neighbours under the same sky share a sheet. */
  private stretches(perches: readonly Perch[]): readonly Stretch[] {
    const { hw, hh, art, tall } = this.stage;
    const all: Stretch[] = [];
    this.birds.forEach((bird, i) => {
      const perch = perches[i];
      const before = perches[i - 1];
      if (!perch) return;
      const last = all.at(-1);
      const same = before !== undefined && before.y === perch.y;
      if (last && same && last.sky === bird.sky) {
        last.birds.push(i);
        return;
      }
      const x0 = same ? (before.x + perch.x) / 2 - 60 * perch.size : -hw - 20;
      if (last && same) last.x1 = x0;
      const upper = tall && perch !== perches.at(-1) && perches.at(-1)?.y !== perch.y;
      const first = perches[0]?.y === perch.y;
      all.push({ x0, x1: hw + 20, top: first ? art.y + 4 : (perches[0]?.y ?? 0) + 24, foot: upper ? perch.y + 24 : hh + 60, birds: [i], sky: bird.sky, dark: bird.dark });
    });
    return all;
  }

  private sky(f: Frame, perches: readonly Perch[], away: number): readonly Stretch[] {
    const { fence, birds, ground } = this;
    const { paper } = this.stage;
    const all = this.stretches(perches);
    const day = birds.findIndex((b) => b.dark < 0.3);
    const night = birds.reduce((best, b, i) => (b.dark >= Math.max(0.6, birds[best]?.dark ?? 0) ? i : best), -1);
    all.forEach((s, i) => {
      const top = s.top + away;
      if (s.sky !== INK[ground]) paper.rect((s.x0 + s.x1) / 2, (top + s.foot + away) / 2, s.x1 - s.x0 + 8, s.foot - s.top, { c: s.sky, z: 3 + (i % 3) * 1.5, on: 1, off: 5, seed: i + 5 });
      const sun = perches[day];
      const moon = perches[night];
      if (!s.birds.includes(day) && s.dark < 0.7) return;
      paper.clip(s.x0, top, s.x1 - s.x0, s.foot - s.top);
      if (sun && s.birds.includes(day)) fence.sun(sun.x - 80 * sun.size, sun.y - 172 * sun.size + away, 1.8 * sun.size, f.t, 3);
      if (s.dark >= 0.7) {
        // Only above the birds, and clear of the tags of the row above.
        const rail = perches[s.birds[0] ?? 0]?.y ?? 0;
        const from = s.top + (rail === perches[0]?.y ? 30 : 84);
        fence.stars({ x: s.x0 + 20, y: from + away, w: s.x1 - s.x0 - 40, h: (rail - from) * 0.38 }, Math.round((s.x1 - s.x0) / 70), f.t, 5, i);
      }
      if (moon && s.birds.includes(night)) fence.moon(Math.min(moon.x + 104 * moon.size, s.x1 - 60), Math.max(moon.y - 430 * moon.size, s.top + 66) + away, moon.size * 1.05, f.t, 8);
      paper.clip();
    });
    return all;
  }

  /** `gone` runs from 0 to 1 while the next page comes. One bird may have left by itself. */
  draw(f: Frame, gone: number, missing: number): void {
    const { stage, fence, rooster, birds } = this;
    const { hh, hw } = stage;
    if (gone <= 0) this.beside = this.row(true).size > this.row(false).size * 1.6;
    const perches = this.perches();
    const [first, last] = [perches[0], perches.at(-1)];
    if (!first || !last) return;
    const away = leave(clamp(gone * 1.7)) * hh * 2;
    const all = this.sky(f, perches, away);
    const paint = (y: number) => (x: number): InkName => ((all.find((s) => s.top < y && s.foot >= y && x < s.x1) ?? all.at(-1))?.dark ?? 0) > 0.5 ? 'petrol' : 'bottle';

    const awake = birds.filter((b) => b.sleep < 0.45).length;
    const round = Math.max(5.6, awake * 1.7);
    const flock = (): void => {
      // Drawn from the far end, so that every beak lies on the next one's tail.
      for (let i = birds.length - 1; i >= 0; i--) {
        const bird = birds[i];
        const perch = perches[i];
        if (!bird || !perch || i === missing) continue;
        const { x, y, size } = perch;
        const shout = crowing(bird.shout);
        const turn = (f.t + 5.2 - i * 1.7 + round * 9) % round;
        const own = bird.sleep > 0.45 ? 0 : stage.still ? [1, 0.12][i % 2] ?? 0 : crowing(CROW + 0.3 - Math.min(turn, CROW + 0.3));
        const drop = leave(clamp(gone * 2.2 - hash(i, 2) * 0.5)) * hh * 2.2;
        rooster.draw(stage.paper, x, y - bird.lift * 7 + drop, size, f.t + i, bird.wears, {
          crow: Math.max(own * (1 - bird.sleep), shout * (1 - bird.sleep * 0.22)), sleep: bird.sleep * (1 - smooth(shout, 0, 0.5)), z: 5 + bird.lift * 12, dusk: bird.dark * 0.16, seed: i,
        });
      }
      this.goose(perches, leave(clamp(gone * 2)) * hh * 1.5);
    };
    const rails = (): void => {
      if (first.y !== last.y) for (const s of all) if (s.foot < hh) fence.rail(first.y + away, s.x0, s.x1, paint(first.y)((s.x0 + s.x1) / 2));
      fence.boards(last.y + away, -hw - 10, hw + 10, paint(last.y));
      for (const s of all) if (s.foot > hh) fence.rail(last.y + away, s.x0, s.x1, paint(last.y)((s.x0 + s.x1) / 2));
    };
    if (gone > 0) flock();
    rails();
    if (gone <= 0) flock();
    const { print, low } = this.tags(first, perches[1] ?? last);
    birds.forEach((bird, i) => {
      const { x, y } = perches[i] ?? first;
      fence.tag(bird.time, x, y + away, print, bird.dark > 0.5 ? 'lilac' : 'straw', f.t, i, i % 2 ? low : 0);
    });
  }

  /** How big the tags are. If they would be too small to read beside each other, every other one hangs lower. */
  private tags(a: Perch, b: Perch): { readonly print: number; readonly low: number } {
    const beside = (b.x - a.x) / 140;
    const least = 12.5 / (LETTERS * this.stage.view.k);
    return { print: Math.min(this.print, Math.max(beside, least)), low: beside < least ? 46 : 0 };
  }

  /** She sleeps through it all. If the last rail has a place to spare, it is hers. */
  private goose(perches: readonly Perch[], drop: number): void {
    const { stage, chorus } = this;
    const [a, b] = [perches.at(-2), perches.at(-1)];
    if (!a || !b) return;
    const free = perches[0]?.y !== b.y && perches.length % 2 === 1;
    const x = free ? stage.hw - 92 : lerp(a.x, b.x, 0.52);
    const size = free ? 150 : clamp(b.size * 118, 74, 120);
    if (chorus > 0) stage.goose(x, b.y + 2 + drop, size * 1.1, { z: 14, r: Math.sin(chorus * 30) * 0.04 });
    else stage.goose(x, b.y + 2 + drop, size, { pose: 'sleep', z: 14 });
  }

  /** Everything on the fence that can be woken up. */
  listen(f: Frame): void {
    const { stage, env, birds, told } = this;
    const perches = this.perches();
    const [first, second] = perches;
    if (!first || !second) return;
    const { print, low } = this.tags(first, second);
    birds.forEach((bird, i) => {
      const { x, y, size } = perches[i] ?? first;
      const next = perches[i + 1] ?? perches[i - 1];
      const w = Math.min(Math.max(230 * size, 140 * print), next && next.y === y ? Math.abs(next.x - x) : 999);
      // From the comb down to the end of the tag, because the time is what most people tap.
      const [top, foot] = [y - 390 * size, y + hanging(print, i % 2 ? low : 0)];
      const hot = stage.spot(`rooster${i}`, fill(env.say.clockRooster, { time: bird.time }), x + 10 * size, (top + foot) / 2, w, foot - top, () => {
        this.told = { bird: i, left: 4 };
        this.heard.add(i);
        if (this.heard.size < birds.length) {
          bird.shout = CROW;
          stage.sound.hit('crow');
          return;
        }
        // Whoever has woken every one of them has only themselves to blame.
        this.heard.clear();
        this.chorus = 3.4;
        birds.forEach((b, n) => { b.shout = CROW + 0.1 + Math.abs(n - i) * 0.16; });
      });
      bird.lift = follow(bird.lift, hot ? 1 : 0, 12, f.dt);
      // Level with the beak, but clear of the label under the words.
      if (told.bird === i && told.left > 0) stage.slip(bird.says, x + 40 * size, Math.max(y - 400 * size, stage.art.y + 50 / stage.view.k), { width: this.beside ? 340 : 240, side: x < 0 ? 'right' : 'left' });
      const before = bird.shout;
      bird.shout = Math.max(0, before - f.dt);
      if (this.chorus > 0 && before > CROW && bird.shout <= CROW) stage.sound.hit('crow');
    });
    this.told = { ...told, left: Math.max(0, told.left - f.dt) };
    this.chorus = Math.max(0, this.chorus - f.dt);
  }
}
