import { Person } from '../../cast.js';
import { type Outline, along, box, cut, disc, star } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { type Point, type RGB, TAU, clamp, follow, glide, hash, lerp, mix3, settle, smooth, wobble } from '../../math.js';
import type { Shape } from '../../sdf.js';
import type { Thing } from '../../things/things.js';
import type { Frame, Stage } from '../../types.js';
import { Film } from './film.js';
import { gap } from '../../gap.js';
import { dark, minutes, skyOf, teller, until } from './hours.js';
import { Laptop } from './laptop.js';

/** A bedroom at night. Its own units: x runs from the headboard at -770 to the footboard at 0, the floor begins at y 250. */

const NIGHT_LIGHT: RGB = [0.54, 0.48, 0.7];
const STRIPES: readonly InkName[] = ['poppy', 'white', 'leaf', 'pink', 'raspberry', 'marigold', 'cornflower', 'white', 'poppy', 'pink', 'leaf', 'raspberry'];
/** Where the clock hangs. */
const CLOCK: Point = [-286, -250];
/** The window at its largest: its middle, how wide it is and where it begins. */
const [PANE, WIDE, LINTEL] = [-628, 206, -444] as const;
/** What the room takes up on a tall screen, above the bed and below it, and from the near side of the window to the far side of the door. */
const [HIGH, FLOOR, WALL] = [335, 378, 706] as const;
/** Seconds until a phone that has been switched off is on again. */
const RELAPSE = 2.6;

/** Where the blanket's upper edge runs over whoever is under it: chest, stomach, knees, toes. */
const ridge = (x: number): number => {
  const bumps: readonly Point[] = [[-352, -58], [-312, -96], [-252, -78], [-178, -136], [-120, -82], [-84, -76], [-58, -122], [-38, -96], [-24, 40]];
  for (let i = 1; i < bumps.length; i++) {
    const [x0, y0] = bumps[i - 1] ?? [0, 0];
    const [x1, y1] = bumps[i] ?? [0, 0];
    if (x <= x1) return lerp(y0, y1, smooth(x, x0, x1));
  }
  return 40;
};

interface Bed {
  readonly time?: string | undefined;
  readonly film?: readonly Thing[] | undefined;
}

interface Awake {
  readonly time?: string | undefined;
  readonly label?: string | undefined;
}

export class Room {
  private readonly person: Person;
  private readonly film: Film | null;
  private readonly laptop: Laptop | null;
  private readonly headboard: Shape;
  private readonly footboard: Shape;
  private readonly pillow: Shape;
  private readonly mattress: Shape;
  private readonly stripes: readonly Shape[];
  private readonly fold: Shape;
  private readonly slipper: Shape;
  private readonly toe: Shape;
  private readonly moon: Shape;
  private readonly sun: Shape;
  private readonly phone: Shape;
  private readonly screen: Shape;
  private readonly rim: Shape;
  private readonly dial: Shape;
  private readonly hand: Shape;
  private readonly petals: Shape;
  private readonly beams: readonly Shape[];
  private readonly knob: Shape;
  /** The times of the two pages, in minutes. */
  private readonly times: readonly (number | undefined)[];
  private readonly tell: (m: number) => string;
  /** Seconds the phone will stay off, and how far off it is. */
  private off = 0;
  private asleep = 0;
  /** The sheet of night that lies over the bed. It is as bright as the phone, because it lies over the person too. */
  private veil: RGB = NIGHT_LIGHT;
  private told = 0;
  private lift = 0;
  private ox = 0;
  private oy = 0;
  private s = 1;
  /** Where the window begins. */
  private lintel: number = LINTEL;

