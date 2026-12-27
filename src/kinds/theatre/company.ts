import { Donkey, Person } from '../../cast.js';
import { cut, disc, move, pts } from '../../cut.js';
import type { Outline } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { type Setting, fitted, set } from '../../lettering.js';
import { TAU, clamp, follow, leave, lerp, settle, smooth, wobble } from '../../math.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Frame, Stage } from '../../types.js';
import { SILL } from './building.js';
import type { Machine, View } from './machine.js';
import type { Papers } from './papers.js';
import { STAGE } from './parts.js';

/** Everybody in the show, and what they have with them. */

const { road } = STAGE;
/** What the stage shows. The front hides the corners. */
export const CLIP = { x: -240, y: -502, w: 480, h: 400 } as const;
const CART = -104;
const DONKEY = 98;
/** The gait with one hoof in the air. */
const CAUGHT = 0.25;
/** Seconds a call hangs in the air. */
const CALL = 1.7;

const props = (atlas: Atlas) => {
  const one = (o: Outline, res: number): Shape => cut(atlas, [o], res);
  return {
    side: cut(atlas, [pts('-86,-46 88,-46 74,6 -70,6'), ...[-62, -38, -14, 10, 34, 58].map((x) => pts(`${x - 7},-38 ${x + 11},-38 ${x * 0.92 + 9},-4 ${x * 0.92 - 6},-4`))], 210),
    wheel: cut(atlas, [disc(33, 14, 0.02, 4), ...Array.from({ length: 6 }, (_, i) => move(pts('8,-3 24,-9 26,0 24,9 8,3'), 0, 0, 1, (i / 6) * TAU))], 120),
    hub: one(disc(7, 7, 0.05, 4), 26),
    lamp: one(pts('-13,0 -10,-24 10,-24 13,0 8,5 -8,5'), 60),
    lampRoof: one(pts('-15,-22 -5,-36 -3,-42 3,-42 5,-36 15,-22'), 50),
    tail: one(pts('0,0 4,-34 40,-30'), 50),
  };
};

/** The largest sign there is room for, and only as large as the phrase needs. */
const lettered = (phrase: string): { readonly w: number; readonly h: number; readonly text: Setting } => {
  const broad = fitted(phrase, 258, 104, 50, { rows: 2, narrow: false });
  const text = broad.size >= 34 ? broad : fitted(phrase, 266, 124, 44);
  return { w: Math.max(170, text.w + 44), h: Math.max(88, text.h + 34), text };
};

export interface Moment {
  readonly f: Frame;
  readonly view: View;
  /** How far the person has moved from the cart to the window. */
  readonly window: number;
  readonly sign: number;
  /** How much of the phrase has been typed. */
  readonly matched: number;
  /** 1 while a page is up, crossing over to the next. */
  readonly there: (view: View) => number;
}

export class Company {
  private readonly s: ReturnType<typeof props>;
  private readonly donkey: Donkey;
  private readonly person: Person;
  private readonly board: ReturnType<typeof lettered>;
  private lifted = 0;
  private aim = 0;
  /** Where the lantern hangs, in scene units, and how large everything is there. */
  lantern: readonly [x: number, y: number, k: number] = [0, 0, 1];

  constructor(private readonly stage: Stage, person: Env['person'], phrase: string, private readonly machine: Machine, private readonly papers: Papers) {
    this.s = props(stage.atlas);
    this.donkey = new Donkey(stage.atlas);
    this.person = new Person(stage.atlas, person);
    this.board = lettered(phrase);
    set(stage, this.board.text, 0, 0, { a: 0 });
  }

