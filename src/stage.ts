import type { Sound } from './audio.js';
import { type GL, textureFrom } from './gl.js';
import { Goose, type GooseHow } from './goose.js';
import { clamp, follow, upright } from './math.js';
import type { Look, Paper, View } from './paper.js';
import type { Props } from './props.js';
import type { Atlas, Shape } from './sdf.js';
import type { Say } from './say.js';
import { Glyphs } from './text.js';
import { type Thing, type ThingHow, Things } from './things/things.js';
import type { Beat, Lettering, Rect, Slip, Stage } from './types.js';
import { CORNER } from './ui.js';

const WIDE_UNITS = 1000;
const TALL_UNITS = 640;
const EDGE = 26;

/** The window as a scene sees it: units instead of pixels, and the space the words have left free. */
export class StageView implements Stage {
  width = 1;
  height = 1;
  dpr = 1;
  view: View = { x: 0, y: 0, k: 1, turn: 0 };
  art: Rect = { x: 0, y: 0, w: 1, h: 1 };
  safe: Rect = { x: 0, y: 0, w: 1, h: 1 };
  words: Rect = { x: 0, y: 0, w: 0, h: 0 };
  /** Where they are moving to. */
  private goal = { art: this.art, words: this.words };
  geese = 0;
  private glyphs: Glyphs | null = null;
  private bird: Goose | null = null;
  private things: Things;
  private honk = 0;
  private t = 0;
  private readonly pictures: WebGLTexture[] = [];

  constructor(readonly gl: GL, readonly paper: Paper, public atlas: Atlas, readonly sound: Sound, private readonly over: Props, private readonly say: Say, readonly still: boolean, readonly next: () => void, private readonly honked: () => void, readonly boogie: () => void) {
    this.things = new Things(atlas);
  }

  get props(): HTMLElement {
    return this.over.node;
  }

  // As in the style sheet.
  get edge(): number {
    return clamp(Math.min(this.width, this.height) * 0.036, 18, 56);
  }

  get bit(): number {
    return clamp(Math.min(this.width, this.height) * 0.044, 46, 62);
  }

  get corner(): number {
    return Math.max(this.edge, CORNER);
  }

  get tall(): boolean {
    return upright(this.width, this.height);
  }

  get hw(): number {
    return this.width / this.view.k / 2;
  }

  get hh(): number {
    return this.height / this.view.k / 2;
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.view = { x: width / 2, y: height / 2, k: Math.min(width / TALL_UNITS, height / WIDE_UNITS), turn: 0 };
  }

  /** Every layer cuts its own letters, and they go when the layer goes. */
  use(atlas: Atlas): void {
    this.atlas = atlas;
    this.glyphs = new Glyphs(atlas);
    this.things = new Things(atlas, 260);
    this.bird = null;
    this.honk = 0;
    this.t = 0;
  }

  close(): void {
    this.over.clear();
    for (const p of this.pictures.splice(0)) this.gl.deleteTexture(p);
  }

  spot(id: string, label: string, x: number, y: number, w: number, h: number, act: () => void): boolean {
    const { view: v } = this;
    return this.over.spot(id, label, x * v.k + v.x, y * v.k + v.y, w * v.k, h * v.k, act);
  }

  slip(text: string, x: number, y: number, how: Slip = {}): void {
    const { view: v, safe: s } = this;
    this.over.slip(text, x * v.k + v.x, y * v.k + v.y, { x: s.x * v.k + v.x, y: s.y * v.k + v.y, w: s.w * v.k, h: s.h * v.k }, { x: 0, y: 0, w: this.width, h: this.height }, how);
  }

