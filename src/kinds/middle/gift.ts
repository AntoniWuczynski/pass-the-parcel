import { apart } from '../../contrast.js';
import { boundsOf, cut, disc } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { clamp, follow, glide, lerp, wobble } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import { type Thing, Things } from '../../things/things.js';
import type { Frame, Stage } from '../../types.js';
import type { MusicBox, Stand } from './box.js';
import { Card } from './card.js';
import { type Feather, Ink, type Mark, herself } from './feather.js';
import type { Season } from './weather.js';

/** What is in the box. It turns, as things on music boxes do. */
class Figure {
  private readonly pieces: readonly { readonly shape: Shape; readonly area: number; readonly part: ReturnType<typeof Things.drawing>['parts'][number] }[];
  private readonly plate: Shape;
  /** Half as wide as the thing is, and the plate with it. */
  readonly reach: number;
  /** The colours of its larger parts. */
  readonly inks: readonly InkName[];

  constructor(atlas: Atlas, thing: Thing) {
    const { parts } = Things.drawing(thing);
    const outlines = Things.outlines(thing);
    this.reach = clamp(Math.max(...outlines.flat(2).map(([x]) => Math.abs(x))), 54, 100);
    this.pieces = outlines.flatMap((own, i) => {
      const part = parts[i];
      if (!own.length || !part) return [];
      const { w, h } = boundsOf(own);
      return [{ part, area: w * h, shape: cut(atlas, own, Math.max(28, (Math.max(w, h) / 200) * 300)) }];
    });
    const large = Math.max(...this.pieces.map(({ area }) => area)) * 0.2;
    this.inks = this.pieces.filter(({ area }) => area > large).map(({ part }) => part.ink);
    this.plate = cut(atlas, [disc(this.reach, 16, 0.03, 3, 0.14)], 150);
  }

  /** Stands on (x, y), at the top of a rod that goes `rod` units down. `turn` is how far round it has gone. */
  draw(paper: Paper, x: number, y: number, size: number, turn: number, rod: number, z: number): void {
    // It lingers when it can be seen, and hurries when it is edge on.
    const angle = turn - Math.sin(turn * 2) * 0.42;
    const back = Math.cos(angle) < 0;
    const ry = Math.atan(Math.tan(angle));
    paper.rect(x, y + rod / 2, size * 0.026, rod, { c: INK.marigold, z: z - 1.5, on: z - 3, off: 0.4 });
    paper.push(x, y, 0, size / 200);
    paper.put(this.plate, 0, 2, { c: INK.beetroot, z: z - 1, on: z - 3 });
    this.pieces.forEach(({ shape, part }, i) => paper.put(shape, 0, 0, {
      c: INK[part.ink], c2: INK[part.ink2 ?? part.ink], pattern: part.pattern ?? 'plain', repeat: part.repeat ?? 20, ry, mirror: back, z: z + i * 1.1, on: i ? z + (i - 1) * 1.1 : 0, seed: i,
    }));
    paper.pop();
  }
}

/** How far the open lid reaches to the left and the handle to the right, in boxes. */
const [LID, HANDLE] = [1.04, 0.84];

interface Told {
  readonly thing?: Thing | undefined;
  readonly card?: string | undefined;
}

export class Gift {
  private readonly ink = new Ink();
  private readonly figure: Figure | null;
  private readonly card: Card | null;
  /** Sun or moon. Without it a dark thing would not be seen at night, nor a pale one by day. */
  private readonly disc: { readonly shape: Shape; readonly ink: InkName } | null;
  private fitted: ReturnType<Card['fit']> | null = null;
  private beside = false;
  /** Where the box stands on this page. */
  place: Stand = { x: 0, y: 0, size: 0, sunk: 0 };
  /** How far whatever is in there has come out. */
  private risen = 0;
  private turned = 0;
  /** How much of the card has been written, 0 to 1. */
  private written = 0;
  private readonly marks: readonly Mark[];
  private drawn = 0;
  private drawing = false;
  /** Whether a later page is up. */
  private past = false;
  /** Seconds since the feather was all the way out. */
  private free = 0;

  constructor(private readonly stage: Stage, private readonly season: Season, private readonly feather: Feather, private readonly text: Told) {
    this.figure = text.thing ? new Figure(stage.atlas, text.thing) : null;
    this.card = text.card ? new Card(stage, text.card) : null;
    const { inks } = this.figure ?? {};
    const seen = (ink: InkName): number => Math.min(0.2, ...(inks ?? []).map((own) => apart(ink, own)));
    this.disc = inks ? { shape: cut(stage.atlas, [disc(100, 24, 0.02, 4)], 220), ink: season.discs.reduce((a, b) => (seen(b) > seen(a) ? b : a)) } : null;
    this.marks = text.thing || text.card ? [] : herself();
  }

