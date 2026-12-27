import type { Sound } from './audio.js';
import { type Outline, along, box, cut, pts } from './cut.js';
import type { Env } from './env.js';
import { type GL, textureFrom } from './gl.js';
import { feather } from './goose.js';
import { HEX, INK } from './ink.js';
import { DROP, EM, headline, laid, metrics } from './lettering.js';
import { type Point, type RGB, clamp, follow, glide, hash, leave, lerp, mix3, settle, smooth, upright } from './math.js';
import type { Look, Paper, View } from './paper.js';
import type { Props } from './props.js';
import { type BoxLook, type Camera, type Parcel, topScale, zoomFor } from './room.js';
import { SKIN_RGB } from './looks.js';
import { Atlas, type Shape } from './sdf.js';
import { Glyphs, el } from './text.js';
import type { Pointer } from './types.js';
import type { Wraps } from './wraps.js';

const GOLD = INK.marigold;
const SHADED: RGB = mix3(INK.marigold, INK.poppy, 0.45);

/** An arm from above, reaching up the page. The wrist is at (0, 0). */
const HAND = pts('-37,14 -50,-62 -66,-112 -55,-119 -37,-82 -42,-150 -27,-155 -14,-92 -10,-170 7,-171 14,-93 24,-157 39,-153 37,-84 46,-62 80,-104 93,-94 66,-32 41,12');
const SLEEVE = pts('-62,18 58,14 104,930 -128,930');
const CUFF = pts('-66,-4 62,-9 64,34 -69,40');
const LOOP = along('M 0 0 C 18 -58 86 -98 126 -70 C 160 -42 122 22 62 27 C 36 28 14 14 0 0 Z M 32 -10 C 46 -44 84 -66 105 -52 C 122 -36 98 2 62 9 C 48 11 38 4 32 -10 Z', 13, 0.8, 2);
const TAIL = pts('-13,-4 13,-4 34,112 13,97 -9,121');
const TWIG = 15;

interface Film {
  readonly x: number;
  readonly spin: number;
}

interface Figure {
  readonly char: string;
  readonly rim: Shape;
  readonly face: Shape;
  readonly middle: number;
}

/** The first thing anybody sees: a parcel with a name on it. */
export class Cover {
  private readonly node = el('div', 'cover');
  private readonly atlas: Atlas;
  private readonly glyphs: Glyphs;
  private readonly bits: Readonly<Record<'hand' | 'sleeve' | 'cuff' | 'loop' | 'tail' | 'knot' | 'twig' | 'vane' | 'quill' | 'label', Shape>>;
  private readonly figures = new Map<boolean, readonly Figure[]>();
  private readonly address: WebGLTexture;
  private width = 1;
  private height = 1;
  /** Where the rules begin. */
  private floor = 1;
  private gone = false;
  private over = false;
  /** 0 while it lies there tied up, 1 when everything on it has blown away. */
  private away = 0;
  private clock = 0;
  private held: readonly [number, number] | null = null;
  private lift = 0;
  private rattles = 0;
  private heading = 0;
  private honk = 0;
  private hands = { left: 0, right: 0, up: 0 };
  private at = { x: 0, y: 0, spin: 0 };

  constructor(private readonly gl: GL, private readonly env: Env, private readonly root: HTMLElement, private readonly wraps: Wraps, private readonly props: Props, private readonly sound: Sound, private readonly still: boolean, seen: number, start: (loud: boolean) => void, resume: () => void) {
    this.atlas = new Atlas(gl, 1);
    this.glyphs = new Glyphs(this.atlas);
    const { atlas } = this;
    const { vane, quill } = feather(atlas);
    const needles: [number, number][] = [];
    for (let i = 0; i <= TWIG; i++) needles.push([4 + i * 13, -3], [15 + i * 13, -(34 - Math.abs(i - 4) * 2.1)]);
    needles.push([214, 0]);
    for (let i = TWIG; i >= 0; i--) needles.push([17 + i * 13, 33 - Math.abs(i - 5) * 2], [4 + i * 13, 3]);
    this.bits = {
      hand: cut(atlas, [HAND], 230), sleeve: cut(atlas, [SLEEVE], 240), cuff: cut(atlas, [CUFF], 90), loop: cut(atlas, LOOP, 190), tail: cut(atlas, [TAIL], 130),
      knot: cut(atlas, [box(44, 38, 4, 4)], 60), twig: cut(atlas, [needles], 230), vane, quill, label: cut(atlas, [TAG, HOLE], 350),
    };

    this.address = this.write();

    const { say, cover } = env;
    this.node.append(el('h1', 'unseen', env.title), el('p', 'unseen', this.label.map((row) => row.join(': ')).join('. ')), el('p', 'rules', cover.rules ?? say.rules));
    const buttons = el('div', 'starts');
    const add = (text: string, className: string, act: () => void): void => {
      const b = el('button', className, text);
      b.type = 'button';
      b.addEventListener('click', act);
      buttons.append(b);
    };
    add(say.start, 'start', () => start(true));
    add(say.silence, 'start quiet', () => start(false));
    if (seen > 1) {
      add(say.pile, 'start quiet', resume);
      this.node.classList.add('again');
    }
    this.node.append(buttons);
    root.append(this.node);
    root.classList.add('covered');
  }