  constructor(private readonly stage: Stage, private readonly env: Env, private readonly bed: Bed | undefined, awake: Awake | undefined, private readonly name: string) {
    const { atlas } = stage;
    const curve = (d: string, seed: number, res = 150, step = 12): Shape => cut(atlas, along(d, step, 0.8, seed), res);
    const poly = (points: Outline, res = 80): Shape => cut(atlas, [points], res);
    this.person = new Person(atlas, env.person);
    this.film = bed ? new Film(stage, bed.film ?? []) : null;
    this.laptop = awake ? new Laptop(stage, env, awake.label ?? '') : null;
    this.times = [bed?.time, awake?.time].map((t) => (t === undefined ? undefined : minutes(t)));
    this.tell = teller(env);
    const heart = along('M 0 34 C -44 2 -34 -34 -10 -30 C -3 -29 0 -20 0 -14 C 0 -20 4 -30 12 -30 C 36 -32 42 4 0 34 Z', 9, 0.6, 4);
    this.headboard = cut(atlas, [...along('M -74 330 L -80 -120 C -84 -176 -40 -182 -30 -214 C -14 -250 22 -250 34 -214 C 44 -182 84 -174 80 -118 L 76 330 Z', 16, 0.8, 5), ...heart.map((h) => h.map(([x, y]): Point => [x, y - 116]))], 320);
    this.footboard = curve('M -26 176 L -28 -100 C -30 -134 26 -138 28 -102 L 25 176 Z', 6, 200, 15);
    this.pillow = curve('M -130 14 C -150 -30 -116 -66 -70 -58 C -30 -70 40 -70 92 -56 C 132 -58 150 -20 130 18 C 138 52 104 64 60 56 C 10 66 -50 66 -92 56 C -128 60 -142 40 -130 14 Z', 7, 180, 15);
    this.mattress = poly(box(700, 150, 3, 8), 200);
    const wide = (-30 - -352) / STRIPES.length;
    this.stripes = STRIPES.map((_, i) => {
      const x0 = -352 + i * wide;
      const x1 = x0 + wide + 1.5;
      const low = (x: number): number => lerp(-404, -38, (x + 352) / 322);
      const mid = (x: number): number => lerp(x, low(x), 0.4) + Math.sin(x * 0.03) * 5;
      const hem = 232 + (i % 2) * 7;
      return poly([[x0, ridge(x0)], [(x0 + x1) / 2, ridge((x0 + x1) / 2)], [x1, ridge(x1)], [mid(x1), 80], [low(x1), hem], [(low(x0) + low(x1)) / 2, hem + 15], [low(x0), hem], [mid(x0), 80]], 130);
    });
    this.fold = curve('M -366 -46 C -358 -78 -334 -76 -332 -54 C -342 10 -366 130 -386 238 C -396 250 -424 246 -426 232 C -404 130 -378 40 -366 -46 Z', 9, 240, 14);
    this.slipper = curve('M -40 2 C -44 -14 -10 -22 14 -20 C 44 -20 62 -10 60 2 C 56 12 -34 14 -40 2 Z', 10, 100, 9);
    this.toe = curve('M -2 -20 C 2 -44 58 -40 62 -2 C 58 10 16 10 6 6 C -2 0 -4 -10 -2 -20 Z', 11, 80, 8);
    this.moon = curve('M 10 -50 C -30 -46 -54 -18 -48 14 C -42 44 -10 58 22 46 C -2 38 -16 20 -16 -4 C -16 -24 -8 -40 10 -50 Z', 12, 110, 11);
    this.sun = poly(star(14, 46, 35, 0.04, 6), 100);
    this.phone = poly([[-36, -62], [-30, -68], [31, -67], [37, -60], [36, 62], [30, 67], [-31, 68], [-37, 61]], 120);
    this.screen = poly([[-29, -57], [29, -58], [30, 56], [-29, 58]], 100);
    this.rim = poly(disc(58, 17, 0.015, 3), 130);
    const marks = Array.from({ length: 12 }, (_, i): Outline => {
      const a = (i / 12) * TAU;
      const [w, deep] = i % 3 ? [2, 5] : [3.4, 9];
      const at = (r: number, side: number): Point => [Math.sin(a) * r + Math.cos(a) * side, -Math.cos(a) * r + Math.sin(a) * side];
      return [at(41, -w), at(41, w), at(41 - deep, w), at(41 - deep, -w)];
    });
    this.dial = cut(atlas, [disc(48, 19, 0.012, 4), ...marks], 130);
    this.hand = poly([[-3.4, 6], [-2.6, -34], [0, -38], [2.6, -34], [3.4, 6]], 50);
    this.petals = poly(star(8, 34, 17, 0.06, 5), 80);
    this.beams = [
      poly([[-26, -50], [44, -22], [92, 110], [70, 226], [-30, 282], [-170, 268], [-232, 196], [-160, 60]], 110),
      poly([[-26, -48], [42, -20], [36, 90], [-10, 190], [-96, 214], [-176, 176], [-128, 60]], 100),
    ];
    this.knob = poly(disc(12, 8, 0.05, 20), 36);
  }

