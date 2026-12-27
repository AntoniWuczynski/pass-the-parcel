import { type Outline, along, cut, disc, star } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { wide } from '../../lettering.js';
import { type Point, type RGB, TAU, clamp, follow, glide, hash, lerp, mix3, settle, smooth } from '../../math.js';
import type { Shape } from '../../sdf.js';
import type { Frame, Pointer, Rect, Stage } from '../../types.js';
import { gap } from '../../gap.js';
import { hourly } from './hours.js';

/** A day as a folk sun: 24 rays, midnight at the top, clockwise, each as long as its hour. Drawn around (0, 0). */

const HOURS = 24;
/** Where every ray begins to count. */
export const RIM = 150;
/** An hour with nothing in it leaves a mark of this length, whatever the others are. */
const EMPTY = 44;
/** The least that can still be seen beyond the crown. */
const LEAST = 14;
/** How far the goose looks out from behind it. */
const PEEKS = 96;
/** From the point of a ray to the middle of its number, in heights of the print. */
const AWAY = 0.62;
/** What stays free around it. */
const MARGIN = 12;

/** What the rays are cut from: dark paper at night, warm paper by day. */
const RAYS: readonly (readonly [InkName, InkName, InkName])[] = [
  ['night', 'cornflower', 'straw'], ['petrol', 'lilac', 'night'], ['aubergine', 'cornflower', 'pink'], ['cornflower', 'night', 'white'],
  ['lilac', 'night', 'white'], ['lilac', 'aubergine', 'white'], ['pink', 'raspberry', 'white'], ['straw', 'poppy', 'white'],
  ['straw', 'poppy', 'white'], ['marigold', 'straw', 'white'], ['marigold', 'poppy', 'white'], ['poppy', 'straw', 'raspberry'],
  ['marigold', 'raspberry', 'white'], ['poppy', 'straw', 'beetroot'], ['raspberry', 'marigold', 'white'], ['marigold', 'poppy', 'straw'],
  ['poppy', 'pink', 'beetroot'], ['raspberry', 'straw', 'poppy'], ['marigold', 'beetroot', 'white'], ['poppy', 'straw', 'raspberry'],
  ['raspberry', 'pink', 'beetroot'], ['beetroot', 'lilac', 'poppy'], ['cornflower', 'aubergine', 'sky'], ['night', 'lilac', 'poppy'],
];

/** How long the rays are. A day that is all peak gets longer ones than a day that is the same throughout. */
export const lengths = (hours: readonly number[]): readonly number[] => {
  const most = Math.max(...hours, 1);
  const mean = hours.reduce((a, b) => a + b, 0) / HOURS;
  const longest = lerp(290, 210, mean / most);
  return hours.map((n) => (n ? Math.max(LEAST, (n / most) * longest) : 0));
};

/** A blade pointing up from the rim. `from` and `to` pick a stretch of it, `teeth` snips both edges. */
export const blade = (length: number, from: number, to: number, slim: number, teeth = 0): Outline => {
  const half = (u: number): number => slim * (u < 0.62 ? lerp(17, 18 + length * 0.074, u / 0.62) : lerp(18 + length * 0.074, 1.5, ((u - 0.62) / 0.38) ** 1.3));
  const marks = teeth ? Array.from({ length: teeth + 1 }, (_, i) => i / teeth) : [0, 0.34, 0.62, 0.8, 0.93, 1];
  const side = marks.map((m, i) => [half(lerp(from, to, m)) * (teeth && i % 2 ? 0.5 : 1), -(RIM + length * lerp(from, to, m))] as const);
  const foot = from === 0 ? [[17 * slim, -RIM + 30], [-17 * slim, -RIM + 30]] as const : [];
  return [...side, ...side.map(([x, y]) => [-x, y] as const).reverse(), ...foot.map(([x, y]) => [-x, y] as const)];
};