  /** The cart, the person in it and the donkey in front. */
  puppets({ f, view, window, matched, there }: Moment): void {
    const { stage, machine, donkey } = this;
    const { paper, still } = stage;
    const { leaving, gait, since } = machine;
    const going = leaving >= 0;
    const run = going ? leave((leaving - 0.2) / 1.1) * 1500 : 0;
    const halted = view === 'dark' && machine.stopped >= 0;
    this.cart(CART + run, 1 - smooth(window, 0, 0.4), halted, f, there('belt'));

    const waits = view === 'yourturn' || (view === 'asked' && (still || f.bt > 1.9));
    const looks = !going && (waits || (halted && since.push > 0.45 && since.push < 2.6));
    const dazzled = since.lamp > 0.25 && since.lamp < 0.8;
    const blink = dazzled || (view === 'asked' && f.bt > 1.6 && f.bt < 2.2) || Math.abs(since.push - 0.45) < 0.1 ? 1 : f.t % 5.3 > 5.16 ? 1 : 0;
    const sink = view === 'yourturn' || (view === 'asked' && still) ? 1 : view === 'asked' ? smooth(f.bt, 2.6, 5) : 0;
    const trot = there('faster');
    const pace = going ? (leaving > 0.3 ? 2 : 0) : halted ? 1.6 : view === 'asked' || view === 'yourturn' || still ? 0 : 1 + trot;
    const shake = since.no < 0.8 && !still ? Math.sin((since.no / 0.8) * TAU * 2.5) * (1 - since.no / 0.8) * 0.16 : 0;
    const x = DONKEY + run;
    donkey.draw(paper, x, road, 186, halted ? CAUGHT : pace > 0 ? gait : f.t, {
      z: 3, on: -4, pace, lids: blink,
      ears: going ? 1 : lerp(lerp(0.25, 1, Math.max(trot, halted ? 1 : 0)), lerp(-0.95, 1, matched), sink),
      nod: going ? -0.1 : -0.12 * trot,
      front: looks,
      sit: going ? machine.sat * (1 - smooth(leaving, 0, 0.3)) : machine.sat,
      r: halted && !looks ? -0.07 : shake,
    });
    const rides = smooth(there('faster'), 0.4, 1);
    if (rides > 0) stage.goose(x - 22, road - 116 - Math.abs(Math.sin(Math.floor(gait * 12) / 12 * 11)) * 8 + (1 - rides) * 40, 92, { flip: true, z: 7, on: 3, a: rides, r: 0.04 });
  }

  private cart(x: number, rider: number, halted: boolean, f: Frame, goose: number): void {
    const { s, stage, machine: { gait, speed, since, way }, papers, person } = this;
    const { paper, still } = stage;
    const rattle = speed > 20 ? Math.abs(Math.sin((Math.floor(gait * 12) / 12) * 5.2)) * 1.6 : since.push < 0.9 && !still ? Math.abs(Math.sin(since.push * 16)) * 5 * (1 - since.push) : 0;
    const y = road - rattle;
    paper.push(x, y);
    paper.rect(118, -58, 176, 7, { c: INK.straw, z: 13, on: 6, r: -0.05, off: 1 });
    papers.loaded(false);
    if (rider > 0) {
      const again = 1 - settle(since.again / 0.9);
      const tired = halted && !still ? smooth(f.bt, 2.2, 3) : 0;
      // The person ducks behind the side of the cart, not through its floor.
      if (rider < 1) paper.clip(-120, -400, 300, 372);
      person.draw(paper, 20, -44 + (1 - rider) * 220, 184, f.t, {
        z: 3, on: -2, crown: true, far: 0.5,
        arm: lerp(-1.62 - again * 1.1, -0.35, tired),
        r: 0.04 + wobble(way * 0.02) * 0.02,
        nod: -0.05 + tired * 0.12,
        flip: halted && f.bt > 3.4 && f.bt % 7 < 4.6 && !still,
      });
      if (rider < 1) paper.clip(CLIP.x - x, CLIP.y - y, CLIP.w, CLIP.h);
    }
    if (goose > 0.5) stage.goose(-58, -36 + (1 - settle(goose * 2 - 1)) * 60, 88, { pose: 'peek', z: 18, r: -0.06 });
    papers.loaded(true);
    paper.put(s.side, 0, -30, { c: INK.poppy, z: 22, on: 17 });
    paper.rect(0, -79, 186, 7, { c: INK.straw, z: 24, on: 22, off: 1.4 });
    paper.pop();
    for (const wx of [-50, 52]) {
      paper.put(s.wheel, x + wx, road - 33, { c: INK.straw, z: 25, on: 20, r: way / 33 });
      paper.put(s.hub, x + wx, road - 33, { c: INK.raspberry, z: 27, on: 25 });
    }
  }

  /** What the person calls from the cart, on a strip of paper. */
  call(): void {
    const { s, stage, board: { text }, machine: { since: { again } } } = this;
    const { paper, still } = stage;
    const out = again > CALL ? 0 : still ? 1 : settle(again / 0.4) * (1 - smooth(again, CALL - 0.25, CALL));
    if (out <= 0) return;
    const k = 0.84;
    const [w, h] = [text.w * k + 36, text.h * k + 24];
    paper.push(CART + 58, road - 184, -0.03, lerp(0.4, 1, out));
    paper.put(s.tail, 0, 0, { c: INK.white, z: 30, on: 12 });
    paper.rect(w / 2 + 2, -26 - h / 2, w, h, { c: INK.white, z: 30, on: 12, off: 2, seed: 6 });
    set(stage, { ...text, size: text.size * k, w: text.w * k, h: text.h * k }, w / 2 + 2, -26 - h / 2, { c: INK.aubergine, z: 31.5, on: 30 });
    paper.pop();
  }