  /** `on` slides the night in, `later` runs from one page of the two to the other. */
  draw(f: Frame, on: number, later: number, live: boolean): void {
    const { stage, film, bed } = this;
    const { paper, hw, hh, tall } = stage;
    const { t } = f;
    const slide = (1 - settle(on)) * hw * 2.2;
    const e = glide(smooth(later, 0, 0.9));
    this.place(e);
    this.ox += slide;
    const { s } = this;
    const awake = this.resist(f, e);

    const flicker = stage.still ? 1 : 0.86 + 0.14 * hash(Math.floor(t * 6), 5);
    const glow = film ? awake * flicker : 0;
    this.veil = mix3(NIGHT_LIGHT, mix3(film?.light ?? INK.white, INK.white, 0.72), glow * 0.94);

    /** Nothing leaves the sheet that slides in. */
    const trim = (): void => paper.clip(slide - hw - 20, -hh, hw * 2 + 40, hh * 2);
    const shift = (tall ? -58 : -84) * e;
    const breath = wobble(t * 1.1) * 2 * (0.4 + e);
    trim();
    paper.push(this.ox, this.oy, 0, s);
    this.wall();
    this.slippers(shift * 0.4);
    paper.push(shift, 0);
    this.bedstead();
    // Whatever is under the blanket would only show where it lies flat.
    paper.clip(-1500, -1500, 1500 - 302, 3000);
    this.person.draw(paper, -34, -6 - breath * 0.4, 560, t, { r: -Math.PI / 2, z: 10, on: 6, arm: lerp(-2.02, 1.72, glide(e)), far: lerp(-2.12, -0.5, e), nod: lerp(0.12, -0.1, Math.max(e, this.asleep * 0.5)), lids: Math.max(e, 1 - awake), tired: true });
    paper.pop();
    paper.pop();
    trim();
    paper.push(this.ox + shift * s, this.oy, 0, s);
    this.blanket(breath);
    paper.pop();
    paper.multiply(true);
    paper.rect(slide, 0, hw * 2 + 40, hh * 2 + 40, { c: this.veil, z: 0, shade: 0 });
    paper.multiply(false);

    paper.push(this.ox, this.oy, 0, s);
    this.window(e);
    const px = lerp(-470, tall ? -440 : -462, e);
    const py = lerp(-206, -92, e) + (1 - e) * wobble(t * 1.4) * 2.5 - Math.sin(e * Math.PI) * 36 + this.asleep * 26;
    const turn = lerp(0.42, 1.42, e);
    if (film && bed) {
      this.light(px, py, film.light, glow);
      film.draw(t, Math.max(e, this.asleep * 0.001), awake < 0.5);
    }
    this.clock(f, e, live);
    paper.put(this.phone, px, py, { c: INK.aubergine, z: 7, on: 3, r: turn });
    paper.put(this.screen, px, py, { c: mix3(film?.light ?? INK.night, INK.night, film ? 1 - awake * 0.96 : 0.86), z: 7.5, on: 7, r: turn });
    if (film && awake > 0.5) film.screen(px, py, 54, turn, 7.5);
    if (!this.laptop || later <= 0) stage.goose(-74, -99, 104, { pose: 'sleep', z: 20 });
    paper.pop();
    if (this.laptop && later > 0) this.laptop.draw(f, later, { x: this.ox, y: this.oy, s }, live && later > 0.95);
    paper.clip();
    if (live && e < 0.5 && film) this.temptation(px, py);
  }

  /** Nothing on the wall may hang behind the name of the chapter or the page's own buttons. */
  private place(e: number): void {
    const { stage, stage: { art, safe, hw, tall } } = this;
    const { left, right, top, under } = gap(stage, this.name);
    let from = top;
    if (tall) {
      // The whole width below them, or what is between them, whichever makes the larger room.
      const foot = art.y + art.h;
      const below = (foot - safe.y) / (HIGH + FLOOR);
      const between = Math.min((foot - top) / (HIGH + FLOOR), (right - left) / WALL);
      const up = smooth(between - below, 0, 0.06);
      const s = clamp(Math.max(below, between), 0.45, 0.84);
      this.s = s;
      from = lerp(safe.y, top, up);
      this.ox = lerp(Math.min(hw + 2, 800 * s - hw + Math.max(0, hw - 430 * s)), (left + right) / 2 - (PANE - WIDE / 2 + WALL / 2) * s, up);
      this.oy = foot - lerp(FLOOR, 320, e) * s - Math.max(0, foot - from - (HIGH + FLOOR) * s) * 0.36;
    } else {
      const s = clamp(art.w / 770, 1, 1.1);
      this.s = s;
      // On the way in the words are still crossing the page, so the bed goes where they will not be.
      this.ox = Math.min(art.x + art.w, hw * 0.07);
      this.oy = 500 - 500 * s;
      if (this.ox + (PANE - WIDE / 2) * s < left) from = under;
    }
    this.lintel = Math.max(LINTEL, (from - this.oy) / this.s);
  }