  /** What the gift tag says, line by line. */
  private get label(): readonly (readonly [string, string])[] {
    const { say, cover } = this.env;
    return [[say.to, cover.to], [say.from, cover.from ?? 'Claude'], [say.contents, cover.contents], [say.weight, cover.weight]];
  }

  leave(now = false): void {
    this.gone = true;
    this.held = null;
    if (now) this.close();
    this.node.classList.add('gone');
    this.root.classList.remove('covered');
    this.node.inert = true;
  }

  private close(): void {
    if (this.over) return;
    this.over = true;
    this.away = 1;
    this.atlas.dispose();
    this.gl.deleteTexture(this.address);
    this.at = { x: 0, y: 0, spin: 0 };
    this.lift = 0;
    document.body.style.cursor = '';
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.floor = this.node.getBoundingClientRect().top;
  }

  private get tall(): boolean {
    return upright(this.width, this.height);
  }

  /** How the year hangs at the top, in pixels. */
  private get sign(): { readonly top: number; readonly em: number; readonly wide: number } {
    const { tall, width: w, height: h } = this;
    const { wide } = laid(String(this.env.year), tall);
    return { wide, top: tall ? Math.min(66, h * 0.078) : h * 0.045, em: Math.min((w * (tall ? 0.94 : 0.965)) / wide, (h * (tall ? 0.25 : 0.46)) / 700) };
  }

  private get tagSize(): number {
    return Math.min(0.8, this.width / 492);
  }

  /** Where the camera stands before the game begins, so that the parcel leaves room for the figures and the buttons. */
  view(pointer: Pointer, size: Parcel): Camera {
    const { tall, width: w, height: h } = this;
    const sway = pointer.here && !this.still ? 1 : 0;
    const dx = sway * (pointer.px / w - 0.5) * 16;
    const dy = sway * (pointer.py / h - 0.5) * 12;
    if (!tall) return { x: -w * 0.105 + dx, y: -h * (this.short ? 0.105 : 0.125) + dy, zoom: 1 };
    // The year and the rules stay where they are. The parcel between them steps back until it fits, tag and all.
    const { top, em } = this.sign;
    const [from, to] = [top + em * 460 - h / 2, this.floor - 14 - h / 2];
    const [high, low] = [size.h * -0.5, size.h * TAG_Y + 112 * this.tagSize];
    const zoom = Math.min(0.92, zoomFor(size, low - high, to - from));
    const k = zoom * topScale(size, zoom);
    return { x: dx, y: clamp(h * 0.036, low - to / k, high - from / k) + dy, zoom };
  }

  // ---------------------------------------------------------------- shaking the present

  private on(p: Pointer, cam: Camera, size: Parcel): readonly [number, number] | null {
    const x = (p.px - this.width / 2) / cam.zoom + cam.x - this.at.x;
    const y = (p.py - this.height / 2) / cam.zoom + cam.y - this.at.y;
    return Math.abs(x) < size.w * 0.54 && Math.abs(y) < size.h * 0.54 ? [x, y] : null;
  }

  grab(p: Pointer, cam: Camera, size: Parcel): boolean {
    if (this.gone) return false;
    this.held = this.on(p, cam, size);
    return this.held !== null;
  }

  release(): void {
    this.held = null;
  }

  tap(p: Pointer, cam: Camera, size: Parcel): void {
    if (!this.gone && this.on(p, cam, size)) this.rattle();
  }

