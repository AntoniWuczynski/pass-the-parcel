import { Donkey, Person } from '../../cast.js';
import { cut } from '../../cut.js';
import type { Env } from '../../env.js';
import { Goose } from '../../goose.js';
import { INK, type InkName } from '../../ink.js';
import { clamp, glide, hash, lerp, settle, smooth, wobble } from '../../math.js';
import { fill } from '../../say.js';
import type { Shape } from '../../sdf.js';
import type { Frame, Stage } from '../../types.js';
import type { Feather } from './feather.js';
import type { Weather } from './schema.js';
import { type Street, Town } from './town.js';
import { type Air, blossom } from './weather.js';

/** Everything that happens out of doors: they walk home, they take a bow, and the goose gets what she came for. */

export type Outdoors = 'walk' | 'credits' | 'encore';

/** Where they come from and where they stop, across the room. If the words reach down to the road, they come from beside them. */
const [FROM, TO] = [0.08, 0.55];
/** How far the donkey and the goose are behind. */
const [DONKEY, GOOSE] = [175, 345];
const BOW = 1.5;
const BOUQUET: readonly InkName[] = ['pink', 'white', 'raspberry', 'straw', 'tissue'];

/** Seconds after they have turned to go: each reaches the door, each is inside, the door shuts, the lights go on. */
const WAY = { person: [0, 2.6], donkey: [0.5, 3.4], inside: 0.8, open: 1.7, shut: 4.3, lights: 4.9, all: 6.4 } as const;

interface Flower {
  readonly from: number;
  readonly x: number;
  readonly y: number;
  readonly seed: number;
  t: number;
}

export class WayHome {
  private readonly town: Town;
  private readonly donkey: Donkey;
  private readonly person: Person;
  private readonly flock: Goose;
  private readonly bloom: Shape;
  /** 0 where they come from, 1 where they stop. */
  private walked = 0;
  private steps = 0;
  /** Seconds since they turned to go in. Runs back if the reader does. */
  private going = 0;
  /** Seconds since the last bow began. */
  private bowed = 9;
  private flowers: Flower[] = [];
  /** Below 0 until she has her feather back, then the seconds since. */
  private given = -1;

  constructor(private readonly stage: Stage, private readonly env: Env, private readonly weather: Weather, private readonly air: Air, private readonly feather: Feather) {
    this.town = new Town(stage, env, weather);
    this.donkey = new Donkey(stage.atlas);
    this.person = new Person(stage.atlas, env.person);
    this.flock = new Goose(stage.atlas);
    this.bloom = cut(stage.atlas, blossom(15, 3), 60);
  }

  /** Whether they have got to where they stop. */
  get arrived(): boolean {
    return this.walked >= 1;
  }

  begin(at: Outdoors | undefined): void {
    if (at === 'credits') this.bowed = -1.4;
    if (at !== 'encore') this.given = -1;
    if (at === undefined) this.walked = this.going = 0;
    else if (at !== 'walk') this.walked = 1;
  }

  private street(up: number, dusk: number): Street {
    const { art, safe, hw, tall } = this.stage;
    const wide = tall ? hw * 2 : Math.min(art.w, 900);
    const k = clamp(Math.min(wide / 780, (tall ? art.y + art.h - safe.y : art.h) / 500), 0.36, 1.05);
    if (!tall) return { x: art.x + (art.w - wide) / 2, w: wide, horizon: art.y + art.h * 0.64, k, up, dusk };
    // The spire stays below the buttons, and the smaller the town, the closer together it stands.
    const w = Math.min(wide, 780 * k);
    return { x: -w / 2, w, horizon: Math.max(art.y + art.h * 0.6, safe.y + 370 * k), k, up, dusk };
  }