  /** How awake the phone is. Nobody has ever kept it off for long. */
  private resist(f: Frame, e: number): number {
    this.off = Math.max(0, this.off - f.dt);
    this.asleep = follow(this.asleep, this.off > 0 ? 1 : 0, this.off > 0 ? 9 : 14, f.dt);
    const awake = (1 - this.asleep) * (1 - e);
    if (!this.stage.still && awake > 0.6) this.film?.forward(f.dt * 1.7 * awake);
    return awake;
  }

  private temptation(px: number, py: number): void {
    const { stage, s } = this;
    const hot = stage.spot('phone', this.env.say.clockPhone, this.ox + px * s, this.oy + py * s, 130 * s, 160 * s, () => {
      this.off = this.off > 0 ? 0 : RELAPSE;
      stage.sound.hit('click');
    });
    this.lift = hot ? 1 : 0;
  }

  /** An ink as it looks at night. `lit` is how much of the phone's light falls on it. */
  private ink(c: RGB, lit = 0): RGB {
    const { veil } = this;
    const [r, g, b] = mix3(NIGHT_LIGHT, veil, lit);
    return [(c[0] * r) / veil[0], (c[1] * g) / veil[1], (c[2] * b) / veil[2]];
  }

  /** Light is paper too: thin sheets of it, falling out of the phone onto a face. */
  private light(x: number, y: number, c: RGB, a: number): void {
    if (a < 0.02) return;
    const pale = mix3(c, INK.white, 0.6);
    this.beams.forEach((beam) => this.stage.paper.put(beam, x, y, { c: pale, a: a * 0.1, s: 1 + this.lift * 0.05, z: 0, shade: 0 }));
  }

  private wall(): void {
    const { stage: { paper, hw }, lintel } = this;
    const far = hw * 6;
    const drop = lintel - LINTEL;
    paper.rect(0, 0, far * 2, 2000, { c: this.ink(INK.night), z: 1, shade: 0 });
    paper.rect(0, 250 + 1000, far * 2, 2000, { c: this.ink(mix3(INK.aubergine, INK.beetroot, 0.55)), z: 2, off: 3, seed: 2 });
    for (let i = 0; i < 3; i++) paper.rect(0, 300 + i * i * 34 + i * 40, far * 2, 3 + i, { c: this.ink(INK.aubergine), z: 0.4, off: 1, seed: i + 5 });
    paper.rect(-124, -84 + drop / 2, 196, 680 - drop, { c: this.ink(INK.lilac), z: 3, off: 3, seed: 10 });
    paper.rect(-124, -70 + drop / 2, 164, 652 - drop, { c: this.ink(INK.raspberry), z: 4, on: 3, off: 2, seed: 11 });
    for (const [y, h] of [[drop - 278, 176], [drop - 44, 236]] as const) {
      paper.rect(-124, y, 112, h, { c: this.ink(INK.beetroot), z: 4.6, on: 4, off: 3, seed: h });
      paper.rect(-124, y, 84, h - 28, { c: this.ink(INK.raspberry), z: 5.2, on: 4.6, off: 3, seed: h + 1 });
    }
    paper.put(this.knob, -188, -138, { c: this.ink(INK.straw), z: 7, on: 4 });
  }

  /** What it is like outside does not depend on what it is like in here. */
  private window(e: number): void {
    const { stage: { paper, tall }, times, lintel } = this;
    const at = (e < 0.5 ? times[0] : times[1]) ?? times[0] ?? times[1];
    const late = at === undefined || dark(at) > 0.6;
    const frame = mix3(INK.night, INK.lilac, 0.58);
    const h = 236 - (lintel - LINTEL) * 0.65;
    const [x, y] = [PANE - (tall ? 0 : e * 40), lintel + h / 2];
    paper.rect(x, y, WIDE, h, { c: frame, z: 4, off: 3, seed: 6 });
    paper.rect(x, y, WIDE - 30, h - 30, { c: late ? mix3(INK.night, INK.cornflower, 0.55) : skyOf(at), z: 4.4, on: 4, off: 2, seed: 7 });
    // It moves on while nobody sleeps.
    paper.put(late ? this.moon : this.sun, x + lerp(42, -34, e), y + lerp(-0.41, 0.4, e) * (h - 114), { c: late ? INK.straw : INK.marigold, z: 5, on: 4.4, r: 0.3, s: 0.8 });
    paper.rect(x, y, 9, h - 30, { c: frame, z: 6, on: 4.4, off: 1, seed: 8 });
    paper.rect(x, y - 6, WIDE - 30, 9, { c: frame, z: 6, on: 4.4, off: 1, seed: 9 });
  }

