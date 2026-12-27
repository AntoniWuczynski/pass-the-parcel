import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { type Setting, broken, wide as ems, excerpt, set, sized, words as wordsOf } from '../../lettering.js';
import { compose } from '../../lines.js';
import { type RGB, clamp, follow, glide, lerp, settle, smooth } from '../../math.js';
import { fill } from '../../say.js';
import type { Frame, Rect, Stage } from '../../types.js';
import { type Fence, hanging } from './fence.js';
import { dark, minutes, skyOf, teller } from './hours.js';
import type { Plumage, Rooster } from './rooster.js';
import { CROW, type Perch, crowing } from './row.js';

/** What a bird takes up from comb to claw. */
const HIGH = 474;

/** Captions, broken into lines for a sheet of this size. */
interface Lines {
  readonly w: number;
  readonly h: number;
  readonly k: number;
  readonly size: number;
  readonly all: readonly Setting[];
}

/** Broken like a headline, where somebody would pause, in the largest letters between these two in which it can be done. Only a word that is too long for any line is cut in two. */
const spoken = (what: string, wide: number, high: number, most: number, least: number): Setting => {
  if (!what) return sized([], most);
  const all = wordsOf(what);
  const measured = all.map((text, i) => ({ text, gap: /\s$/.test(all[i - 1] ?? '') ? ems(' ') : 0, wide: ems(text.trim()) }));
  for (let size = most; size >= least; size *= 0.85) {
    // One line more has to make up for 15 per cent of the size.
    const found = compose(measured, { wide, high, most: size, least: Math.max(least, size * 0.85), text: 0, lead: 1, thrift: 0.15 / size });
    if (!found) continue;
    const starts = [0, ...found.starts];
    return sized(starts.map((from, n) => excerpt(what, all.slice(0, from).join(''), all.slice(from, starts[n + 1]).join(''))), found.size);
  }
  for (let size = most; ; size = Math.max(least, size * 0.92)) {
    const cut = sized(broken(what, (line) => ems(line) * size <= wide), size);
    if (cut.h <= high || size === least) return cut;
  }
};

const depth = ({ size, all }: Lines): number => Math.max(...all.map((words) => words.h)) + size * 0.8;

interface Panel {
  readonly at: number;
  readonly time: string;
  readonly what: string;
  readonly dark: number;
  readonly paper: RGB;
  /** Seconds left of an answer. */
  shout: number;
  lift: number;
}

/** What the sheets are cut from. By day the page is sky already, so they are the colour of straw. */
const paperOf = (at: number): RGB => {
  const sky = skyOf(at);
  return sky === INK.sky || sky === INK.tissue ? INK.straw : sky;
};

/** One rooster in three tall panels: wide awake, in two minds, done for. */
export class Strip {
  private readonly panels: readonly Panel[];
  private lines: Lines = { w: 0, h: 0, k: 0, size: 0, all: [] };

  constructor(private readonly stage: Stage, private readonly env: Env, told: readonly { readonly time: string; readonly what?: string | undefined }[], private readonly rooster: Rooster, private readonly fence: Fence, private readonly wears: Plumage) {
    const tell = teller(env);
    this.panels = told.map(({ time, what = '' }) => {
      const at = minutes(time);
      return { at, time: tell(at), what, dark: dark(at), paper: paperOf(at), shout: 0, lift: 0 };
    });
  }

  sheet(i: number): Rect {
    const { art, safe, tall } = this.stage;
    const gap = tall ? 12 : 16;
    const w = (art.w - gap * 2) / 3;
    return { x: art.x + i * (w + gap), y: safe.y, w, h: art.y + art.h - safe.y };
  }

  /** The size of the tags. */
  private get label(): number {
    const { w, h } = this.sheet(0);
    return Math.min(this.stage.tall ? 1.12 : 1.5, w / 150, h / 460);
  }

  /** The rail, clear of the page's own buttons. */
  private get beam(): number {
    const { safe, tall } = this.stage;
    return safe.y + safe.h - (tall ? 26 + this.label * 91 : 138);
  }