  /** `flow` is 0 when everything has stopped, `clock` is the weather's own time. */
  draw(f: Frame, at: Outdoors | undefined, up: number, dusk: number, flow: number, clock: number): void {
    const { stage, town, air } = this;
    const { still, hh, tall, words } = stage;
    const street = this.street(up, dusk);
    const { x: left, w, horizon, k } = street;
    const dt = still ? 0 : f.dt * flow;
    const ground = horizon + 96 * k;
    const beside = clamp((words.x + words.w + (GOOSE + 50) * k - left) / w, FROM, TO - 0.05);
    const from = lerp(FROM, beside, tall ? 0 : smooth(words.y + words.h, ground - 134 * k, ground - 110 * k));
    if (up > 0.5 && at === 'walk') this.walked = still ? 1 : Math.min(1, this.walked + (dt * 50 * k) / ((TO - from) * w));
    const walking = at === 'walk' && !still && this.walked < 1;
    if (at === 'encore' && f.bt > 1) this.going = still ? WAY.all : Math.min(WAY.all, this.going + f.dt);
    else if (at !== 'encore') this.going = still ? 0 : Math.max(0, this.going - f.dt * 2.6);
    if (walking || (this.going > 0 && this.going < WAY.shut)) this.steps += walking ? dt : f.dt * 1.25;
    this.bowed += f.dt;

    town.sky(street);
    air.hang(stage, clock, f.pointer, horizon - 20 * k, 1);
    const { going } = this;
    const ajar = smooth(going, WAY.open, WAY.open + 0.5) * (1 - smooth(going, WAY.shut, WAY.shut + 0.4));
    town.land(f, street, smooth(going, WAY.lights, WAY.all), ajar);

    const x = left + w * lerp(from, TO, this.walked);
    const show = still ? 0 : (1 - smooth(up, 0.55, 0.95)) * 500;
    if (this.weather === 'snow')
      for (let i = 0, n = Math.floor((x - left - from * w) / (21 * k)); i < n; i++) town.print(left + from * w + i * 21 * k, ground + (i % 2 ? 7 : -3) * k + 5 + show, k, dusk);
    air.lie(stage, 130, dusk, (i) => {
      const lx = left + (hash(i, 11) * 1.2 - 0.1) * w;
      const behind = Math.min(...[0, DONKEY, GOOSE].map((d) => Math.abs(x - (d + 26) * k - lx)));
      return [lx, ground + lerp(-34, 190, hash(i, 12) ** 1.4) * k + show, walking ? Math.max(0, 1 - behind / (44 * k)) * (12 + hash(i, 15) * 30) * k : 0];
    });
    this.company(f, at, street, x, ground + show, walking ? 1 : 0);
    if (at === 'encore') this.after(f, left + w * 0.45, ground + 34 * k, k, x - GOOSE * k, ground);
    else if (going < WAY.open) stage.goose(x - GOOSE * k, ground + 4 + show - (walking ? Math.abs(Math.sin(this.steps * 5.2)) * 6 * k : 0), 108 * k, { flip: true, z: 42, on: 30, r: this.bow(0.35) * 0.32 });
    if (at === 'credits' && f.bt > 0.9) this.applause(x, ground, k);
    this.bouquets(f, at === 'credits' ? 1 : 0, x, ground, k, hh);
  }

  /** 0 upright, 1 all the way down. The goose is late. */
  private bow(late = 0): number {
    return this.stage.still ? 0 : Math.max(0, Math.sin(clamp((this.bowed - late) / BOW) * Math.PI));
  }