  private bedstead(): void {
    const { paper } = this.stage;
    paper.put(this.headboard, -706, 60, { c: this.ink(INK.leaf, 0.14), z: 5 });
    paper.rect(-380, 262, 680, 46, { c: this.ink(INK.leaf), z: 5, off: 3, seed: 12 });
    paper.put(this.mattress, -370, 172, { c: this.ink(INK.white, 0.18), c2: this.ink(INK.sky, 0.18), pattern: 'gingham', repeat: 42, z: 7, on: 5 });
    paper.put(this.pillow, -590, 72, { c: this.ink(INK.white, 0.62), z: 9, on: 5, r: -0.06 });
  }

  private blanket(breath: number): void {
    const { paper } = this.stage;
    STRIPES.forEach((c, i) => {
      const stripe = this.stripes[i];
      if (stripe) paper.put(stripe, 0, -breath * (1 - i / 16), { c: this.ink(INK[c], Math.max(0, 0.42 - i * 0.12)), z: 13 + (i % 2) * 0.8, on: 11 });
    });
    paper.put(this.fold, 0, -breath, { c: this.ink(INK.white, 0.55), z: 15, on: 12 });
    paper.put(this.footboard, -22, 124, { c: this.ink(INK.leaf), z: 17, on: 4 });
  }

  private slippers(shift: number): void {
    const { paper } = this.stage;
    for (const [x, y, r] of [[-640, 344, -0.1], [-560, 366, 0.16]] as const) {
      paper.put(this.slipper, x + shift, y, { c: this.ink(INK.beetroot), z: 3, r, s: 0.95 });
      paper.put(this.toe, x + shift, y, { c: this.ink(INK.marigold), z: 6, on: 3, r, s: 0.95 });
    }
  }

  /** A clock, if there is a time to show. Otherwise somebody has framed a flower. */
  private clock(f: Frame, e: number, live: boolean): void {
    const { stage, times: [first, second], s } = this;
    const { paper } = stage;
    const [x, y] = CLOCK;
    const at = e < 0.5 ? first : second;
    // Changing one for the other, whoever does it turns it round.
    const flip = (first === undefined) === (second === undefined) || e <= 0 || e >= 1 ? 1 : Math.abs(Math.cos(e * Math.PI));
    paper.push(x, y, wobble(f.t * 0.5) * 0.02, flip);
    if (at === undefined) {
      paper.rect(0, 0, 92, 104, { c: INK.straw, z: 5, off: 2, seed: 41 });
      paper.rect(0, 0, 70, 82, { c: INK.white, z: 5.4, on: 5, off: 1.5, seed: 42 });
      paper.put(this.petals, 0, -2, { c: INK.raspberry, z: 6, on: 5.4 });
      paper.put(this.petals, 0, -2, { c: INK.marigold, z: 6.6, on: 6, s: 0.5, r: 0.4 });
    } else {
      // Two times on two pages: the hands run on from the first to the second.
      const now = first === undefined || second === undefined ? at : first + (until(first, second) % 720) * e;
      paper.put(this.rim, 0, 0, { c: INK.straw, z: 6 });
      paper.put(this.dial, 0, 0, { c: INK.white, z: 6.6, on: 6 });
      paper.put(this.hand, 0, 0, { c: INK.aubergine, z: 7.6, on: 6.6, r: (now / 720) * TAU, s: 0.72 });
      paper.put(this.hand, 0, 0, { c: INK.poppy, z: 8.4, on: 7.6, r: (now / 60) * TAU, s: 1.02 });
      paper.put(this.knob, 0, 0, { c: INK.aubergine, z: 9, on: 8.4, s: 0.42 });
    }
    paper.pop();
    if (at === undefined || !live || (e > 0 && e < 1)) return;
    const text = this.tell(at);
    // The goose sits on its right later on, with a match in her beak.
    const way = e < 0.5 ? 1 : -1;
    if (stage.spot('wallclock', text, this.ox + x * s, this.oy + y * s, 116 * s, 116 * s, () => { this.told = 3; }) || this.told > 0) stage.slip(text, this.ox + (x + 60 * way) * s, this.oy + y * s, { side: way > 0 ? 'right' : 'left', width: 120 });
    this.told = Math.max(0, this.told - f.dt);
  }
}
