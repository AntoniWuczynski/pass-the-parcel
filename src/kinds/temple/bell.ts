import { Person } from '../../cast.js';
import type { Chapter } from '../../content.js';
import { DAY, type Env, between, dateOf } from '../../env.js';
import { INK } from '../../ink.js';
import { set, wide } from '../../lettering.js';
import { clamp, follow, leave, lerp, mix3, type Point, settle, smooth, wobble } from '../../math.js';
import type { Paper } from '../../paper.js';
import type { Atlas, Shape } from '../../sdf.js';
import type { Room } from '../../turning.js';
import type { Stage } from '../../types.js';
import { fitted } from '../../signs.js';
import { DARK, DEEP, GOLD, LIT, SHADE, VEIN, one, twos } from './marble.js';
import type { Picture } from './picture.js';

type Waiting = Extract<Extract<Chapter, { readonly kind: 'temple' }>['pages'][number], { readonly view: 'bell' }>;

/** Shut, the door is this wide. */
const DOOR = 176;
/** Seconds until the first page is torn off. */
const PAUSE = 1.2;
/** Seconds from the end of the wait until the letter leaves the hand. */
const THROWN = 1.5;

/** (0, 0) is the middle of its foot, 340 units wide. */
class Bell {
  private readonly dome: Shape;
  private readonly bright: Shape;
  private readonly dim: Shape;
  private readonly foot: Shape;
  private readonly nub: Shape;

  constructor(atlas: Atlas) {
    this.dome = one(atlas, '-164,-34 -152,-86 -122,-138 -76,-176 -22,-194 30,-192 82,-174 126,-136 154,-84 164,-34', 280);
    this.bright = one(atlas, '-128,-52 -118,-96 -90,-136 -50,-162 -22,-170 -56,-130 -78,-92 -86,-52', 130);
    this.dim = one(atlas, '164,-34 154,-84 126,-136 82,-174 30,-192 78,-140 100,-88 104,-34', 160);
    this.foot = one(atlas, '-184,0 -176,-32 176,-32 184,0', 200);
    this.nub = one(atlas, '-40,-8 -28,-24 28,-24 40,-8 34,2 -34,2', 80);
  }

  draw(paper: Paper, x: number, y: number, s: number, shake: number, pressed: number, z: number): void {
    paper.push(x, y, 0, s);
    paper.put(this.foot, 0, 0, { c: DARK, z });
    paper.push(0, -34, shake);
    paper.rect(0, -166, 22, 40, { c: DARK, z: z + 1 });
    paper.put(this.nub, 0, -180 + pressed * 14, { c: INK.straw, z: z + 3 });
    paper.put(this.dome, 0, 34, { c: GOLD, z: z + 6, on: z });
    paper.put(this.dim, 0, 34, { c: mix3(GOLD, INK.poppy, 0.34), z: z + 6.5, on: z + 6 });
    paper.put(this.bright, 0, 34, { c: INK.straw, z: z + 6.5, on: z + 6 });
    paper.rect(0, 1, 338, 17, { c: INK.straw, z: z + 9, on: z + 6, off: 2 });
    paper.pop();
    paper.pop();
  }
}

/** Empty. (x, y) is where the desk hides the rest of it. */
class Chair {
  private readonly cushion: Shape;

  constructor(atlas: Atlas) {
    this.cushion = one(atlas, '-76,-28 -62,-36 64,-38 78,-28 74,28 60,36 -62,34 -74,26', 120);
  }

  draw(paper: Paper, x: number, y: number, k: number): void {
    paper.push(x, y, 0.03, k);
    for (const side of [-1, 1]) paper.rect(side * 30, -240, 13, 90, { c: INK.night, z: 8, off: 1.5 });
    paper.put(this.cushion, 0, -112, { c: INK.aubergine, z: 10, r: Math.PI / 2, s: 1.62 });
    paper.put(this.cushion, 0, -292, { c: INK.beetroot, z: 13, s: 0.74 });
    for (const up of [38, 98, 158, 210]) paper.rect(0, -up, 96, up > 200 ? 38 : 52, { c: INK.beetroot, z: 13, on: 10, off: 3, seed: up });
    paper.pop();
  }
}