  /** The two of them, on the road or on their way in. */
  private company(f: Frame, at: Outdoors | undefined, street: Street, x: number, ground: number, pace: number): void {
    const { stage: { paper, hw, hh, still }, town, going, steps } = this;
    const { k } = street;
    const door = town.doorstep(street);
    const bow = this.bow();
    if (going >= WAY.shut) return;
    // Through the door means out of sight, so nothing of them shows beyond its frame.
    if (going > 0) paper.clip(-hw * 2, -hh * 2, hw * 2 + door.x + door.h * 0.24, hh * 4);
    const way = ([from, to]: readonly [number, number], behind: number, tall: number): { readonly x: number; readonly y: number; readonly size: number; readonly step: number } => {
      const p = glide(clamp((going - from) / (to - from)));
      const q = clamp((going - to) / WAY.inside);
      return { x: lerp(x - behind * k, door.x, p) + q * door.h * 1.1, y: lerp(ground, door.y + 3 * k, p), size: lerp(tall * k, door.h * 0.94, p), step: going > from && going < to + WAY.inside ? 1 : 0 };
    };
    const z = lerp(44, 24, clamp(going / 3));
    const donkey = way(WAY.donkey, DONKEY, 216);
    const person = way(WAY.person, 0, 225);
    const proud = at === 'credits';
    this.donkey.draw(paper, donkey.x, donkey.y + (going > 0 ? 0 : 10 * k), donkey.size, still ? 0 : steps + (pace ? 0 : f.t * 0.2), {
      pace: Math.max(pace, donkey.step) * 0.9, ears: proud ? 1 : 0.3, nod: bow * 0.5, front: proud && bow < 0.02 && going === 0, z, on: 30 - (44 - z),
    });
    this.person.draw(paper, person.x, person.y, person.size, still ? 0 : steps + (pace ? 0 : f.t * 0.2), {
      walk: Math.max(pace, person.step), coat: true, nod: bow * 0.45, r: bow * 0.12, arm: lerp(0.15, -0.7, bow), z: z + 4, on: 30 - (44 - z),
    });
    if (going > 0) paper.clip();
  }

  private applause(x: number, ground: number, k: number): void {
    const { stage, env } = this;
    const act = (): void => {
      if (this.bowed > BOW * 0.8) this.bowed = 0;
      for (let i = 0; i < 6; i++) {
        const seed = this.flowers.length + Math.round(this.bowed * 7) + i;
        this.flowers.push({ from: (hash(seed, 21) * 2 - 1) * 460, x: lerp(-300, 130, hash(seed, 22)), y: lerp(16, 78, hash(seed, 23)), seed, t: stage.still ? 9 : -hash(seed, 24) * 0.5 });
      }
      this.flowers = this.flowers.slice(-60);
    };
    const hot = stage.spot('bow', env.say.middleClap, x - 85 * k, ground - 105 * k, 330 * k, 225 * k, act);
    if (hot) stage.slip(env.say.middleClap, x - 60 * k, ground - 235 * k, { width: 160 });
  }

  /** What the audience throws. */
  private bouquets(f: Frame, shown: number, x: number, ground: number, k: number, hh: number): void {
    const { stage: { paper, sound }, flowers, bloom } = this;
    if (!shown) this.flowers = [];
    for (const flower of flowers) {
      const before = flower.t;
      flower.t += f.dt;
      if (flower.t <= 0) continue;
      const p = clamp(flower.t / 0.8);
      if (before > 0 && before < 0.8 && flower.t >= 0.8) sound.hit('tap', 0.2);
      paper.put(bloom, x + lerp(flower.from, flower.x, p) * k, lerp(hh + 60, ground + flower.y * k, settle(p)) - Math.sin(p * Math.PI) * 190 * k, {
        c: INK[BOUQUET[flower.seed % BOUQUET.length] ?? 'pink'], s: k * (1 + (1 - p) * 0.9), r: flower.seed + (1 - p) * 5, rx: p < 1 ? 0 : 0.8, z: p < 1 ? 60 + (1 - p) * 90 : 32, on: 30,
      });
    }
  }