  /** People do this to presents. Something in there objects. */
  private rattle(): void {
    this.rattles++;
    this.sound.hit('drop', 0.5);
    this.lift = 26;
    if (this.rattles % 4 === 0) {
      this.honk = 1.4;
      this.sound.hit('honk', 0.5);
    }
  }

  private shake(dt: number, p: Pointer, cam: Camera, size: Parcel): void {
    const over = p.here && !this.gone ? this.on(p, cam, size) : null;
    document.body.style.cursor = this.held ? 'grabbing' : over ? 'grab' : '';
    let [tx, ty] = [0, 0];
    if (this.held) {
      const reach = Math.min(this.width, this.height) * 0.2;
      const soft = (v: number): number => (v / (1 + Math.abs(v) / reach)) * 1.3;
      tx = soft((p.px - this.width / 2) / cam.zoom + cam.x - this.held[0]);
      ty = soft((p.py - this.height / 2) / cam.zoom + cam.y - this.held[1]);
      const way = Math.sign(p.vx);
      if (Math.abs(p.vx) > 420 && way !== this.heading) {
        if (this.heading) this.rattle();
        this.heading = way;
      }
    }
    const rate = this.held ? 16 : 7;
    this.at = {
      x: follow(this.at.x, tx, rate, dt),
      y: follow(this.at.y, ty, rate, dt),
      spin: follow(this.at.spin, this.held ? clamp(p.vx * 0.00016, -0.2, 0.2) : 0, 9, dt),
    };
    this.lift = follow(this.lift, this.held ? 22 : over ? 9 : 0, 11, dt);
    this.honk = Math.max(0, this.honk - dt);
    if (this.honk > 0) {
      const [x, y] = [this.width / 2 + (this.at.x - cam.x) * cam.zoom, this.height / 2 + (this.at.y - cam.y - size.h * 0.34) * cam.zoom];
      const all = { x: 0, y: 0, w: this.width, h: this.height };
      this.props.slip(this.env.say.honk, x, y, all, all, { width: 120 });
    }
  }

  /** Where the parcel has been pushed or lifted to. */
  get pose(): { readonly x: number; readonly y: number; readonly spin: number; readonly lift: number } {
    return { ...this.at, lift: this.lift };
  }

  // ---------------------------------------------------------------- the game

  /** One round of pass the parcel with one player: the left hand gives it to the right. `t` runs 0 to 1. */
  film(t: number, size: Parcel): Film {
    this.away = Math.max(this.away, smooth(t, 0, 0.3));
    const reach = Math.max(34, Math.min(size.w * 0.4, this.width / 2 - size.w * 0.42));
    const goes = [[0.17, 0, -1], [0.36, -1, 1], [0.56, 1, -1], [0.77, -1, 0]] as const;
    let [x, spin] = [0, 0];
    goes.forEach(([from, a, b], i) => {
      if (t < from) return;
      const p = settle((t - from) / 0.2);
      x = lerp(a, b, p) * reach;
      const lean = (n: number): number => (n === 0 ? 0 : (hash(n, 3) - 0.5) * 0.36);
      spin = lerp(lean(i), lean(i + 1 === goes.length ? 0 : i + 1), p);
    });
    const up = settle(t / 0.17) * (1 - glide((t - 0.9) / 0.1));
    const near = (side: number): number => smooth(side * x, -reach * 0.1, reach * 0.75);
    this.hands = { left: Math.max(near(-1), t < 0.2 || t > 0.93 ? 0.5 : 0), right: Math.max(near(1), t < 0.2 || t > 0.93 ? 0.5 : 0), up };
    return { x, spin };
  }

  private get ends(): number {
    return this.still ? 0 : this.away;
  }

  // ---------------------------------------------------------------- drawing

  /** The ribbon goes round the box, so the box draws it. */
  ribbon(size: Parcel): BoxLook['ribbon'] {
    return this.over ? null : { c: GOLD, x: RIBBON * size.w, cut: BOW * size.h, gap: glide(this.away * 2.2) * size.h };
  }