  /** The box makes room for what comes out of it and for the card, which lies in front of it, or beside it if that makes the box much larger. While another page is up, everything stays where it was. */
  arrange(up: boolean, dt: number): void {
    const { stage: { safe, art, view, still }, card, figure, place } = this;
    if (!up && place.size) return;
    const high = figure ? 1.86 : 1.62;
    // The shorter it is, the louder it may be, as long as there is room for the box.
    const least = 15 / view.k;
    const letters = Math.max(Math.min(lerp(58, 34, clamp((this.text.card?.length ?? 0) / 40)), safe.h * 0.11), least);
    this.fitted = card?.fit(Math.min(art.w * 0.8, 460), letters) ?? null;
    this.beside = false;
    const under = this.fitted ? this.fitted.h + 40 : figure ? 30 : 0;
    const usual = Math.min(art.w * 0.42, (safe.h - under) / (high + (card || figure ? 0 : 0.7)), 300);
    let to: Stand = { x: safe.x + safe.w * (safe.w > usual * 2.6 ? 0.415 : 0.4), y: safe.y + (safe.h - high * usual - under) * 0.5 + high * usual, size: usual, sunk: 0 };
    // The feather stands at the far end of the card.
    const reach = LID + HANDLE + (figure ? 0 : 0.12);
    for (let size = Math.min((safe.h - 40) / high, 300); card && !this.beside && size > usual * 1.15; size *= 0.97) {
      const fitted = card.fit(safe.w - size * reach, clamp(size * 0.2, least, letters));
      if (fitted.size < Math.max(least, size * 0.12) || fitted.h > size) continue;
      this.fitted = fitted;
      this.beside = true;
      to = { x: safe.x + (safe.w - size * reach - fitted.w) / 2 + size * LID, y: safe.y + (safe.h + high * size) / 2 - 20, size, sunk: 0 };
    }
    this.place = still || !place.size ? to : { x: follow(place.x, to.x, 8, dt), y: follow(place.y, to.y, 8, dt), size: follow(place.size, to.size, 8, dt), sunk: 0 };
  }

  /** Where the card lies. */
  private get spot(): readonly [number, number] {
    const { stage: { safe }, fitted, beside } = this;
    const { x, y, size } = this.at;
    const { w, h } = fitted ?? { w: 0, h: 0 };
    return beside ? [x + size * HANDLE + w / 2, y + 26 - h / 2] : [Math.max(x - size * 0.22, safe.x + w / 2 + 6), y + h / 2 + 30];
  }

  /** Where the goose stands, and how large she is: beside the box, or behind the card if that is there. */
  get goose(): readonly [x: number, y: number, size: number] {
    const { x, y, size } = this.at;
    if (!this.beside || !this.fitted) return this.stage.tall ? [x + size * 1.23, y + size * 0.1, size * 0.62] : [x + size * 1.18, y + size * 0.1, size * 0.72];
    const [cx, cy] = this.spot;
    return [cx, cy - this.fitted.h / 2 + size * 0.1, size * 0.72];
  }

  private at: Stand = { x: 0, y: 0, size: 1, sunk: 0 };