  /** The person at the window of the left tower, with a lantern on a stick. */
  leaning({ f, window, sign }: Moment): void {
    const { s, stage, machine: { since } } = this;
    const { paper, still } = stage;
    const up = settle(smooth(window, 0.25, 1));
    if (up <= 0) return;
    const jab = since.no < 0.8 && !still ? Math.sin((since.no / 0.8) * Math.PI) : 0;
    const swing = since.lamp < 1.8 && !still ? Math.sin((since.lamp / 1.8) * TAU * 1.5) * (1 - since.lamp / 1.8) * 0.55 : 0;
    const tick = Math.floor(f.t * 12) / 12;
    const { pointer } = f;
    this.aim = follow(this.aim, pointer.here ? clamp((this.lantern[1] - pointer.y) / 420, -1, 1) * 0.3 : 0, 5, f.dt);
    const size = 188;
    const far = -2.45 - this.aim - swing;
    const lean = lerp(-0.1, 0.3, up);
    const arm = lerp(lerp(-1.25, -1.5, 0.5 + 0.5 * Math.sin(tick * 2.1)), -1.2 - jab * 0.25, smooth(sign));
    const [x, y] = [-20, SILL + 80 + (1 - up) * 150];
    paper.clip(-60, SILL - 260, 460, 262);
    this.person.draw(paper, x, y, size, f.t, { z: 12, on: 6, r: lean, crown: true, arm, far, nod: 0.08 + jab * 0.1 });
    paper.clip();
    paper.push(x, y, lean, size / 260);
    // The stick is in the hand further away.
    paper.push(12 - Math.sin(far) * 80, -170 + Math.cos(far) * 80, far + 1.75);
    paper.rect(36, 0, 104, 5, { c: INK.straw, z: 11, on: 5, off: 0.6 });
    paper.push(86, 2, -far - 1.75 - lean + wobble(tick * 1.4, 2) * 0.07 + swing * 0.8, 1.55);
    paper.rect(0, 9, 2, 20, { c: INK.aubergine, z: 11, on: 4, off: 0 });
    paper.put(s.lamp, 0, 56, { c: INK.straw, c2: INK.poppy, pattern: 'stripes', repeat: 18, z: 13, on: 4 });
    paper.put(s.lampRoof, 0, 56, { c: INK.aubergine, z: 14, on: 4 });
    this.lantern = paper.where(0, 44);
    for (let i = 0; i < 3; i++) paper.pop();
  }

  /** Held out from the window. It is a real button, and it says what the reader is supposed to say. */
  sign({ f, sign, there }: Moment, act: () => void): void {
    const { stage, board, machine: { leaving, since } } = this;
    const { paper, still } = stage;
    const offer = settle(sign) * (leaving >= 0 ? 1 - smooth(leaving, 0, 0.3) : 1);
    if (offer <= 0.01) return;
    const jab = since.no < 0.8 && !still ? Math.sin((since.no / 0.8) * Math.PI) : 0;
    const { w, h, text } = board;
    const [x, y] = [-236 + w / 2, lerp(-430, h / 2 - 366, offer)];
    const [mx, my, k] = paper.where(x, y);
    const hot = sign > 0.6 && leaving < 0 && stage.spot('sign', text.lines.join(' '), mx, my, w * k, h * k, act);
    this.lifted = follow(this.lifted, hot ? 1 : 0, 12, still ? 1 : f.dt);
    const a = smooth(offer, 0, 0.2);
    paper.push(x, y, -0.05 + wobble((Math.floor(f.t * 12) / 12) * 0.8, 6) * 0.015 - this.lifted * 0.02, lerp(0.7, 1, offer) + jab * 0.13 + this.lifted * 0.05);
    const z = 9 + jab * 60 + this.lifted * 16;
    paper.rect(28 - w / 2, 12 - h / 2, 160, 8, { c: INK.straw, z: z - 2, on: 0, off: 1, r: 0.585, a });
    const sits = there('yourturn');
    if (sits > 0.5 && leaving < 0) stage.goose(w / 2 - 44, 4 - h / 2, 78 * settle(sits * 2 - 1), { z: z + 2, on: z - 2 });
    paper.rect(0, 0, w, h, { c: INK.raspberry, z, on: 0, off: 3, seed: 4, a });
    paper.rect(0, 0, w - 16, h - 16, { c: INK.white, z: z + 2, on: z, off: 3, seed: 9, a });
    set(stage, text, 0, 0, { c: INK.aubergine, z: z + 3.5, on: z + 2, shade: 1 - jab, a: smooth(offer, 0.1, 0.3) });
    paper.pop();
  }
}