  /** What lies on the floor, under the parcel and its shadow. */
  under(paper: Paper, dt: number, pointer: Pointer, cam: Camera, size: Parcel, view: View, dpr: number): void {
    if (this.over) return;
    this.clock += dt;
    this.shake(dt, pointer, cam, size);
    if (this.gone && this.still) this.away = 1;
    paper.flush();
    paper.begin(this.atlas, view, this.width, this.height, dpr);
    this.year(paper, size);
    if (this.short) {
      paper.flush();
      return;
    }
    const { vane, quill } = this.bits;
    const out = this.ends;
    const s = size.h / 900;
    const [fx, fy, turn] = this.tall ? [size.w * 0.42, size.h * 0.05, 0.05] : [-size.w * 0.42, Math.min(size.h * 0.3, this.floor - 12 - this.height / 2 + this.view(CENTRE, size).y), -1.75];
    const z = 2 + leave(out) * 400;
    const look: Look = { r: turn - out * 2, s: s * 2.3, z, a: 1 - smooth(out, 0.6, 1) };
    paper.put(vane, fx - out * 300, fy - out * 200, { ...look, c: INK.white });
    paper.put(quill, fx - out * 300, fy - out * 200, { ...look, c: INK.cornflower, z: z + 1.5, on: z });
    paper.flush();
  }

  private year(paper: Paper, size: Parcel): void {
    const { tall, width: w, height: h, sign } = this;
    const cam = this.view(CENTRE, size);
    const figures = this.cutYear(tall);
    const { pieces } = laid(String(this.env.year), tall);
    const papers = this.wraps.four;
    const em = sign.em / cam.zoom;
    const left = cam.x - (sign.wide * em) / 2;
    const top = cam.y + (sign.top - h / 2) / cam.zoom;
    const tile = Math.min(w, h) * (tall ? 0.5 : 0.36);
    figures.forEach((f, i) => {
      const e = leave(clamp(this.ends * 1.5 - i * 0.11));
      const h1 = hash(i, 5) - 0.5;
      const x = left + ((pieces[i]?.pen ?? 0) + f.middle) * em + e * h1 * 700;
      const y = top + 352 * em + (hash(i, 6) - 0.5) * h * 0.022 - e * (300 + h1 * 300);
      const look: Look = { s: em, r: h1 * 0.07 + e * h1 * 3, rx: e * 0.9, z: 3 + e * 900, seed: i };
      if (e >= 1) return;
      paper.put(f.rim, x, y, { ...look, c: INK.white });
      paper.put(f.face, x, y, { ...look, z: 4 + e * 900, on: 3 + e * 900, print: this.wraps.scrap(papers[i] ?? 0), repeat: tile / em, c2: INK.white });
    });
  }

  private cutYear(narrow: boolean): readonly Figure[] {
    const known = this.figures.get(narrow);
    if (known) return known;
    const line = DROP * EM;
    const made = [...String(this.env.year)].map((char): Figure => {
      const m = metrics(char, headline(narrow));
      const middle = m.width / 2;
      const rim = 21;
      const paint = (stroke: number) => (c: CanvasRenderingContext2D): void => {
        c.font = headline(narrow);
        c.lineJoin = 'bevel';
        c.lineWidth = stroke * 2;
        c.strokeText(char, -middle, line);
        c.fillText(char, -middle, line);
      };
      const around = (by: number) => ({
        x: -m.actualBoundingBoxLeft - middle - by, y: line - m.actualBoundingBoxAscent - by,
        w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight + by * 2, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + by * 2,
      });
      return { char, middle, rim: this.atlas.draw(paint(rim), around(rim), 300), face: this.atlas.draw(paint(0.5), around(1), 300) };
    });
    this.figures.set(narrow, made);
    return made;
  }

  /** What lies on the parcel, and the hands that pass it. */
  onTop(paper: Paper, size: Parcel, parcel: { readonly x: number; readonly y: number; readonly spin: number; readonly lift: number }, view: View, dpr: number): void {
    if (this.over) return;
    if (this.gone && this.away >= 1 && this.hands.up <= 0) {
      this.close();
      return;
    }
    paper.begin(this.atlas, view, this.width, this.height, dpr);
    const top = size.d + parcel.lift;
    paper.push(parcel.x, parcel.y, parcel.spin);
    this.bow(paper, size, top);
    this.band(paper, size, top);
    this.tag(paper, size, top);
    paper.pop();
    this.arms(paper, size, parcel, top);
    paper.flush();
  }

  /** A phone on its side. */
  private get short(): boolean {
    return !this.tall && this.height < 480;
  }