/** The last layer: a bud near the point. */
const bud = (length: number): Outline => {
  const w = 5 + length * 0.032;
  const at = (u: number): number => -(RIM + length * u);
  return [[0, at(0.36)], [w * 0.8, at(0.5)], [w, at(0.63)], [w * 0.55, at(0.75)], [0, at(0.86)], [-w * 0.6, at(0.75)], [-w, at(0.62)], [-w * 0.75, at(0.5)]];
};

interface Ray {
  readonly n: number;
  readonly length: number;
  readonly says: string;
  readonly outer: Shape;
  readonly inner: Shape | null;
  readonly tip: Shape | null;
  lift: number;
}

export class Sun {
  private readonly rays: readonly Ray[];
  /** The mark left by an hour with nothing in it. */
  private readonly hole: Shape;
  /** Whatever sticks out: the points of the rays, the goose, and the corners of the numbers. The first pair grows with the sun, the second with the print. */
  private readonly ends: readonly (readonly [x: number, y: number, px: number, py: number])[];
  /** 0 has slept well, 1 has seen most of its nights. */
  private readonly tired: number;
  /** Between which two hours it is quietest. That is where the goose is. */
  private readonly quiet: number;
  private readonly crown: Shape;
  private readonly plate: Shape;
  private readonly lace: Shape;
  private readonly face: Shape;
  private readonly white: Shape;
  private readonly iris: Shape;
  private readonly pupil: Shape;
  private readonly lid: Shape;
  private readonly shut: Shape;
  private readonly lash: Shape;
  private readonly bag: Shape;
  private readonly brow: Shape;
  private readonly nose: Shape;
  private readonly cheek: Shape;
  private readonly bloom: Shape;
  private readonly lips: Shape;
  private readonly yawn: Shape;
  /** The button pressed last, and the hour that was meant. */
  private button = -1;
  private chosen = -1;
  private pressed = false;
  private until = 0;
  private last: Pointer | null = null;
  /** Seconds left of whatever a finger in the face has caused. */
  private poked = 0;
  private lookX = 0;
  private lookY = 0;
  private clock = 0;
  private x = 0;
  private y = 0;
  private s = 1;

