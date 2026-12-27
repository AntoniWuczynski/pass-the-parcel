import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { views } from '../../layer.js';
import { fitted, set } from '../../lettering.js';
import { TAU, clamp, follow, glide, hash, lerp, mix3, settle, smooth, wobble } from '../../math.js';
import { edge } from '../../things/grounds.js';
import { Things } from '../../things/things.js';
import type { Frame, Scene, Stage } from '../../types.js';
import { reach } from './fit.js';
import { Game, type Pose } from './game.js';
import { Judge, type Mood, type Mouth, lie, props } from './judge.js';
import { Wall } from './wall.js';

export type Critic = Extract<Chapter, { readonly kind: 'critic' }>;
type View = Critic['pages'][number]['view'];

const TWELFTH = 1 / 12;
const LONG_AGO = -99;
/** Seconds that one piece of confetti takes. */
const FALL = 6;
/** The edges of a pile of paper, from below. */
const SHEETS = ['snow', 'white', 'lilac', 'white', 'snow', 'white', 'straw', 'white', 'snow', 'sky', 'white', 'snow', 'white', 'pink', 'white', 'snow'] as const;
const CONFETTI = ['straw', 'pink', 'cornflower', 'marigold', 'white', 'raspberry'] as const;
const MOVES = ['lookX', 'lookY', 'turn', 'nod', 'browL', 'browR', 'tiltL', 'tiltR', 'lid', 'flush'] as const;
/** The part of the desk that says how many tiles there are. */
const TALLY = 84;
/** In pixels. Letters any smaller than this are not worth printing. */
const LEGIBLE = 11;

interface Scrap {
  readonly at: number;
  readonly n: number;
}

const poses = ({ art: a, safe, hw, hh, tall, width, height }: Stage, plate: boolean): Readonly<Record<View, Pose>> => {
  const right = a.x + a.w;
  const low = a.y + a.h;
  if (tall) {
    // Chin on the desk, and never so big that the eyebrows leave the window. With very little room there is only half a face.
    const seated = (x: number, most: number, desk: number): Pose => {
      const s = clamp((desk + hh - 40) / 570, 0.42, most);
      return { x, y: desk - s * 376, s, desk };
    };
    return {
      face: seated(28, 0.84, low - (plate ? 112 : 92)),
      wall: { x: hw + 50, y: a.y + (a.h - TALLY) * 0.52, s: 0.86, desk: low - TALLY },
      guess: seated(a.x + a.w * 0.72, 0.68, safe.y + safe.h - Math.min(a.w * 0.54, safe.h * 0.62)),
      mark: seated(a.x + a.w * 0.7, 0.76, low - 84),
    };
  }
  // Room for the keys, and in a low window a little more.
  const edge = width > 1560 ? 28 : height < 500 ? -66 : -30;
  return {
    face: { x: a.x + a.w * 0.62, y: -112, s: 0.92, desk: 326 },
    wall: { x: hw + 54, y: 0, s: 1.08, desk: hh - 116 },
    guess: { x: right - a.w * 0.3, y: edge - 220, s: 0.58, desk: edge },
    mark: { x: right - a.w * 0.28, y: -96, s: 0.84, desk: 330 },
  };
};