  private bow(paper: Paper, size: Parcel, top: number): void {
    const { loop, tail, knot, twig } = this.bits;
    const e = leave(clamp(this.ends * 1.7));
    const k = (size.h / 430) * (this.tall ? 0.72 : 1);
    const x = RIBBON * size.w;
    const y = BOW * size.h;
    const z = top + 8 + e * 700;
    const a = 1 - smooth(e, 0.7, 1);
    const breathe = this.still ? 0 : Math.sin(this.clock * 1.3) * 0.025;
    const put = (shape: Shape, look: Look): void => paper.put(shape, x - e * 260, y - e * 340, { on: top, a, ...look, s: (look.s ?? 1) * k });
    for (const [turn, c, s] of [[-2.5, INK.bottle, 0.92], [0.5, INK.bottle, 0.8], [2.75, INK.leaf, 0.8]] as const) put(twig, { c, r: turn - e, s, z: z - 5 });
    put(tail, { c: SHADED, r: 0.5 + breathe * 2 + e * 2, z: z - 2 });
    put(tail, { c: GOLD, r: -0.42 - breathe * 2 - e, z: z - 1 });
    put(loop, { c: GOLD, r: 0.16 + breathe + e, z, seed: 2 });
    put(loop, { c: SHADED, r: 0.22 - breathe - e, mirror: true, z, seed: 3 });
    put(knot, { c: GOLD, r: 0.1, z: z + 4, on: z });
  }

  private band(paper: Paper, size: Parcel, top: number): void {
    const e = leave(clamp(this.ends * 1.6 - 0.18));
    if (e >= 1) return;
    const { tall } = this;
    const h = size.h * (tall ? 0.2 : 0.31);
    const { pieces, wide } = laid(this.env.name, tall);
    const k = Math.min((size.w * 0.93) / wide, (h * 0.72) / 700);
    const z = top + 3 + e * 620;
    paper.push(e * size.w * 0.9, size.h * (this.short ? -0.21 : 0.045) - e * 120, e * 0.5);
    paper.rect(0, 0, size.w * 1.004, h, { c: INK.white, off: 1.5, z, on: top, seed: 3 });
    pieces.forEach(({ text, pen }, i) => {
      const g = this.glyphs.get(text, i, tall);
      if (g) paper.put(g.shape, (-wide / 2 + pen + g.middle) * k, h * 0.02 - 20 * k, { c: INK.aubergine, s: k, z: z + 2, on: z, seed: i, r: (hash(i, 8) - 0.5) * 0.045 });
    });
    paper.pop();
  }

  private tag(paper: Paper, size: Parcel, top: number): void {
    const e = leave(clamp(this.ends * 1.8 - 0.05));
    if (e >= 1) return;
    const { tall } = this;
    const s = tall ? this.tagSize : clamp(size.h / 480, 0.74, 1.12);
    const [x, y] = tall ? [size.w * 0.13, size.h * TAG_Y] : [size.w * 0.35, size.h * (this.short ? 0.34 : 0.375)];
    const sway = this.still ? 0 : Math.sin(this.clock * 0.9) * 0.008;
    const z = top + 9 + e * 800;
    const turn = (tall ? 0.045 : -0.055) + sway + e * 0.8;
    // Tied to the ribbon with one string: over the label, through the hole, and back underneath.
    const [hx, hy] = [EYE[0] * s, EYE[1] * s];
    const from = [x + e * 420 + hx * Math.cos(turn) - hy * Math.sin(turn), y + e * 60 + hx * Math.sin(turn) + hy * Math.cos(turn)] as const;
    const to = [RIBBON * size.w, size.h * (tall ? 0.2 : 0.265)] as const;
    const cord: Look = { c: INK.straw, a: 1 - smooth(e, 0, 0.12) };
    this.string(paper, from, [to[0], to[1] + 15 * s], { ...cord, z: z - 4, on: top });
    paper.push(x + e * 420, y + e * 60, turn, s);
    paper.put(this.bits.label, 0, 0, { print: this.address, repeat: TAG_SIDE, c2: INK.snow, z, on: top });
    paper.pop();
    this.string(paper, from, to, { ...cord, z: z + 1, on: top });
  }