  picture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): WebGLTexture {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    if (!c) throw new Error('No 2D canvas');
    paint(c);
    const texture = textureFrom(this.gl, canvas, { mipmap: true });
    this.pictures.push(texture);
    return texture;
  }

  thing(thing: Thing, x: number, y: number, size: number, how?: ThingHow): void {
    this.things.draw(this.paper, thing, x, y, size, how);
  }

  silhouette(thing: Thing): Shape {
    return this.things.silhouette(thing);
  }

  goose(x: number, y: number, size: number, how: GooseHow = {}): void {
    this.bird ??= new Goose(this.atlas);
    this.bird.draw(this.paper, x, y, size, this.still ? 0 : this.t, this.honk, how);
    const low = how.pose === 'sleep' || how.pose === 'fly';
    const middle = how.pose === 'fly' ? y : y - size * (low ? 0.26 : how.pose === 'peek' ? 0.62 : 0.5);
    const [gx, gy, k] = this.paper.where(x, middle);
    this.spot('goose', this.say.goose, gx, gy, k * size * (low ? 1.1 : 0.7), k * size * (low ? 0.6 : how.pose === 'peek' ? 0.8 : 1), () => {
      this.honk = 1;
      this.sound.hit('honk');
      this.honked();
    });
    if (this.honk > 0) {
      const [sx, sy] = this.paper.where(x, y - size);
      // Close to the top of the window it goes beside her, or she would be behind her own word.
      const side = (sy + this.hh) * this.view.k > 100 ? 'above' : gx < 0 ? 'right' : 'left';
      if (side === 'above') this.slip(this.say.honk, sx, sy, { width: 120 });
      else this.slip(this.say.honk, sx + k * size * (side === 'left' ? -0.3 : 0.3), gy, { width: 120, side });
    }
  }

  write(text: string, x: number, y: number, size: number, look?: Look, how?: Lettering): number {
    return this.glyphs?.write(this.paper, text, x, y, size, look, how) ?? 0;
  }

  begin(): void {
    this.paper.begin(this.atlas, this.view, this.width, this.height, this.dpr);
  }

  /** Finds the largest roomy rectangle beside, above or below the words. There is none beside them in a tall window, or if they run across the top. */
  aim(words: Rect, beat: Beat, now = false): void {
    const { width: w, height: h } = this;
    const whole: Rect = { x: EDGE, y: EDGE, w: w - EDGE * 2, h: h - EDGE * 2 };
    const gap = Math.min(w, h) * 0.035;
    const options: readonly Rect[] = beat.at === 'centre' || words.w === 0 ? [whole] : [
      ...(this.tall || beat.at === 'top' ? [] : [{ ...whole, x: words.x + words.w + gap, w: w - EDGE - (words.x + words.w + gap) }, { ...whole, w: words.x - gap - EDGE }]),
      { ...whole, h: words.y - gap - EDGE },
      { ...whole, y: words.y + words.h + gap, h: h - EDGE - (words.y + words.h + gap) },
    ];
    const worth = (r: Rect): number => (r.w <= 0 || r.h <= 0 ? 0 : r.w * r.h * Math.min(r.w / r.h, r.h / r.w) ** 0.45);
    const best = options.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    this.goal = { art: this.units(best), words: this.units(words) };
    if (now || this.art.w === 1 || this.still) ({ art: this.art, words: this.words } = this.goal);
    this.safe = this.clear();
  }

  private units({ x, y, w, h }: Rect): Rect {
    const { view: v } = this;
    return { x: (x - v.x) / v.k, y: (y - v.y) / v.k, w: w / v.k, h: h / v.k };
  }

  /** The same rectangle with the page's own buttons kept off it. */
  private clear(): Rect {
    const { view, width: w, height: h, art, edge, bit, corner } = this;
    let x0 = art.x * view.k + view.x;
    let y0 = art.y * view.k + view.y;
    let x1 = x0 + art.w * view.k;
    let y1 = y0 + art.h * view.k;
    const tools = { x: w - edge - bit * 3 - 24, y: edge + bit + 12 };
    const turn = { x: w - corner - bit * 2.6 - 130, y: h - edge - bit * 1.22 - 12 };
    if (x1 > tools.x && y0 < tools.y) {
      if ((x1 - tools.x) * (y1 - y0) < (tools.y - y0) * (x1 - x0)) x1 = tools.x;
      else y0 = tools.y;
    }
    if (x1 > turn.x && y1 > turn.y) {
      if ((x1 - turn.x) * (y1 - y0) < (y1 - turn.y) * (x1 - x0)) x1 = turn.x;
      else y1 = turn.y;
    }
    if (x0 < edge + 150) y0 = Math.max(y0, edge + 50);
    x0 = Math.max(x0, 0);
    return this.units({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }

  move(dt: number): void {
    this.t += dt;
    this.honk = Math.max(0, this.honk - dt / 0.9);
    const near = (a: Rect, b: Rect): Rect => ({ x: follow(a.x, b.x, 4.5, dt), y: follow(a.y, b.y, 4.5, dt), w: follow(a.w, b.w, 4.5, dt), h: follow(a.h, b.h, 4.5, dt) });
    this.art = near(this.art, this.goal.art);
    this.words = near(this.words, this.goal.words);
    this.safe = this.clear();
  }
}