  constructor(private readonly stage: Stage, private readonly env: Env, hours: readonly number[], private readonly name: string) {
    const { atlas } = stage;
    const curve = (d: string, seed: number, res: number, step = 10): Shape => cut(atlas, along(d, step, 0.6, seed), res);
    const says = hourly(env);
    const total = hours.reduce((a, b) => a + b, 0);
    this.rays = lengths(hours).map((l, h) => {
      const res = 60 + l * 0.55;
      return {
        n: hours[h] ?? 0, length: l, lift: 0, says: says[h] ?? '',
        outer: cut(atlas, [blade(l || EMPTY, 0, 1, 1)], res),
        inner: l > 40 ? cut(atlas, [blade(l, 0.08, 0.86, 0.68, 2 * Math.round(3 + l / 34))], res) : null,
        tip: l > 90 ? cut(atlas, [bud(l)], 70) : null,
      };
    });
    this.hole = cut(atlas, [blade(EMPTY, 0, 1, 1)], 90);
    const late = hours.reduce((sum, n, h) => sum + (h >= 22 || h < 6 ? n : 0), 0);
    this.tired = smooth(late / Math.max(1, total), 0.04, 0.22);
    // One place between every two numbers.
    const places = Array.from({ length: 8 }, (_, i) => i * 3 + 1);
    const busy = (h: number): number => (hours[h] ?? 0) + (hours[h + 1] ?? 0);
    this.quiet = places.reduce((best, h) => (busy(h) < busy(best) ? h : best)) + 0.5;
    const end = (h: number, far: number, out = 0, w = 0, down = 0): readonly [number, number, number, number] => {
      const [x, y] = [Math.sin((h / HOURS) * TAU), -Math.cos((h / HOURS) * TAU)];
      return [x * far, y * far, x * out + w, y * out + down];
    };
    this.ends = [end(this.quiet, RIM + PEEKS), ...this.rays.flatMap(({ length }, h) => {
      const far = RIM + (length || EMPTY);
      const half = wide(env.number(h)) / 2;
      return [end(h, far), ...(h % 3 ? [] : [-half, half].flatMap((w) => [-0.36, 0.36].map((down) => end(h, far + 8, AWAY, w, down))))];
    })];

    this.crown = cut(atlas, [star(24, RIM + 4, RIM - 20, 0.012, 4)], 250);
    this.plate = cut(atlas, [disc(128, 19, 0.018, 5)], 150);
    this.lace = cut(atlas, [star(32, 123, 109, 0.012, 6)], 240);
    this.face = cut(atlas, [disc(107, 17, 0.022, 7)], 150);
    this.white = curve('M -34 3 C -20 -24 18 -26 34 0 C 20 24 -18 24 -34 3 Z', 8, 90, 8);
    this.iris = cut(atlas, [disc(16, 9, 0.05, 9)], 44);
    this.pupil = cut(atlas, [disc(8.5, 7, 0.06, 10)], 30);
    this.lid = curve('M -38 2 C -30 -34 30 -36 38 0 C 18 -9 -16 -8 -38 2 Z', 11, 90, 8);
    this.shut = curve('M -38 2 C -30 -34 30 -36 38 0 C 24 26 -20 26 -38 2 Z', 12, 90, 8);
    this.lash = curve('M -37 0 C -20 22 18 22 37 -2 L 38 5 C 22 32 -20 32 -39 7 Z', 13, 80, 8);
    this.bag = curve('M -30 -4 C -14 13 14 13 30 -6 C 26 24 -22 28 -30 -4 Z', 14, 70, 7);
    this.brow = cut(atlas, [[[-26, 5], [-6, -7], [22, -10], [28, -3], [0, 2], [-22, 13]]], 60);
    this.nose = curve('M -9 -46 L 7 -46 C 8 -20 14 2 22 18 C 16 32 -14 32 -20 18 C -14 0 -9 -20 -9 -46 Z', 15, 90, 9);
    this.cheek = cut(atlas, [disc(20, 9, 0.05, 16)], 50);
    this.bloom = cut(atlas, [star(7, 14, 7, 0.05, 17)], 40);
    this.lips = this.tired > 0.66 ? curve('M -33 11 C -20 -5 16 -8 33 5 C 34 9 31 12 28 11 C 14 3 -14 6 -28 17 C -32 17 -35 14 -33 11 Z', 18, 80, 7)
      : this.tired > 0.33 ? curve('M -32 2 C -14 8 8 4 32 -9 C 36 -7 36 -2 33 2 C 12 14 -12 17 -32 12 C -36 9 -36 4 -32 2 Z', 18, 80, 7)
        : curve('M -36 -7 C -20 12 20 12 36 -9 C 40 -7 40 -2 37 2 C 20 27 -20 28 -37 4 C -40 0 -39 -5 -36 -7 Z', 18, 90, 7);
    this.yawn = curve('M -20 0 C -20 -26 18 -28 22 -2 C 24 26 -18 30 -20 0 Z', 19, 60, 8);
  }

  /** The hour under a point, or -1. */
  private hourAt(px: number, py: number): number {
    const dx = (px - this.x) / this.s;
    const dy = (py - this.y) / this.s;
    const far = Math.hypot(dx, dy);
    if (far < RIM - 26) return -1;
    const h = Math.round(((Math.atan2(dx, -dy) + TAU) % TAU) / (TAU / HOURS)) % HOURS;
    // Short rays are easy to miss, so every hour has at least a finger's length.
    return far < RIM + Math.max(this.rays[h]?.length ?? 0, 70) + 46 ? h : -1;
  }

  /** True if the finger landed on the sun. */
  tap(x: number, y: number): boolean {
    if (this.hourAt(x, y) >= 0) return true;
    if (Math.hypot(x - this.x, y - this.y) >= RIM * this.s) return false;
    this.poked = 2;
    this.stage.sound.hit('flutter');
    return true;
  }

  private choose(h: number): void {
    this.chosen = h;
    this.until = this.clock + 3.5;
  }