  private string(paper: Paper, a: Point, b: Point, look: Look): void {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    paper.rect((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(dx, dy), 3, { ...look, r: Math.atan2(dy, dx), off: 0.4 });
  }

  private write(): WebGLTexture {
    const canvas = document.createElement('canvas');
    const side = 1024;
    canvas.width = canvas.height = side;
    const c = canvas.getContext('2d');
    if (!c) throw new Error('No 2D canvas');
    c.fillStyle = HEX.white;
    c.fillRect(0, 0, side, side);
    c.scale(side / TAG_SIDE, side / TAG_SIDE);
    c.translate(TAG_SIDE / 2, TAG_SIDE / 2);
    const rows = this.label;
    const names = 'italic 19px Poltawski, Georgia, serif';
    c.font = names;
    const column = Math.max(-72, -146 + Math.max(...rows.map(([name]) => c.measureText(name).width)));
    rows.forEach(([name, value], i) => {
      const y = -72 + i * 27;
      c.fillStyle = HEX.raspberry;
      c.font = names;
      c.fillText(name, -158, y);
      c.fillStyle = HEX.aubergine;
      c.font = `${i < 1 ? 700 : 500} 20px Poltawski, Georgia, serif`;
      c.fillText(value, column, y, 152 - column);
    });
    this.bars(c);
    c.font = '500 18px Poltawski, Georgia, serif';
    c.letterSpacing = '2.6px';
    c.fillText(this.tracking, -158, 86, 318);
    return textureFrom(this.gl, canvas, { repeat: true, mipmap: true });
  }

  /** The barcode has one bar for each week, as thick as the week was busy. Without counts it only looks like one. */
  private bars(c: CanvasRenderingContext2D): void {
    const { counts, name } = this.env;
    const made = Array.from({ length: 280 }, (_, i) => hash(i, name.length) ** 3);
    const days = counts && counts.days.length > 140 ? counts.days : made;
    const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, w) => days.slice(w * 7, w * 7 + 7).reduce((a, b) => a + b, 0));
    const gap = 2.35;
    const thin = 0.7;
    const spare = 318 - weeks.length * (gap + thin);
    const all = weeks.reduce((a, b) => a + b, 0) || 1;
    let x = -158;
    for (const n of weeks) {
      const thick = thin + (n / all) * spare;
      c.fillRect(x, 27, thick, 37);
      x += thick + gap;
    }
  }

  /** A secret word in numbers, A is 01. Nobody is told. Or else just the date. */
  private get tracking(): string {
    const { secret, date } = this.env;
    if (!secret) return date.replaceAll('-', ' ');
    return [...secret.word.toLowerCase()].map((l) => String(l.charCodeAt(0) - 96).padStart(2, '0')).join(' ');
  }

  private arms(paper: Paper, size: Parcel, parcel: { readonly x: number; readonly y: number }, top: number): void {
    const { up, left, right } = this.hands;
    if (up <= 0) return;
    const k = clamp(size.h / 480, 0.62, 1.1);
    for (const [side, near] of [[-1, left], [1, right]] as const) {
      const home = side * (this.width / 2 - 60 * k);
      const at = parcel.x + side * (size.w / 2 + 16 * k);
      const x = lerp(home, at, near);
      const y = lerp(size.h * 0.55, size.h * 0.22, near) + (1 - up) * this.height;
      const z = top * lerp(0.7, 1, near) + 10;
      const r = -side * lerp(0.1, 0.24, near);
      const look: Look = { s: k, r, z, mirror: side > 0 };
      paper.put(this.bits.sleeve, x, y, { ...look, c: INK.raspberry, c2: INK.straw, pattern: 'dots', repeat: 38 });
      paper.put(this.bits.hand, x, y, { ...look, c: SKIN_RGB[this.env.person?.skin ?? 'paper'], z: z + 1 });
      paper.put(this.bits.cuff, x, y, { ...look, c: INK.straw, z: z + 4, on: z });
    }
  }
}

/** Where the ribbon and its bow lie, as shares of the parcel's width and height. */
const RIBBON = -0.3;
const BOW = -0.32;
const TAG_Y = 0.43;
const TAG_SIDE = 372;
const TAG: Outline = pts('-208,-44 -170,-104 178,-100 175,104 -168,107 -206,48');
const HOLE: Outline = pts('-194,-6 -186,-10 -178,-5 -178,5 -186,10 -194,6');
const EYE: Point = [-186, 0];
const CENTRE: Pointer = { x: 0, y: 0, px: 0, py: 0, down: false, here: false, vx: 0, vy: 0 };