  /** How deep the captions are. All three are as deep as the longest. */
  private caption(sheet: Rect): number {
    const told = this.panels.map((p) => p.what);
    if (!told.some(Boolean)) return 0;
    const { tall, view: { k } } = this.stage;
    // The room goes on growing or shrinking by a hair long after the page has come to rest.
    const [w, h] = [Math.round(sheet.w), Math.round(sheet.h / 4) * 4];
    if (this.lines.w !== w || this.lines.h !== h || this.lines.k !== k) {
      const most = Math.max(12.5 / k, tall ? 25 : 27);
      const least = Math.max(11 / k, most * 0.6);
      const [room, high] = [w - 26, h * 0.28];
      const at = (from: number, to: number): readonly Setting[] => told.map((what) => spoken(what, room, high, from, to));
      // The longest decides how large all of them are, and then more of the others may fit on a line.
      const common = Math.min(...at(most, least).map((words) => words.size));
      const again = at(common, Math.max(least, common * 0.9));
      const size = Math.min(...again.map((words) => words.size));
      const all = again.map(({ lines }) => sized(lines, size));
      this.lines = { w, h, k, size, all };
    }
    return depth(this.lines);
  }

  /** Where the first bird stands, for the one that comes flying from the page before. */
  private perch(r: Rect): Perch {
    const size = Math.min(this.stage.tall ? 1.06 : r.w / 178, (this.beam - r.y - this.caption(r)) / HIGH);
    return { x: r.x + r.w / 2 - 43 * size, y: this.beam, size };
  }

  /** `gone` turns the sheets over from the left. `from` is where the bird was on the page before, if it was there. */
  draw(f: Frame, on: number, gone: number, from: Perch | undefined): void {
    const { stage } = this;
    const hero = from ? glide(clamp(on * 1.15)) : 1;
    this.panels.forEach((panel, i) => this.panel(f, panel, i, on, clamp((gone * 2.38 - i * 0.333) / 0.333), i > 0 || hero >= 1));
    if (!from || hero >= 1) return;
    const { hw, hh, paper } = stage;
    const r = this.sheet(0);
    const to = this.perch(r);
    const high = Math.sin(hero * Math.PI) * 60;
    this.rooster.draw(paper, lerp(from.x, to.x, hero), lerp(from.y, to.y, hero) - high, lerp(from.size, to.size, hero), f.t, this.wears, { crow: hero * 0.55, z: 5 + high });
    // Its tail does not fit in, so the page itself is pushed over it from the left.
    const wide = lerp(0, r.x + hw + 40, smooth(hero, 0.78, 1));
    if (wide > 0) paper.rect(wide / 2 - hw - 40, 0, wide, hh * 2 + 60, { c: INK.sky, z: 22 + high, on: 5 + high, off: 0 });
  }