  /** `up` while this is the page, `gone` runs up once it is over. */
  move(f: Frame, box: MusicBox, up: boolean, gone: number): void {
    const { still, sound } = this.stage;
    this.at = box.place;
    this.past = gone > 0;
    const { x, y, size } = box.place;
    this.risen = still ? Number(up) : follow(this.risen, up && box.lid > 0.9 ? 1 : 0, up ? 2.2 : 9, f.dt);
    if (this.risen < 0.9) this.turned = box.handle;
    // Whoever wants the feather next takes it from where it is. If the reader goes back, so does the feather.
    if (this.figure || (!up && (gone > 0 || this.risen < 0.01))) return;
    const { feather } = this;
    const out = glide((this.risen - 0.1) / 0.9);
    const lid = y - size * 0.53;
    const s = (size / 200) * 1.12;
    if (this.risen < 0.97 && !still) {
      feather.nib = { x: x + 4, y: lerp(lid + size * 1.2, lid - size * 0.12, out), r: lerp(-0.42, -0.2, out) + wobble(f.t) * 0.03, s };
      this.free = 0;
      return;
    }
    if (!up) return;
    this.free += f.dt;
    if (this.drawing && f.pointer.down) {
      feather.hold(f.dt, f.pointer.x, f.pointer.y, clamp(f.pointer.vx * 0.0002, -0.3, 0.3) - 0.1, s, 34);
      this.ink.add(box.place, feather.nib.x, feather.nib.y, false);
      return;
    }
    this.drawing = false;
    const next = this.marks[this.drawn];
    if (next) {
      const [left, base, high] = [x - size * 0.28, y + size * 0.68, size * 0.52];
      const [nx, ny] = [left + next.x * high, base + next.y * high];
      if (!still && next.fresh && Math.hypot(feather.nib.x - nx, feather.nib.y - ny) > 9) {
        feather.hold(f.dt, nx, ny, -0.12, s, this.drawn ? 16 : 7);
        return;
      }
      for (let budget = still ? this.marks.length : Math.max(1, Math.round(f.dt * 190)); budget > 0; budget--, this.drawn++) {
        const m = this.marks[this.drawn];
        if (!m || (m.fresh && m !== next && !still)) break;
        feather.nib = { x: left + m.x * high, y: base + m.y * high, r: -0.12 + m.x * 0.1, s };
        this.ink.add(box.place, feather.nib.x, feather.nib.y, m.fresh);
      }
      if (this.drawn % 40 === 0) sound.hit('tap', 0.08);
      return;
    }
    if (this.card && this.written < 1) {
      const [px, py] = this.pen;
      if (!still && this.written === 0 && Math.hypot(feather.nib.x - px, feather.nib.y - py) > 12) feather.hold(f.dt, px, py, -0.12, s * 0.8, 7);
      else {
        this.written = still ? 1 : Math.min(1, this.written + f.dt / Math.max(0.7, (this.text.card?.length ?? 1) * 0.055));
        feather.nib = { x: px, y: py + Math.sin(f.t * 40) * 3, r: -0.12 + Math.sin(f.t * 23) * 0.03, s: s * 0.8 };
        if (f.t % 0.2 < f.dt) sound.hit('tap', 0.07);
      }
      return;
    }
    // It rests at the edge of the card, as far from the goose as the letters allow.
    const edge = this.spot[0] + (this.fitted?.w ?? 0) / 2;
    const [rx, ry] = this.fitted ? [clamp(x + size * 0.62, edge - this.fitted.size * 0.5, edge + size * 0.09), this.pen[1] - size * 0.06] : [x + size * 0.2, y + size * 0.5];
    feather.hold(f.dt, rx, ry + wobble(f.t) * size * 0.03, (this.beside ? -0.4 : -0.18) + wobble(f.t, 2) * 0.05, s, 2.4);
  }

  private pen: readonly [number, number] = [0, 0];

  /** Comes up from behind the hill, so it has to be drawn before that. */
  behind(): void {
    const { x, y, size } = this.at;
    if (this.disc && this.risen > 0.02) this.stage.paper.put(this.disc.shape, x, lerp(y + size, y - size * 1.12, glide(this.risen)), { c: INK[this.disc.ink], z: 4, on: 1, s: size * 0.0076 });
  }

  /** What is still in the box, or stands on top of it: goes between its back and its front. */
  inside(box: MusicBox): void {
    if (this.risen <= 0.02) return;
    const { paper, hw, hh } = this.stage;
    const { x, y, size } = box.place;
    const rim = y - size * 0.53;
    const leaving = this.risen < 0.97 && !this.stage.still;
    if (!this.figure && (!leaving || this.past)) return;
    paper.clip(-hw * 2, rim - hh * 3, hw * 4, hh * 3);
    if (this.figure) {
      const out = glide(this.risen);
      // A wide one is a little smaller, so that its plate still fits the box.
      const tall = size * lerp(0.42, Math.min(1.14, 105 / this.figure.reach), out);
      const foot = lerp(rim + tall * 1.05, rim - size * 0.13, out);
      this.figure.draw(paper, x, foot, tall, this.stage.still ? 0 : (box.handle - this.turned) * 0.27, rim - foot + size * 0.3, 13);
    } else this.feather.draw(13);
    paper.clip();
  }

  /** What lies in front of the box. `here` runs up as the page arrives, `gone` as it leaves. */
  before(up: boolean, here: number, gone: number): void {
    const { stage: { paper }, season, feather } = this;
    const a = 1 - clamp(gone * 1.6);
    this.ink.draw(paper, this.at, INK[season.pen], a * clamp(here * 2));
    if (this.card && this.fitted) {
      const drop = glide(clamp(here * 1.6 - 0.5));
      const [cx, cy] = this.spot;
      this.pen = this.card.draw(cx, cy - (1 - drop) * 60, this.fitted, { r: -0.03, z: 5 + (1 - drop) * 60 + gone * 40, a: a * drop, paper: season.card, ink: 'beetroot' }, this.figure ? 1 : this.written);
    }
    if (!this.figure && (gone > 0 || (up && (this.risen >= 0.97 || this.stage.still)))) feather.draw(26, a);
  }

  /** The feather can be led about by anybody. */
  grab(box: MusicBox, x: number, y: number): boolean {
    const { art } = this.stage;
    if (this.figure || this.free < 0.3 || x < art.x || x > art.x + art.w || y < art.y || y > art.y + art.h) return false;
    this.drawing = true;
    this.drawn = this.marks.length;
    this.written = 1;
    this.ink.add(box.place, x, y, true);
    return true;
  }
}