/** Spun between three points. Six rounds of thread and it is done. */
const cobweb = (paper: Paper, [ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point, rounds: number): void => {
  const thread = ([x0, y0]: Point, [x1, y1]: Point, grown: number): void => {
    const g = clamp(grown);
    if (g > 0) paper.rect(lerp(x0, x1, g / 2), lerp(y0, y1, g / 2), Math.hypot(x1 - x0, y1 - y0) * g, 2.2, { c: LIT, z: 9, on: 6, r: Math.atan2(y1 - y0, x1 - x0) });
  };
  const hub: Point = [(ax + bx + cx) / 3 + 14, (ay + by + cy) / 3 - 10];
  const sag = (x: number, y: number): Point => [lerp(x, hub[0], 0.16), lerp(y, hub[1], 0.16)];
  const ends: readonly Point[] = [[ax, ay], sag((ax + bx) / 2, (ay + by) / 2), [bx, by], sag((bx + cx) / 2, (by + cy) / 2), [cx, cy], sag((ax + cx) / 2, (ay + cy) / 2)];
  const along = (i: number, part: number): Point => {
    const [x, y] = ends[i % ends.length] ?? hub;
    return [lerp(hub[0], x, part), lerp(hub[1], y, part)];
  };
  ends.forEach((end, i) => thread(end, hub, rounds * 1.6 - i * 0.55));
  for (let ring = 1; ring <= 5; ring++) for (let i = 0; i < ends.length; i++) thread(along(i, ring * 0.18), along(i + 1, ring * 0.18), (rounds - 1 - ring * 0.8) * 2 - i * 0.15);
};

/** A page on its way to the floor. */
interface Leaf {
  readonly day: number;
  age: number;
}

/** How long it took, or has taken so far, and every page of the calendar from the day it began. */
export const waited = ({ from, to }: Waiting, env: Env) => {
  const [first = from, last = from] = [from, to ?? env.date].sort();
  const how: Intl.DateTimeFormatOptions | undefined = first.startsWith(String(env.year)) ? undefined : { day: 'numeric', month: 'short', year: 'numeric' };
  return {
    days: between(first, last),
    dated: (day: number): string => env.when(new Date(dateOf(first).getTime() + day * DAY).toISOString().slice(0, 10), how),
  };
};

export const bell = (stage: Stage, env: Env, page: Waiting): Picture => {
  const { to, label } = page;
  const { atlas, paper, still, sound } = stage;
  const brass = new Bell(atlas);
  const chair = new Chair(atlas);
  const person = new Person(atlas, env.person);
  const flap = one(atlas, '-46,-32 46,-32 4,6 -4,6', 60);
  const cuff = one(atlas, '-10,-36 150,-48 158,46 -8,34', 130);
  const fist = one(atlas, '8,-20 -26,-22 -52,-10 -58,0 -34,4 -54,14 -30,20 4,20', 60);

  const { days, dated } = waited(page, env);
  /** Seconds for the whole wait. A long one takes longer, but nobody waits for all of it. */
  const LONG = clamp(0.8 + Math.log2(days + 1) * 0.62, 0.8, 6.5);

  let now = 0;
  let began = PAUSE;
  let day = still ? days : 0;
  let torn: Leaf[] = [];
  let lastTear = -1;
  let rung = -9;
  let rings = 0;
  let came = -1;
  let web = 0;
  let was = false;

  const plan = ({ art, safe }: Room) => {
    const { tall, hh, hw, view } = stage;
    const least = 14.6 / view.k;
    const at = (part: number): number => art.x + art.w * part;
    const low = safe.h < 330;
    const foot = tall ? art.y + art.h : hh;
    const k = low ? safe.h / 420 : tall ? Math.min(art.w / 600, art.h / 760) : Math.min(1.08, art.w / 800, safe.h / 780);
    const top = low ? foot - Math.max(44, least * 1.9) : tall ? art.y + art.h * 0.64 : Math.min(120, safe.y + safe.h * 0.63);
    const desk = top - 34 * k;
    const sheet = low ? (foot - safe.y - 6) / 1.3 : (tall ? 208 : 250) * k;
    const above = desk - safe.y;
    const doorHigh = Math.min(440 * k, above - 12 * k);
    const plate = label && fitted(label, art.w * (low ? 0.5 : tall ? 0.58 : 0.46), low ? least * 1.3 : 2.5 * Math.max(least, 34 * k), Math.max(least, 40 * k));
    return {
      k, top, desk, foot, low, sheet, doorHigh, plate,
      calendar: { x: at(low ? 0.02 : tall ? 0.02 : 0.03) + sheet / 2 + (low ? 0 : 6), y: safe.y + Math.max(0, above - sheet * 1.3) * (tall ? 0.24 : 0.3) },
      bell: { x: at(low ? 0.54 : tall ? 0.5 : 0.475), s: (low ? 0.62 : tall ? 0.62 : 0.86) * k },
      chair: at(low ? 0.73 : tall ? 0.7 : 0.675),
      door: at(tall ? 0.87 : 0.885),
      person: { x: at(low ? 0.35 : tall ? 0.16 : 0.2), y: foot - (tall || low ? 14 : 30), size: low ? safe.h * 0.72 : (tall ? 250 : 330) * k },
      sign: { x: at(low ? 0.71 : tall ? 0.63 : 0.64), y: low ? (top + foot) / 2 + 3 : top + (Math.min(foot, safe.y + safe.h) - top) * (tall ? 0.52 : 0.44) },
      left: tall ? -hw - 10 : art.x - 20,
      right: hw + 40,
      bottom: tall ? art.y + art.h + 10 : hh + 30,
    };
  };
  type Plan = ReturnType<typeof plan>;

  /** Hangs from (x, y), the middle of its upper edge. */
  const sheet = (number: number, x: number, y: number, w: number, z: number, on: number, turn = 0, rx = 0): void => {
    const h = w * 1.08;
    paper.push(x, y + h / 2, turn);
    paper.rect(0, 0, w, h, { c: LIT, c2: VEIN, z, on, rx, off: 2, seed: number });
    if (Math.cos(rx) > 0.3) {
      const said = env.number(number);
      const size = Math.min(w * 0.7, (w * 0.86) / wide(said));
      const date = dated(number);
      stage.write(said, 0, w * 0.04 + size * 0.35, size, { c: INK.aubergine, z: z + 0.6, on: z, rx }, { align: 'middle', narrow: true });
      stage.write(date, 0, h / 2 - w * 0.09, Math.min(w * 0.16, (w * 0.88) / wide(date)), { c: INK.poppy, z: z + 0.6, on: z, rx }, { align: 'middle', narrow: true });
    }
    paper.pop();
  };

  const calendar = (p: Plan, y: number, dt: number): void => {
    const { calendar: at, sheet: w } = p;
    const u = w / 172;
    const on = p.low ? 25 : 2;
    paper.rect(at.x, y + w * 0.68, w * 1.08, w * 1.3, { c: SHADE, z: on + 3, on, off: 2 });
    sheet(day, at.x, y + w * 0.19, w, on + 6, on + 3);
    paper.rect(at.x, y + w * 0.12, w * 1.09, w * 0.22, { c: INK.poppy, z: on + 9, on: on + 5, off: 2 });
    const word = env.say.templeDay;
    stage.write(word, at.x, y + w * 0.17, Math.min(w * 0.15, (w * 0.4) / wide(word)), { c: INK.white, z: on + 10, on: on + 9 }, { align: 'middle', narrow: true });
    for (const side of [-1, 1]) paper.rect(at.x + side * 62 * u, y + 4 * u, 11 * u, 38 * u, { c: INK.aubergine, z: on + 11, on: on + 9, off: 1 });
    torn = torn.filter((t) => t.age < 1.5);
    // They never fall onto the words.
    if (stage.tall) paper.clip(-stage.hw, -stage.hh, stage.hw * 2, p.bottom + stage.hh);
    for (const t of torn) {
      t.age += dt;
      const { age } = t;
      // Down first and sideways later, or its number runs into the next one and the calendar lies.
      const loose = smooth(age, 0.05, 0.5);
      sheet(t.day, at.x + (30 * age + 90 * Math.sin(age * 3)) * loose * u, y + w * 0.19 + (150 + 620 * age) * age * u, w, on + 12 + age * 80, on, Math.sin(age * 5) * 0.35 * loose, -age * 1.5);
    }
    paper.clip();
  };

  /** How much of the doorway shows, from 0 to 1. A hand’s breadth at most. */
  const ajar = (): number => (came < 0 ? 0 : 0.42 * smooth(came, 0.1, 0.6) * (1 - smooth(came, 2.5, 2.9)));

  const door = (p: Plan, y: number, x: number): void => {
    const { k, doorHigh: high } = p;
    const broad = DOOR * k;
    paper.rect(x, y, broad + 34 * k, high + 34 * k, { c: SHADE, z: 4, off: 2 });
    paper.rect(x, y, broad, high, { c: INK.night, z: 4.4, on: 4 });
    const turn = Math.acos(1 - ajar());
    const seen = (1 - ajar()) * broad;
    paper.push(x + broad / 2 - seen / 2, y);
    const leaf = { ry: -turn, z: 8 + Math.sin(turn) * 20, on: 5 };
    paper.rect(0, 0, broad, high, { ...leaf, c: LIT, off: 1 });
    for (const [oy, h] of [[-0.24, 0.38], [0.24, 0.4]] as const) paper.rect(0, oy * high, broad * 0.66, h * high, { ...leaf, c: SHADE, off: 1.5, shade: 0.4 });
    paper.rect((-seen / 2) * 0.8, 6 * k, 14 * k, 40 * k, { c: INK.marigold, z: leaf.z + 3, on: leaf.z, off: 1.5 });
    paper.pop();
  };

  /** Where the hand in the doorway is. */
  const reaching = (p: Plan): { readonly reach: number; readonly x: number; readonly y: number } => {
    const reach = smooth(came, 0.6, 1.15) * (1 - smooth(came, 1.9, 2.5));
    const gap = p.door - (DOOR / 2) * p.k;
    return { reach, x: lerp(gap + 130 * p.k, gap + 2 * p.k, reach), y: p.desk - 44 * p.k };
  };

  /** Somebody has a letter to get rid of, and no time to talk. */
  const visitor = (p: Plan): void => {
    const { k } = p;
    const { reach, x, y } = reaching(p);
    if (reach <= 0) return;
    paper.clip(-stage.hw, -stage.hh, p.door - (DOOR / 2) * k + ajar() * DOOR * k + stage.hw, stage.hh * 2);
    if (came < THROWN) letter(x - 68 * k, y + 6 * k, k, 22, -0.05);
    paper.put(fist, x, y, { c: INK.tissue, z: 26, on: 16, s: k });
    paper.put(cuff, x, y, { c: INK.raspberry, c2: INK.straw, pattern: 'dots', repeat: 21, z: 28, on: 16, s: k });
    paper.rect(x + 2 * k, y - 1, 20 * k, 84 * k, { c: INK.straw, z: 30, on: 27, off: 2 });
    paper.clip();
  };

  const letter = (x: number, y: number, k: number, z: number, r: number): void => {
    paper.rect(x, y, 96 * k, 64 * k, { c: LIT, z, on: 8, off: 1.5, r });
    paper.put(flap, x, y, { c: SHADE, z: z + 1, on: z, s: k, r });
    paper.rect(x, y + 2 * k, 15 * k, 15 * k, { c: INK.poppy, z: z + 2, on: z + 1, r: r + 0.65, off: 2 });
  };

  /** Over the bell and the goose, and into the right hand at last. */
  const flying = (p: Plan, sunk: number): void => {
    if (came < THROWN) return;
    const { k, person: who } = p;
    const t = clamp((came - THROWN) / 1.3);
    const e = 1 - (1 - t) ** 1.7;
    const from = reaching(p);
    const [x0, y0] = [p.door - (DOOR / 2) * k - 66 * k, from.y + 6 * k];
    const [x1, y1] = [who.x + who.size * 0.3, who.y - who.size * 0.56 + sunk];
    const [cx, cy] = [lerp(x0, x1, 0.45), p.desk - 330 * p.k];
    const u = 1 - e;
    letter(u * u * x0 + 2 * u * e * cx + e * e * x1, u * u * y0 + 2 * u * e * cy + e * e * y1, lerp(k, who.size / 330, e), 44 + Math.sin(e * Math.PI) * 60, lerp(-0.05, 0.12, e) + Math.sin(twos(t) * 13) * 0.4 * u);
  };

  /** Whoever cannot get enough of it may wait all over again. */
  const again = (): void => {
    if (!still && now > began + LONG + (to ? 3 : 1)) began = now + 0.7;
  };

  const tear = (f: { readonly bt: number; readonly dt: number }): void => {
    now = f.bt;
    const over = clamp((f.bt - began) / LONG) ** 1.8;
    const reached = still ? days : Math.floor(days * over + 1e-6);
    if (reached !== day) {
      if (f.bt - lastTear > 0.09 && reached > day) {
        torn = [...torn.slice(-4), { day, age: 0 }];
        if (torn.length === 1 || f.bt - lastTear > 0.4) sound.hit('flutter');
        lastTear = f.bt;
      }
      day = reached;
    }
    if (!to) return;
    if (still) came = 9;
    else if (over >= 1) came = came < 0 ? 0 : came + f.dt;
    else came = -1;
  };

  return {
    draw: (f, { room, here, gone, up }) => {
      const { hh, hw } = stage;
      const p = plan(room);
      const { k, top, desk } = p;
      if (up && !was) {
        [began, lastTear, came, torn, day] = [PAUSE, -1, -1, [], still ? days : 0];
        [rung, rings] = [-9, 0];
      }
      was = up;
      if (up) tear(f);

      const inn = here || 1;
      const away = leave(gone * 1.5) * hw * 2.2;
      const drop = (n: number): number => 1 - settle((inn - n) / 0.6);

      door(p, desk - p.doorHigh / 2 - drop(0.2) * hh * 1.8, p.door + away);
      if (!p.low) chair.draw(paper, p.chair + away, top + drop(0.32) * 420 * k, k * (stage.tall ? 0.82 : 1));

      const cy = p.calendar.y - drop(0.1) * hh * 1.6 - leave(gone * 1.4) * hh * 1.8;
      // Nobody has dusted.
      const spun = to || day < 30 ? 0 : 2 + 4 * smooth(day, 30, 130);
      web = still ? spun : follow(web, spun, 3, f.dt);
      const frame = (up: number): Point => [p.door - (DOOR / 2 + 14) * k, desk - p.doorHigh * up];
      const start: Point = p.low ? frame(0.34) : [p.calendar.x + p.sheet * 0.54, cy + p.sheet * 0.3];
      if (web > 0.05 && gone === 0 && here === 1) cobweb(paper, start, frame(p.low ? 0.98 : 0.86), [p.bell.x, desk - 198 * p.bell.s], web);
      if (!p.low) calendar(p, cy, f.dt);

      // The desk, fluted, and much too high.
      const pitch = (p.right - p.left) / Math.max(5, Math.round((p.right - p.left) / 44));
      const sunk = (n: number): number => (1 - settle(inn * 1.5 - 0.1 - n * 0.4)) * hh * 1.7 + leave(gone * 1.5) * hh * 1.7;
      const posts = Math.round((p.right - p.left) / pitch);
      for (let i = 0; i < posts; i++) {
        const x = p.left + (i + 0.5) * pitch;
        const y = sunk(i / posts);
        paper.rect(x, (top + p.bottom) / 2 + y, pitch + 0.6, p.bottom - top, { c: i % 2 ? VEIN : SHADE, z: 15 + i * 0.05, off: 0.8, seed: i, shade: 0.8 });
        if (!p.low) paper.rect(x, lerp(top, p.bottom, 0.55) + y, pitch * 0.52, (p.bottom - top) * 0.68, { c: i % 2 ? SHADE : VEIN, z: 16, on: 15, off: 0.8, seed: i });
      }
      const slide = (1 - settle(inn * 1.3 - 0.3)) * hw * 2.2 + away;
      paper.rect((p.left + p.right) / 2 + slide, top + 8 * k, p.right - p.left - 24, 22 * k, { c: DEEP, z: 17, off: 1 });
      paper.rect((p.left + p.right) / 2 + slide, top - 16 * k, p.right - p.left, 38 * k, { c: LIT, z: 24, on: 15, off: 2 });

      // Where there is no wall to hang it on, it leans against the desk.
      if (p.low) calendar(p, cy, f.dt);

      const { plate, sign } = p;
      if (plate) {
        const y = sign.y + drop(0.4) * hh + leave(gone * 1.5) * hh * 1.7;
        paper.rect(sign.x, y, plate.w + 44, plate.h + (p.low ? 8 : 34), { c: GOLD, z: 22, on: 16, off: 2 });
        if (!p.low) for (const side of [-1, 1]) paper.rect(sign.x + side * (plate.w / 2 + 11), y, 9, 9, { c: INK.straw, z: 23, on: 22, r: 0.4, off: 1 });
        set(stage, plate, sign.x, y, { c: INK.aubergine, z: 23, on: 22 });
      }

      const since = f.t - rung;
      const shake = still ? 0 : Math.sin(twos(since) * 40) * 0.05 * Math.exp(-since * 3.2);
      const live = up && here > 0.6 && gone === 0;
      const b = p.bell;
      const hot = live && stage.spot('bell', env.say.templeRing, b.x, desk - 100 * b.s, 330 * b.s, 210 * b.s, () => {
        sound.hit('bell');
        rung = f.t;
        rings++;
        again();
      });
      brass.draw(paper, b.x + away, desk - (1 - settle(inn * 1.5 - 0.5)) * hh * 2 - (hot ? 5 : 0), b.s, shake + (hot ? 0.015 : 0), since < 0.12 ? 1 : 0, hot ? 34 : 28);

      if (came >= 0 && gone === 0) visitor(p);

      const woken = still ? rings % 2 === 1 : since < 1.8;
      if (up) stage.goose(p.chair - (p.low ? 0 : 14 * k), desk + 2, (p.low ? 190 : stage.tall ? 116 : 132) * k, { pose: woken ? 'stand' : 'sleep', z: 27, on: 24 });

      // In from the right, past the bell, and round.
      const walk = still || !up ? 1 : clamp((f.bt - 0.5) / 2.2);
      const pace = 1 - (1 - walk) ** 1.5;
      const x = lerp(hw + 140, p.person.x, pace);
      const caught = smooth(came, THROWN + 0.2, THROWN + 1.1);
      const down = leave(gone * 1.5) * hh * 1.7;
      person.draw(paper, x, p.person.y + down, p.person.size, still ? 0 : f.t, {
        flip: walk < 1, z: 40, on: 16, walk: walk < 1 ? 1 : 0, tired: caught < 0.5, lids: caught > 0.5 ? 0 : 0.35 + 0.3 * smooth(wobble(f.t * 0.5, 4), -0.2, 0.6), nod: lerp(-0.16, 0.1, caught), arm: lerp(0.05, -1.2, caught),
      });
      flying(p, down);
    },
    tap: (x, y) => {
      const { calendar: at, sheet: w } = plan(stage);
      if (still || Math.abs(x - at.x) > w * 0.54 || Math.abs(y - at.y - w * 0.68) > w * 0.65) return false;
      again();
      return true;
    },
    left: () => {
      was = false;
    },
  };
};