  /** The last thing on the page, and the only one that asks the reader for something. */
  private after(f: Frame, x: number, ground: number, k: number, fromX: number, fromY: number): void {
    const { stage, env, feather, flock } = this;
    const { still, sound, paper, hw, hh, tall } = stage;
    const come = still ? 1 : glide(clamp((f.bt - 0.9) / 1.9));
    const size = lerp(108, 235, come) * k;
    const [gx, gy] = [lerp(fromX, x, come), lerp(fromY + 4, ground, come)];
    const hop = come > 0 && come < 1 ? Math.abs(Math.sin(f.bt * 10)) * 12 * k * (1 - come * 0.5) : 0;
    const before = this.given;
    if (before >= 0) this.given += f.dt;
    const { given } = this;
    const at = (when: number): boolean => given > when && before <= when;
    if (at(0.9)) sound.hit('honk');
    if (at(1.7)) sound.hit('honk', 0.8);
    if (at(2.5)) sound.hit('flutter');
    const stuck = [x - 205 * k, ground - 6 * k] as const;
    if (given < 2.5 && !(still && given >= 0)) {
      const taken = given < 0 ? 0 : settle(given / 0.8);
      stage.goose(gx, gy - hop - (given > 0.9 ? Math.abs(Math.sin(given * 9)) * 14 * k : 0), size, { flip: come < 0.96, z: 52, on: 30 });
      // It comes down like a dart, and trembles.
      const fall = still ? 1 : clamp((f.bt - 1.9) / 0.4);
      const tremble = fall < 1 ? 0 : Math.sin(f.bt * 34) * Math.exp(-(f.bt - 2.3) * 3.4) * 0.16;
      if (f.bt >= 2.3 && f.bt - f.dt < 2.3) sound.hit('tap', 0.5);
      feather.nib = {
        x: lerp(stuck[0], gx + 54 * k, taken), y: lerp(lerp(-hh - 260 * k, stuck[1], fall * fall), ground - 100 * k, taken),
        r: lerp(-0.24 + (still ? 0 : tremble + wobble(f.t) * 0.02), 0.9, taken), s: lerp(1.02, 0.42, taken) * k,
      };
      feather.draw(50);
      if (given < 0 && (still || f.bt > 2.4)) {
        const hot = stage.spot('quill', env.say.middleGive, stuck[0] + 26 * k, stuck[1] - 95 * k, 130 * k, 220 * k, () => {
          this.given = 0;
          sound.hit('flutter');
        });
        if (hot) stage.slip(env.say.middleGive, stuck[0] + 30 * k, stuck[1] - 215 * k, { width: 220 });
      }
      return;
    }
    // One for every layer she was found in. The others come in low from the left, clear of the words, and then all go up past the moon.
    const n = Math.max(1, stage.geese);
    const t = still ? 0.42 : (given - 2.5) / 7;
    const [low, high, end] = [ground - 130 * k, -hh * 0.9, hw * 1.35];
    for (let i = 0; i < n && t < 1.5; i++) {
      const rank = Math.ceil(i / 2);
      const away = 1 - (1 - clamp(t * 1.12 - rank * 0.022)) ** 1.5;
      const shrink = lerp(1, 0.34, away);
      const bx = lerp(x, end, away) - rank * 150 * k * shrink - (i ? (1 - settle(t * 1.8)) * hw * 1.2 : 0);
      const up = 1 - (1 - clamp((bx - x) / (end - x))) ** 1.7;
      const by = lerp(low, high, up) + (i % 2 ? 62 : -26) * rank * k * shrink * lerp(0.4, 1, up);
      flock.draw(paper, bx, by, size * shrink, still ? 0.5 + i : f.t + i * 0.21, 0, { pose: 'fly', flip: true, z: 60 + away * 50 });
    }
    const { say, names, number } = env;
    const text = stage.geese >= names.length ? say.middleAll : stage.geese ? say.middleSome : say.middleNone;
    stage.slip(fill(text, { n: number(stage.geese), all: number(names.length) }), x - (tall ? 20 : 55) * k, ground + (tall ? 26 : 8) * k, { width: 300, side: tall ? 'below' : 'left' });
    // And she has lost another one.
    const down = still ? 1 : clamp((given - 9.5) / 6);
    if (down <= 0) return;
    const sway = Math.sin(down * 15) * (1 - down);
    feather.nib = { x: lerp(x + 150 * k, x - 10 * k, down) + sway * 110 * k, y: lerp(-hh - 60, ground + 8 * k, down), r: 0.75 + sway * 0.7, s: 0.8 * k };
    feather.draw(down < 1 ? 60 : 32);
  }
}