  /** How big the numbers for every third hour are. */
  private get print(): number {
    const { tall, safe, view } = this.stage;
    // It may rise past the page's buttons, so the 70 pixels they take up count as well.
    return tall ? clamp((safe.h + 70 / view.k) * 0.055, 12.5 / view.k, 27) : 33;
  }

  /** As large as it can be. What sticks out at the top may stand between the name of the chapter and the page's buttons. */
  private place(): void {
    const { stage, stage: { safe }, print, ends } = this;
    const { left, right, top } = gap(stage, this.name);
    /** Where its middle has to be at this size, or nothing if there is no room for it. */
    const at = (s: number): Point | null => {
      let [x0, x1, y0, y1] = [0, 0, 0, 0];
      for (const [x, y, px, py] of ends) {
        [x0, x1] = [Math.min(x0, x * s + px * print), Math.max(x1, x * s + px * print)];
        [y0, y1] = [Math.min(y0, y * s + py * print), Math.max(y1, y * s + py * print)];
      }
      const cx = safe.x + (safe.w - x0 - x1) / 2;
      const cy = Math.min(safe.y + (safe.h - y0 - y1) / 2, safe.y + safe.h - MARGIN - y1);
      const free = ends.every(([x, y, px, py]) => {
        const far = cx + x * s + px * print;
        return cy + y * s + py * print > (far > left && far < right ? top : safe.y + MARGIN);
      });
      return free && x1 - x0 < safe.w - MARGIN * 2 ? [cx, cy] : null;
    };
    this.s = 0;
    for (let step = 0.6; step > 0.004; step /= 2) {
      const found = at(this.s + step);
      if (found) [this.x, this.y, this.s] = [...found, this.s + step];
    }
  }

  /** `sheets` are the three sheets of the page before, if the rays are to be cut from them. `on` runs from there to the sun. */
  draw(f: Frame, on: number, sheets: readonly Rect[], live: boolean): void {
    this.place();
    const { stage, stage: { paper }, rays, print, s } = this;
    this.clock += f.dt;
    this.poked = Math.max(0, this.poked - f.dt);

    let at = -1;
    const { pointer } = f;
    const lifted = this.last && !pointer.here && (this.last.here || this.last.px !== pointer.px || this.last.py !== pointer.py);
    this.last = pointer;
    if (live && on > 0.95) {
      // On a phone the buttons overlap and the goose sits on some of them, so what counts is where the finger was.
      const pointed = this.hourAt(pointer.x, pointer.y);
      if (lifted) this.choose(pointed);
      if (this.pressed && (this.chosen < 0 || this.clock > this.until - 3)) this.choose(this.button);
      this.pressed = false;
      if (pointer.here) at = pointed;
      rays.forEach(({ says, length }, h) => {
        const a = (h / HOURS) * TAU;
        const r = (RIM + Math.min(46, 16 + length / 2)) * s;
        const hot = stage.spot(`hour${h}`, says.replace(/\*/g, ''), this.x + Math.sin(a) * r, this.y - Math.cos(a) * r, 30 * s, 30 * s, () => {
          this.button = h;
          this.pressed = true;
        });
        if (hot && at < 0) at = h === this.button ? this.chosen : h;
      });
      if (at < 0 && this.clock < this.until) at = this.chosen;
    }

    rays.forEach((ray, h) => (ray.n ? this.ray(ray, h, on, sheets[Math.floor(h / 8)], at, f.dt) : this.mark(h, on, at)));
    const up = settle(smooth(on, 0.35, 0.95));
    if (up > 0) {
      this.goose(up);
      paper.push(this.x, this.y, (1 - up) * -0.6, s * up);
      this.features(pointer, f.t, f.dt, at);
      paper.pop();
    }
    const numbers = smooth(on, 0.8, 1);
    if (numbers > 0)
      for (let h = 0; h < HOURS; h += 3) {
        const ray = rays[h];
        const a = (h / HOURS) * TAU;
        const r = (RIM + (ray?.length || EMPTY) + 8 + (ray?.lift ?? 0) * 14) * s + print * AWAY;
        stage.write(this.env.number(h), this.x + Math.sin(a) * r, this.y - Math.cos(a) * r + print * 0.35, print, { c: INK.aubergine, a: numbers, z: 1.5 }, { align: 'middle' });
      }
    if (at >= 0) this.tell(at);
  }