export const open = (data: Critic, env: Env) => (stage: Stage): Scene => {
  const { atlas, paper, sound, still } = stage;
  const { page, begun, now } = views(data.pages);
  const order = data.pages.map((p) => p.view);
  const judge = new Judge(atlas);
  const bits = props(atlas);
  const who = page('face')?.who;
  const told = page('wall');
  const wall = told && new Wall(stage, bits, env, told);
  const asked = page('guess');
  const game = asked && new Game(stage, bits, env, asked.keys ?? [env.number(0), env.number(1)]);

  const mood: Mood = { lookX: 0, lookY: 0, turn: 0, nod: 0, browL: 0, browR: 0, tiltL: 0.2, tiltR: 0.2, lid: 0.5, flush: 0 };
  const goal: Mood = { ...mood };
  let mouth: Mouth = 'tight';
  let clock = 0;
  let owed = 0;
  let lean = 0;
  let slapped = LONG_AGO;
  let struck = LONG_AGO;
  /** 1 while the desk has to end beside the words. */
  let beside = 0;
  let view: View = order[0] ?? 'face';
  let scraps: Scrap[] = [];

  /** Seconds since something, or long ago if nothing may move. */
  const since = (at: number): number => (still ? 99 : clock - at);

  const slap = (): void => {
    if (clock - slapped < 0.5) return;
    slapped = clock;
  };

  /** Where the judge looks, and in what mood. */
  const act = (f: Frame, at: Pose): void => {
    const { pointer: p } = f;
    const px = clamp((p.x - at.x) / 420, -1, 1);
    const py = clamp((p.y - at.y + 30 * at.s) / 340, -1, 1);
    Object.assign(goal, { lookX: 0, lookY: 0.1, turn: 0, nod: 0, browL: 0, browR: 0, tiltL: 0.2, tiltR: 0.2, lid: 0.26, flush: 0 });
    mouth = 'tight';
    if (view === 'face') {
      if (p.here) Object.assign(goal, { lookX: px, lookY: py, turn: px * 0.35 });
      goal.browL = goal.browR = -lean * 15;
      goal.tiltL = goal.tiltR = 0.2 + lean * 0.09;
      goal.lid = f.beat < 0 ? 0.8 : 0.26 + lean * 0.14;
      if (clock - slapped < 1.1) {
        mouth = 'sour';
        goal.browL = goal.browR = -20;
        goal.lid = 0.1;
      }
    } else if (view === 'wall') {
      Object.assign(goal, { lookX: -0.92 + wobble(f.t * 0.7) * 0.1, lookY: p.here ? py : -0.2 + wobble(f.t * 0.5, 4) * 0.5, turn: -0.75, nod: -0.02 });
      if (wall?.taped) Object.assign(goal, { browL: 20, tiltL: 0.12 });
    } else if (view === 'guess') {
      Object.assign(goal, { lookX: p.here ? clamp(px, -1, 0.5) : -0.4, lookY: p.here ? Math.max(py, 0.3) : 0.8, turn: -0.3, nod: 0.02 });
      const last = game?.last;
      const wrongs = game?.wrongs ?? 0;
      if (last) {
        const upset = clamp((wrongs - 2) / 6);
        goal.flush = upset;
        if (last.right && last.ago < 1.8) {
          mouth = 'smug';
          Object.assign(goal, { lid: 0.46, browL: 8, browR: 20, tiltL: 0.14, tiltR: 0.05, nod: -0.03, lookX: 0, lookY: 0.1 });
        } else if (wrongs > 2) {
          mouth = 'sour';
          Object.assign(goal, { lid: 0.2 - upset * 0.4, browL: 22 * upset, browR: 22 * upset, tiltL: 0.2 - upset * 0.4, tiltR: 0.2 - upset * 0.4 });
          if (!still) goal.nod = (Math.floor(clock * 12) % 2 ? 0.02 : -0.02) * upset;
        } else if (!last.right && last.ago < 0.6) goal.browR = Math.floor(last.ago * 12) % 3 === 0 ? 20 : -4;
      }
    } else {
      const falling = scraps.findLast((s) => since(s.at) < FALL && since(s.at) >= 0);
      Object.assign(goal, { lookX: 0.95, lookY: -0.1, turn: 0.55, nod: 0.015, tiltL: 0.12, tiltR: 0.12, browL: 4, browR: 4 });
      if (falling) {
        const [sx, sy] = path(falling, at);
        Object.assign(goal, { lookX: clamp((sx - at.x) / (150 * at.s), -1, 1), lookY: clamp((sy - at.y) / (300 * at.s), -1, 1), turn: 0.2 });
      }
      const first = scraps[0];
      if (first && !falling) {
        const landed = since(first.at) - FALL;
        if (landed > 0.5 && landed < 1.7) mouth = 'smug';
      }
    }
    if (!still && f.t % 7.3 > 6.85) goal.lid = 1;
  };

  /** One piece of confetti: down past the nose, then on the desk for good. */
  const path = (scrap: Scrap, at: Pose): readonly [number, number, number] => {
    const t = clamp(since(scrap.at) / FALL);
    const x = at.x + at.s * lerp(-150, scrap.n ? lerp(-90, 330, hash(scrap.n, 3)) : -30, t);
    const rest = at.desk + 34 + hash(scrap.n, 4) * 34;
    return [x + Math.sin(t * 13 + scrap.n) * 46 * (1 - t), lerp(-stage.hh - 40, rest, t), t];
  };

  /** Things on the desk jump when it is struck. */
  const jolt = (after: number, length: number): number => Math.sin(clamp((since(struck) - after) / length) * Math.PI);

  const pencil = (x: number, y: number, turn: number, size: number, away = 0): void => {
    const hop = jolt(0.03, 0.26) * 22;
    paper.push(x + away * 1000, y - hop, turn + hop * 0.004, size);
    paper.rect(0, 0, 210, 27, { c: INK.poppy, ...lie(9, 5 + hop), off: 1 });
    paper.rect(0, -5, 208, 7, { c: mix3(INK.poppy, INK.straw, 0.35), ...lie(9.1, 0.3) });
    paper.rect(-100, 0, 16, 28, { c: INK.straw, ...lie(9.2, 1), off: 1 });
    paper.put(bits.wood, 124, 0, { c: INK.tissue, ...lie(9, 5 + hop) });
    paper.put(bits.lead, 142, 0, { c: INK.poppy, ...lie(9.1, 0.4) });
    paper.pop();
  };

  /** What was judged. If nobody says what it was, it was a great deal of paper. */
  const judged = data.thing && { thing: data.thing, box: Things.box(data.thing), card: edge(data.thing, 'beetroot', 'bottle') };
  /** How far it reaches to either side of its middle, and how high it is. */
  const half = judged ? judged.box.w * 0.42 : 58;
  const rise = judged ? judged.box.h * 0.84 : 134;
  const exhibit = (x: number, y: number, size: number, away: number, marked: boolean): void => {
    if (away >= 1) return;
    const hop = jolt(0, 0.22) * 16;
    paper.push(x + away * 1100, y - (judged ? hop : 0), away * 0.2, size);
    if (judged) stage.thing(judged.thing, -(judged.box.x + judged.box.w / 2) * 0.84, 14, 168, { ...lie(9, 9 + hop), edge: judged.card });
    else {
      SHEETS.forEach((ink, i) => paper.rect((hash(i, 3) - 0.5) * 22 + i * 0.7, 10 - i * 8 - (hop * i) / 7, 124 + hash(i, 5) * 14, 9, { c: INK[ink], ...lie(8.4 + i * 0.02, 5), off: 1.5, r: (hash(i, 7) - 0.5) * 0.05, seed: i }));
      if (marked) pencil(4, 4 - SHEETS.length * 8, 0.04, 0.62);
    }
    paper.pop();
  };

  /** A folded card with a name on it, standing between two points. If nobody could read it there, it moves in front of its neighbour, which begins at `more`. */
  const plate = (name: string, more: number, from: number, x1: number, foot: number, high: number, away: number): void => {
    const between = (x0: number) => fitted(name, (x1 - x0) * 0.86, high * 0.76, high * 0.62, { rows: 2, worth: 1.03 });
    const aside = between(from);
    const fits = aside.size * stage.view.k >= LEGIBLE;
    const [x0, said] = fits ? [from, aside] : [more, between(more)];
    const w = Math.min(x1 - x0, Math.max(high * 1.5, said.w / 0.86));
    const h = Math.max(high * 0.7, said.h / 0.76);
    const hop = jolt(0.05, 0.24) * 14;
    paper.push((fits ? lerp((x0 + x1) / 2, x0 + w / 2, 0.5) : x1 - w / 2) + away * 1000, foot - h / 2 - hop, -0.02 + hop * 0.003);
    paper.rect(5, -7, w - 8, h, { c: mix3(INK.snow, INK.lilac, 0.42), ...lie(8, 3 + hop), off: 2, seed: 5 });
    paper.rect(0, 0, w, h, { c: INK.white, ...lie(8.6, 7 + hop), off: 3, seed: 14 });
    set(stage, said, 0, 0, { c: INK.night, ...lie(8.8, 0.8) });
    paper.pop();
  };

  /** Held at arm's length, like a judge at the ice rink. */
  const sign = (at: Pose, up: number, { mark, for: what }: NonNullable<ReturnType<typeof page<'mark'>>>): void => {
    const { art, tall } = stage;
    const sway = still ? 0 : wobble(Math.floor(clock * 12) / 12) * 0.012;
    const top = tall ? stage.safe.y : 30 - stage.hh;
    const ink = reach(mark);
    const below = what ? 116 : 0;
    const em = Math.min(278 / (ink.left + ink.right), (408 - below) / (ink.up + ink.down));
    // A long mark is a low one, and then the sign is cut to fit.
    const high = Math.max(290, em * (ink.up + ink.down) + below + 62);
    const small = what ? fitted(what, 282, 104, 50) : undefined;
    // With very little room the fist stays behind the desk, and the sign is still large enough to read.
    const fist = at.desk - (tall ? 84 : 124);
    const least = small ? clamp(LEGIBLE / (small.size * stage.view.k), 0.5, 0.7) : 0.5;
    const size = Math.min(tall ? 0.7 : 0.94, Math.max(least, (fist - top) / (high + 170)), (at.desk - 12 - top) / high);
    const rest = Math.max(fist, top + size * (high + 170));
    // Beside the text there has to be a little air.
    const x = art.x + (tall ? art.w * 0.2 : size * 165 + 28);
    judge.fist(paper, x, rest + (1 - up) * 700, 0.5, size, () => {
      paper.push(0, 0, -0.05 + sway);
      paper.rect(0, -80, 26, 260, { c: INK.marigold, c2: mix3(INK.marigold, INK.beetroot, 0.3), pattern: 'wood', repeat: 20, ...lie(8.5, 6), off: 1 });
      paper.rect(0, -165 - high / 2, 330, high, { c: INK.white, ...lie(8.7, 24), off: 5, seed: 6 });
      const middle = -165 - (high + below) / 2;
      stage.write(mark, ((ink.left - ink.right) / 2) * em, middle + ((ink.up - ink.down) / 2) * em, em, { c: INK.poppy, ...lie(9, 1.6) }, { narrow: true });
      if (small) set(stage, small, 0, -165 - 64, { c: INK.night, ...lie(9, 0.8) });
      paper.pop();
    });
  };

  return {
    frame: (f) => {
      view = now(f) ?? view;
      clock += f.dt;
      const { art, tall, hw, hh } = stage;
      const on = (i: number): number => glide(f.on[i] ?? 0);
      /** How much a page is up. The first one has been waiting under the paper. */
      const there = (v: View): number => {
        const i = order.indexOf(v);
        return i < 0 ? 0 : (i ? on(i) : 1) * (1 - on(i + 1));
      };
      const all = poses(stage, who !== undefined);
      const mix = (key: keyof Pose): number => order.reduce((v, name, i) => (i ? lerp(v, all[name][key], on(i)) : all[name][key]), 0);
      const at: Pose = { x: mix('x'), y: mix('y'), s: mix('s'), desk: mix('desk') };

      act(f, at);
      owed += f.dt;
      const blinking = goal.lid === 1;
      while (owed > TWELFTH || still) {
        owed -= TWELFTH;
        for (const k of MOVES) mood[k] = still ? goal[k] : follow(mood[k], goal[k], k === 'lid' ? (blinking ? 9 : 6) : k === 'lookX' || k === 'lookY' ? 4 : 8, TWELFTH);
        if (still) break;
      }
      const near = view === 'face' && f.beat >= 0 && f.pointer.here ? smooth(1 - Math.hypot(f.pointer.x - at.x, f.pointer.y - at.y) / (440 * at.s)) : 0;
      lean = follow(lean, near, 3, f.dt);

      const sitting = there('face');
      const playing = there('guess');
      const lower = at.desk - all.guess.desk;
      const breath = still ? 0 : wobble(f.t * 0.8) * 2;
      const size = at.s * (1 + lean * 0.06);
      paper.push(at.x, at.y + lean * 14 + breath, 0, size);
      // Behind a shoulder, on the side where there is no paper coming out of the mouth.
      const small = (tall ? 92 : 116) / at.s;
      if (sitting > 0.02) stage.goose(tall ? -324 - small * 0.46 : -420, 238 + small * 0.26 + (1 - sitting) * 130, small, { pose: 'peek', flip: true, z: 1 });
      const perched = all.guess.x + all.guess.s * 366 < hw - 20;
      if (playing > 0.02 && perched) stage.goose(366, 300 + (1 - playing) * 150, (tall ? 92 : 104) / at.s, { pose: 'peek', z: 1 });
      judge.body(paper);
      judge.head(paper, mood, mouth);
      judge.collar(paper);
      paper.pop();
      // If the window ends before that shoulder does, the goose looks over the edge of the desk.
      if (playing > 0.02 && !perched) stage.goose(art.x + 34, at.desk + 22 + (1 - playing) * 150, 92, { pose: 'peek', flip: true, z: 1 });
      game?.remarks(at, playing);
      paper.push(at.x, at.y + lean * 14 + breath, 0, size);
      judge.nose(paper, mood);
      paper.pop();

      const judged = begun(f, 'wall');
      if (wall && judged > 0) {
        const left = tall ? 30 - hw : stage.safe.x + 8;
        const right = hw + (tall ? 50 - 0.86 * 350 : 54 - 1.08 * 350);
        const top = stage.safe.y + (tall ? 0 : 14);
        const foot = Math.min(stage.safe.y + stage.safe.h, all.wall.desk) - 14;
        wall.lay({ x: left, y: top, w: right - left, h: foot - top });
        wall.pointer = f.pointer.here ? [f.pointer.x, f.pointer.y] : null;
        wall.draw(f.dt, judged, begun(f, order[order.indexOf('wall') + 1] ?? 'face') * (order.indexOf('wall') + 1 < order.length ? 1 : 0), view === 'wall' && f.beat >= 0);
      }

      const given = page('mark');
      const up = glide(begun(f, 'mark'));
      if (given && up > 0) sign(at, up, given);

      const left = art.x;
      const depth = hh * 2;
      // Where the words come down as far as the desk, it ends beside them. Only the label that says how it is known may hang over the edge.
      const crossed = !tall && stage.words.y + stage.words.h > at.desk + (data.pages[Math.max(0, f.beat)]?.proof ? 40 / stage.view.k : -12);
      beside = still ? Number(crossed) : follow(beside, Number(crossed), 7, f.dt);
      const end = lerp(-hw - 40, left - 22, beside);
      paper.rect((end + hw + 40) / 2, at.desk + depth / 2, hw + 40 - end, depth, { c: INK.beetroot, ...lie(7, 14), r: -0.006 });

      // Where the buttons for turning the page begin.
      const buttons = hw - (stage.corner + stage.bit * 2.6 + 102) / stage.view.k;
      const cup = tall ? 0.62 : 1;
      // How far down the desk it stands. If its top came to lie on the edge, it would look cut off.
      const deep = (tall ? 62 : 84) + 14 * cup;
      const desktop = at.desk - 14 * cup + (rise * cup > deep - 22 ? Math.min(deep, rise * cup - 22) : deep);
      const paw = tall ? 0.62 : 0.8;
      const handX = lerp(tall ? art.x + art.w * 0.76 : Math.min(art.x + art.w * 0.69, buttons + 20), art.x + art.w * 1.03, playing);
      if (sitting > 0) {
        const away = 1 - sitting;
        exhibit(left + 74 * cup, desktop, cup, away, false);
        if (who) plate(who, left - 8, left + 172 * cup, handX - 222 * paw, at.desk + (tall ? 92 : 138), tall ? 72 : 100, away);
        else pencil(left + (tall ? 200 : 256), at.desk + (tall ? 60 : 92), -0.12, tall ? 0.58 : 0.8, away);
      }
      const looking = there('wall');
      // In a low window the buttons for turning the page come up to the edge of the desk.
      if (looking > 0.02) stage.goose((tall ? hw - 204 : stage.height < 760 ? buttons - 84 : hw - 264) + (1 - looking) * 500, at.desk + 3, tall ? 96 : 122, { z: 9 });
      if (up > 0) {
        const place = tall ? left + art.w * 0.47 : Math.min(left + art.w * 0.47, buttons - 90);
        exhibit(place, desktop, cup, 1 - up, true);
        stage.goose(place - (half + 54) * cup + (1 - up) * 1100, desktop + 12 * cup, 122 * cup, { flip: true, z: 9 });
      }
      game?.draw(f.dt, all.guess, lower, playing, view === 'guess' && f.beat >= 0);
      // It is the last to come and the first to go, because the next page wants the desk.
      const counted = 1 - smooth(looking, 0.5, 1);
      const edge = all.wall.desk + 8;
      if (wall && counted < 1) {
        // On the left of the desk hangs the label that says how it is known.
        if (tall) wall.key({ x: left, y: edge, w: art.w, h: TALLY - 14 }, 0, counted * -700);
        else wall.key({ x: left, y: edge + counted * 130, w: buttons - 28 / stage.view.k - left, h: hh - edge - 18 }, left + hw - 150 / stage.view.k, 0);
      }

      const slapT = since(slapped);
      const raise = slapT < 0.2 ? settle(slapT / 0.2) : slapT < 0.27 ? 1 - (slapT - 0.2) / 0.07 : 0;
      if (slapT >= 0.27 && struck < slapped) {
        struck = clock;
        sound.hit('stamp');
      }
      const beat = Math.floor(f.t * 12) / 12;
      const drum = (i: number): number => (still || slapT < 1.2 ? 0 : Math.max(0, Math.sin(((beat % 2.6) - 0.12 * (3 - i)) * TAU * 1.9)) * (beat % 2.6 < 1.15 ? 1 : 0));
      const handY = lerp(at.desk + (tall ? 26 : 20), (game?.middle(all.guess) ?? 0) + lower + art.w * 0.03, playing);
      const hidden = 1 - Math.min(1, sitting + playing);
      if (hidden < 1) judge.hand(paper, handX + hidden * 900, handY - raise * 130, lerp(1.3, 1.42, playing), lerp(paw, game?.paw(all.guess) ?? 0, playing), raise * 90, drum);

      for (const scrap of scraps) {
        if (since(scrap.at) < 0 || up === 0) continue;
        const [x, y, t] = path(scrap, at);
        const c = INK[CONFETTI[scrap.n % CONFETTI.length] ?? 'straw'];
        paper.put(bits.confetti, x + (1 - up) * 1100, y, { c, c2: mix3(c, INK.white, 0.4), shade: 0.8, ...lie(lerp(60, 9, t), lerp(60, 3, t)), r: t * 9 + scrap.n, rx: (1 - t) * 14, ry: Math.sin(t * 17) * 0.6 * (1 - t), s: 1.6 });
      }

      if (f.beat < 0) return;
      if (view === 'face') stage.spot('judge', env.say.criticJudge, at.x, at.y, 480 * at.s, 640 * at.s, slap);
      if (view === 'mark') stage.spot('judge', env.say.criticJudge, at.x, at.y, 480 * at.s, 640 * at.s, () => scraps.push({ at: clock, n: scraps.length }));
      if (view === 'wall') wall?.remark(hw - (tall ? 70 : 120), at.y + at.s * 230);
    },
    beat: (index) => {
      if (order[index] === 'mark') scraps = [{ at: clock + 0.9, n: 0 }];
    },
    tap: (x, y) => view === 'guess' || (view === 'wall' && (wall?.tap(x, y) ?? false)),
    key: (key) => {
      if (view === 'guess') game?.typed(key);
      return false;
    },
  };
};
