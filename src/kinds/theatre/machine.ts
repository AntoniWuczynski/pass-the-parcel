import { TAU, clamp, follow, hash, leave, lerp, settle, smooth } from '../../math.js';
import type { Frame } from '../../types.js';
import type { Chapter } from '../../content.js';

export type Theatre = Extract<Chapter, { readonly kind: 'theatre' }>;
export type View = Theatre['pages'][number]['view'];

/** What each page asks of the theatre. */
interface Mood {
  /** Of the belt, in units a second. The whole picture hangs on it. */
  readonly speed: number;
  readonly night: number;
  /** The person has left the cart and leans out of the window. */
  readonly window: number;
  /** The sign is out, and the donkey waits. */
  readonly sign: number;
}

export const MOODS: Readonly<Record<View, Mood>> = {
  belt: { speed: 74, night: 0, window: 0, sign: 0 },
  faster: { speed: 350, night: 0, window: 0, sign: 0 },
  dark: { speed: 0, night: 1, window: 0, sign: 0 },
  asked: { speed: 0, night: 1, window: 1, sign: 0 },
  yourturn: { speed: 0, night: 1, window: 1, sign: 1 },
};

/** Where the needle of the gauge has nowhere left to go. */
const FULL = 560;
/** What one more shout adds. */
const RUSH = 420;
/** Seconds between the last word and the empty page. */
export const EXIT = 1.75;
const LONG_AGO = 99;

/** The works under the stage: the belt, the lights, the wind and the wheels. */
export class Machine {
  way = 0;
  speed = 0;
  /** Runs while the donkey does. */
  gait = 0;
  gust = 2.3;
  /** Seconds since the belt stopped, or -1 while it runs. */
  stopped = -1;
  /** From 0 to 1 while the lights go out. */
  private dark = 0;
  /** How far the theatre has rolled away, in units of its own. */
  rolled = 0;
  /** Seconds since the reader said the word, or -1. */
  leaving = -1;
  sat = 0;
  /** Seconds since somebody last did each of these. */
  readonly since = { again: LONG_AGO, push: LONG_AGO, lamp: LONG_AGO, no: LONG_AGO };
  private rush = 0;
  private from = 0;
  private to = 0;
  private shut = 1;
  private age = 0;

  constructor(private readonly pitch: number, private readonly still: boolean) {}

  /** The phrase once more, and everything goes a little faster for a while. */
  again(): void {
    this.since.again = 0;
    if (!this.still) this.rush = Math.min(1, this.rush + 0.6);
  }

  /** How dark it is. A push makes the lamps flicker. */
  get gloom(): number {
    const { push } = this.since;
    return this.still || push > 1.1 ? this.dark : this.dark * (hash(Math.floor(push * 11), 5) > 0.42 ? 0.25 : 1);
  }

  /** A push moves the belt a little, and then it falls back. */
  get belt(): number {
    const { push } = this.since;
    return this.way + (push < 1.1 && !this.still ? Math.sin(clamp(push / 1.1) * TAU * 1.5) * 13 * (1 - push / 1.1) : 0);
  }

  get gauge(): number {
    const { push } = this.since;
    const quiver = this.speed > 200 ? Math.sin(Math.floor(this.gait * 14) * 2.4) * 0.03 : 0;
    return clamp(this.speed / FULL + quiver + (push < 1.1 && !this.still ? Math.sin(clamp(push / 1.1) * Math.PI) * 0.3 : 0));
  }

  get bell(): number {
    const { no, again } = this.since;
    const last = Math.min(no, again);
    return last < 1.2 && !this.still ? Math.sin((last / 1.2) * TAU * 3) * (1 - last / 1.2) * 0.7 : 0;
  }

  /** `far` is how many units of the theatre it takes to roll out of the window. */
  advance({ dt }: Frame, view: View, first: boolean, far: number): void {
    const { still, since } = this;
    const mood = MOODS[view];
    const going = this.leaving >= 0;
    // Whoever starts in the middle finds everything dark already. The page where the lights go out still has to put them out.
    if (this.age === 0 && mood.night) {
      this.speed = view === 'dark' && !still ? MOODS.belt.speed : 0;
      if (view !== 'dark') [this.stopped, this.dark] = [LONG_AGO, 1];
    } else if (this.age === 0) this.speed = still ? 0 : mood.speed;
    this.age += dt;
    for (const what of ['again', 'push', 'lamp', 'no'] as const) since[what] += dt;
    this.rush = follow(this.rush, 0, 0.9, dt);

    const wait = first && view === 'dark' && this.age < 1.3;
    if (!mood.speed && !going && !wait) this.stop(dt);
    else {
      this.stopped = going ? this.stopped + dt : -1;
      const goal = going ? (this.leaving > 0.3 ? 420 : 0) : wait ? MOODS.belt.speed : mood.speed + this.rush * RUSH;
      this.speed = still ? 0 : follow(this.speed, goal, this.rush > 0.3 ? 6 : 2.6, dt);
      this.way += this.speed * dt;
      if (!still) this.gait += dt;
    }
    if (view === 'faster' && !still) this.gust += dt * (1 + this.rush * 1.4);
    const out = this.stopped >= 0 || going;
    this.dark = still ? mood.night : clamp(this.dark + (out ? dt / 2.6 : -dt / 0.7));
    this.sat = still ? mood.sign : follow(this.sat, mood.sign, 3.4, dt);
    if (going) {
      this.leaving += dt;
      this.rolled = leave((this.leaving - 0.45) / (EXIT - 0.5)) * far;
    } else this.rolled = still ? 0 : follow(this.rolled, 0, 7, dt);
  }

  /** The donkey stops dead. The belt slides on until a whole phrase is in the middle. */
  private stop(dt: number): void {
    const { pitch, still } = this;
    if (this.stopped < 0) {
      this.stopped = 0;
      this.from = this.way;
      this.to = Math.ceil((this.way + pitch * 0.2) / pitch) * pitch;
      this.shut = clamp((this.to - this.from) / 420, 0.35, 0.9);
    } else this.stopped += dt;
    this.speed = still ? 0 : follow(this.speed, 0, 9, dt);
    if (this.stopped < LONG_AGO) this.way = still ? 0 : lerp(this.from, this.to, 1 - (1 - clamp(this.stopped / this.shut)) ** 2);
  }

  /** Seconds since the wind dropped, for the papers that have not noticed yet. */
  get fall(): number {
    return this.still && this.stopped >= 0 ? LONG_AGO : Math.max(0, this.stopped);
  }

  /** The trumpet sticks out until the lights go. `blow` is a blast on it. */
  trumpet(night: number): { readonly out: number; readonly blow: number } {
    return { out: 1 - settle(night * 3), blow: this.still ? 0 : smooth(this.since.again, 0, 0.12) * (1 - smooth(this.since.again, 0.5, 0.9)) };
  }
}