  private tell(h: number): void {
    const { stage, s } = this;
    const { says = '', length = 0 } = this.rays[h] ?? {};
    // A phone has no room beside the sun, so the slip lies on the side that was not touched.
    if (stage.tall) stage.slip(says, this.x, this.y + (h > 7 && h < 17 ? -RIM - 60 : 90) * s, { side: h > 7 && h < 17 ? 'above' : 'below', width: 300 });
    else {
      const a = (h / HOURS) * TAU;
      const r = (RIM + length * 0.75 + 20) * s;
      stage.slip(says, this.x + Math.sin(a) * r, this.y - Math.cos(a) * r, { side: h > 14 ? 'left' : h > 2 && h < 12 ? 'below' : 'above', width: 300 });
    }
  }

  /** Where a ray should be there is a hole, with the dark showing through. */
  private mark(h: number, on: number, at: number): void {
    const a = smooth(on, 0.6, 0.95);
    if (a <= 0) return;
    const turn = (h / HOURS) * TAU;
    const { stage: { paper }, hole, x, y, s } = this;
    paper.put(hole, x, y, { c: mix3(INK.sky, INK.night, 0.62), r: turn, s, a, shade: 0 });
    paper.put(hole, x + 3 * s, y + 5 * s, { c: mix3(INK.sky, INK.cornflower, h === at ? 0.12 : 0.34), r: turn, s: s * 0.985, a, shade: 0 });
  }

  private ray(ray: Ray, h: number, on: number, sheet: Rect | undefined, at: number, dt: number): void {
    const [c, inner, tip] = RAYS[h] ?? ['straw', 'poppy', 'white'];
    const go = clamp((on - (h / HOURS) * 0.42) / 0.58);
    if (go <= 0) return;
    ray.lift = follow(ray.lift, h === at ? 1 : 0, 14, dt);
    const { lift, length } = ray;
    const a = (h / HOURS) * TAU;
    const angle = a > Math.PI ? a - TAU : a;
    const fly = glide(smooth(go, 0.12, 1));
    const turn = angle * fly;
    const far = RIM + length / 2;
    const reach = far + lift * 14;
    const s = this.s * lerp(sheet ? 1.9 : 0.2, 1, fly);
    const mx = lerp(sheet ? sheet.x + ((h % 8) + 0.5) * (sheet.w / 8) : this.x, this.x + Math.sin(angle) * reach * this.s, fly);
    const my = lerp(sheet ? sheet.y + sheet.h * (0.35 + 0.3 * hash(h, 3)) : this.y, this.y - Math.cos(angle) * reach * this.s, fly);
    const px = mx - Math.sin(turn) * far * s;
    const py = my + Math.cos(turn) * far * s;
    const z = 1.5 + (h % 2) * 1.5 + Math.sin(Math.PI * fly) * 90 + lift * 20;
    const ry = (1 - settle(clamp(go * 2.2))) * (TAU / 4);
    const { paper } = this.stage;
    paper.put(ray.outer, px, py, { c: INK[c], z, r: turn, ry, s });
    if (ray.inner) paper.put(ray.inner, px, py, { c: INK[inner], z: z + 1, on: z, r: turn, ry, s });
    if (ray.tip) paper.put(ray.tip, px, py, { c: INK[tip], z: z + 2, on: z + 1, r: turn, ry, s });
  }

  /** She has found the hour at which nobody wants anything. */
  private goose(up: number): void {
    const { stage, stage: { paper }, s } = this;
    const a = (this.quiet / HOURS) * TAU;
    const left = a > Math.PI;
    const [r, aside] = [(RIM - 66) * s * up, left ? -30 * s : 30 * s];
    paper.push(this.x + Math.sin(a) * r + Math.cos(a) * aside, this.y - Math.cos(a) * r + Math.sin(a) * aside, a);
    stage.goose(0, 0, 176 * s, { pose: 'peek', z: 5, flip: left });
    paper.pop();
  }