  private panel(f: Frame, panel: Panel, i: number, on: number, turned: number, bird: boolean): void {
    const { stage, fence, rooster, wears } = this;
    const { paper, hh } = stage;
    const up = settle(clamp(on * 1.25 - 0.1 - i * 0.09));
    if (turned >= 1 || up <= 0) return;
    const r = this.sheet(i);
    const down = (1 - up) * hh * 2.1;
    const y = r.y + down;
    const off = r.w * turned;
    paper.rect(r.x + (r.w + off) / 2, y + r.h / 2, r.w - off, r.h, { c: panel.paper, z: 3, seed: i });
    paper.clip(r.x + off, y, r.w - off, r.h);
    const { size, x } = this.perch(r);
    const beam = this.beam + down;
    const mid = r.x + r.w / 2;
    const deep = this.caption(r);
    const head = beam - 372 * size;
    if (panel.dark < 0.5) {
      const high = Math.sin(clamp((panel.at - 300) / 960) * Math.PI);
      // Behind the comb, and out of the way of the beak, which is of the same colour.
      fence.sun(r.x + r.w * 0.27, head - (0.4 - (1 - high) * 0.9) * 100 * size, Math.min(r.w / 225, (beam - y - deep) / 340), f.t + i, 4, panel.paper === INK.straw ? INK.white : INK.straw);
    } else {
      // A bird on its feet leaves only the sky above its comb.
      const [n, free] = i === 2 ? [6, (beam - y - deep) * 0.5] : [2, beam - HIGH * size - y - deep];
      fence.stars({ x: r.x + r.w * 0.42, y: y + deep + 16, w: r.w * 0.56, h: Math.max(10, free - 6) }, n, f.t, 4, i * 7);
      fence.moon(r.x + r.w * 0.24, Math.min(head - 40 * size, y + deep + 90), r.w / 260, f.t, 5);
    }
    if (i === 2) this.moult(f, r, y + deep, beam, size);
    fence.boards(beam, r.x - 20, r.x + r.w + 20, () => (panel.dark > 0.5 ? 'petrol' : 'bottle'));
    fence.rail(beam, r.x - 20, r.x + r.w + 20, panel.dark > 0.5 ? 'petrol' : 'bottle', i + 3);
    if (bird) {
      const answer = crowing(panel.shout);
      const cycle = (f.t + 0.3) % 5.2;
      const own = stage.still ? 1 : Math.max(0.55, crowing(CROW + 0.6 - Math.min(cycle, CROW + 0.6)));
      if (i === 0) rooster.draw(paper, x, beam, size, f.t, wears, { crow: Math.max(own, answer), z: 5, dusk: panel.dark * 0.12 });
      else if (i === 1) rooster.draw(paper, x, beam, size, f.t + 3, wears, { crow: answer, doubt: 1 - answer, z: 5, dusk: panel.dark * 0.12, seed: 1 });
      else this.wreck(f, x, beam, size, panel, answer, smooth(on, 0.7, 1));
    }
    fence.tag(panel.time, mid, beam, this.label, panel.dark > 0.5 ? 'lilac' : 'white', f.t, i + 20);
    const words = this.lines.all[i];
    if (panel.what && words) {
      paper.rect(mid, y + deep / 2 - 5, r.w + 12, deep + 10, { c: INK.white, z: 6, on: 3, off: 3, seed: i + 30 });
      set(stage, words, mid, y + deep / 2, { c: INK.aubergine, z: 6.4, on: 6 });
    }
    paper.clip();
  }

  /** The third one has nothing left to give, and somebody else has taken over the watch. */
  private wreck(f: Frame, x: number, beam: number, size: number, panel: Panel, answer: number, landed: number): void {
    const { stage, rooster, wears } = this;
    rooster.draw(stage.paper, x, beam, size, f.t + 6, wears, { spent: 1 - answer * 0.3, crow: answer * 0.3, z: 5, dusk: panel.dark * 0.12, seed: 2 });
    stage.goose(x + 14 * size, beam - 118 * size + answer * 7 - (1 - landed) * stage.hh, 130 * size, { pose: landed < 0.97 ? 'fly' : 'stand', z: 14 });
  }

  /** It is losing feathers. */
  private moult(f: Frame, r: Rect, top: number, beam: number, size: number): void {
    for (let i = 0; i < 3; i++) {
      const fall = this.stage.still ? 0.3 + i * 0.24 : (f.t * 0.035 + i / 3) % 1;
      const sway = Math.sin(f.t * 0.9 + i * 2);
      this.rooster.feather(this.stage.paper, i * 2 + 2, r.x + r.w * (0.4 + 0.22 * i) + sway * 16, lerp(top - 40, beam + 160, fall), size * 0.26, 1.2 + i * 0.5 + sway * 0.4, this.wears, 5, 2);
    }
  }

  listen(f: Frame): void {
    const { stage, env, panels } = this;
    panels.forEach((panel, i) => {
      const r = this.sheet(i);
      const h = this.beam + hanging(this.label) - r.y;
      const hot = stage.spot(`panel${i}`, fill(env.say.clockRooster, { time: panel.time }), r.x + r.w / 2, r.y + h / 2, r.w, h, () => {
        panel.shout = CROW;
        stage.sound.hit(i === 2 ? 'drop' : 'crow');
      });
      panel.lift = follow(panel.lift, hot ? 1 : 0, 12, f.dt);
      panel.shout = Math.max(0, panel.shout - f.dt);
    });
  }
}