  private features(p: Pointer, t: number, dt: number, at: number): void {
    const { stage: { paper }, tired, poked } = this;
    const beat = Math.floor(t * 12) / 12;
    const cycle = beat % 13;
    const own = tired > 0.33 && cycle > 8.6 && cycle < 10.6 ? Math.sin(((cycle - 8.6) / 2) * Math.PI) : 0;
    const yawning = tired > 0.33 ? Math.max(own, Math.sin((poked / 2) * Math.PI)) : 0;
    // Rested, it winks instead.
    const wink = tired <= 0.33 && poked > 0.6;
    const blink = beat % 4.7 > 4.55;
    const closed = (at >= 0 && !this.rays[at]?.n) || blink || yawning > 0.45;
    let gx = Math.sin(t * 0.31) * 0.8;
    let gy = Math.sin(t * 0.23 + 1) * 0.5 + 0.2;
    if (p.here) {
      const far = Math.max(Math.hypot(p.x - this.x, p.y - this.y), 1);
      const pull = Math.min(1, far / (90 * this.s));
      gx = ((p.x - this.x) / far) * pull;
      gy = ((p.y - this.y) / far) * pull;
    }
    this.lookX = follow(this.lookX, gx, 9, dt);
    this.lookY = follow(this.lookY, gy, 9, dt);
    const put = (shape: Shape, x: number, y: number, c: RGB, z: number, on: number, r = 0, mirror = false, s = 1): void => paper.put(shape, x, y, { c, z: 5 + z * 0.55, on: 5 + on * 0.55, r, mirror, s });
    put(this.crown, 0, 0, INK.poppy, 12, 4, Math.sin(t * 0.2) * 0.03);
    put(this.plate, 0, 0, INK.marigold, 14, 12);
    put(this.lace, 0, 0, INK.raspberry, 15.5, 14, -Math.sin(t * 0.2) * 0.04);
    put(this.face, 0, 0, INK.straw, 18, 15.5);
    for (const m of [-1, 1]) {
      const left = m < 0;
      put(this.cheek, m * 66, 34, INK.poppy, 19, 18);
      put(this.bloom, m * 66, 34, INK.pink, 20, 19, m * 0.3);
      if (tired > 0.33) {
        put(this.bag, m * 42, 8, INK.lilac, 19.5, 18, m * -0.04, left);
        if (tired > 0.66) put(this.bag, m * 42, 6, mix3(INK.lilac, INK.beetroot, 0.45), 20.5, 19.5, m * -0.04, left, 0.72);
      }
      if (closed || (wink && left)) {
        put(this.shut, m * 42, -16, INK.marigold, 22, 18, 0, left);
        put(this.lash, m * 42, -16, INK.beetroot, 23, 22, 0, left);
      } else {
        put(this.white, m * 42, -16, INK.white, 20.5, 19, 0, left);
        put(this.iris, m * 42 + this.lookX * 11, -11 + this.lookY * 5, INK.cornflower, 21, 20.5);
        put(this.pupil, m * 42 + this.lookX * 13, -11 + this.lookY * 6.5, INK.night, 21.5, 21);
        put(this.lid, m * 42, lerp(-27, -13, tired), INK.marigold, 23.5, 20.5, m * 0.1 * tired, left);
      }
      put(this.brow, m * 43, lerp(-66, -56, tired) - yawning * 8, INK.beetroot, 21, 18, m * lerp(0.2, 0.32, tired), left);
    }
    put(this.nose, 0, 12, INK.poppy, 23, 18);
    if (yawning > 0.2) {
      put(this.yawn, 2, 72, INK.raspberry, 20, 18, 0, false, 0.55 + yawning * 0.55);
      put(this.yawn, 2, 73, INK.aubergine, 20.5, 20, 0, false, 0.32 + yawning * 0.45);
    } else put(this.lips, 0, tired > 0.66 ? 64 : 60, INK.beetroot, 20, 18, tired > 0.66 ? 0.07 : 0);
  }
}
