import { Person } from '../../cast.js';
import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { type Setting, set, wide } from '../../lettering.js';
import { type Point, clamp, follow, hash, leave, lerp, settle, smooth, span, wobble } from '../../math.js';
import { edge } from '../../things/grounds.js';
import { Things } from '../../things/things.js';
import type { Stage } from '../../types.js';
import { fitted } from '../../signs.js';
import { DEEP, LIT, LONG_CLOUD, Leaves, ROUND_CLOUD, SHADE, SMALL_CLOUD, VEIN, cloud, trophies, twos } from './marble.js';
import { type Picture, kept } from './picture.js';
import { carried } from './resting.js';

type Stairs = Extract<Extract<Chapter, { readonly kind: 'temple' }>['pages'][number], { readonly view: 'stairs' }>;

/** Seconds until it sets off from the first step. */
const SETS_OFF = 1.3;
/** One push: up, a moment of hope, and back. */
const [UP, HOPE, BACK] = [0.35, 0.3, 0.35] as const;
const PUSH = UP + HOPE + BACK;
/** Rise to tread. */
const STEEPEST = 0.78;

interface Step {
  readonly x: number;
  readonly top: number;
  readonly w: number;
}

export const stairs = (stage: Stage, env: Env, { n, of, count = 'up', thing, label }: Stairs): Picture => {
  const { atlas, paper, still, sound } = stage;
  const leaves = new Leaves(atlas);
  const others = trophies(atlas);
  const long = cloud(atlas, LONG_CLOUD, 300);
  const round = cloud(atlas, ROUND_CLOUD, 200);
  const small = cloud(atlas, SMALL_CLOUD, 150);
  const person = thing ? null : new Person(atlas, env.person);
  const box = thing && Things.box(thing);
  const card = thing && edge(thing, 'cornflower');

  const climbs = count === 'up';
  /** Steps are counted from the left, from 0. */
  const here = Math.min(n, of) - 1;
  const best = climbs ? of - 1 : 0;
  const worst = !climbs && here === of - 1 && of > 2;
  /** One step towards the best. */
  const onward = here === best ? 0 : climbs ? 1 : -1;
  /** Which way the stairs go up. */
  const uphill = climbs ? 1 : -1;
  /** Steps above the lowest one. */
  const level = (i: number): number => (climbs ? i : of - 1 - i);
  const number = env.number(here + 1);
  const CLIMB = clamp(0.4 + here * 0.1, 0.4, 3.4);

  let pushed = -9;
  let pushes = 0;
  let stood = 0;
  let storm = 0;
  let was = false;

  const plan = kept(stage, ({ art, safe }) => {
    const { tall, hw, hh, view } = stage;
    const least = 14.6 / view.k;
    const low = safe.h < 330;
    const [l, r] = tall ? [-hw, hw] : [art.x + 8, hw];
    const bottom = low ? art.y + art.h : safe.y + safe.h + (tall ? 14 : 0);

    /** With only a few steps, everything is larger. */
    const few = low ? 0 : span(of, 6, 2);
    const tallest = low ? safe.h * 0.42 : (tall ? 190 : 230) * lerp(1, 1.5, few);
    const fit = box ? Math.min(tallest / box.h, Math.min(tallest * 1.15, (r - l) * 0.32) / box.w) : tallest / 262;
    const [tw, th] = box ? [box.w * fit, box.h * fit] : [118 * fit, 262 * fit];
    const halo = Math.max(tw, th) / 2 + (low ? 6 : tall ? 28 : 40);
    // A few steps can give way so that it stands level. Among many it lies across the edges of its neighbours.
    const flat = here === 0 || here === of - 1 || (r - l) / of > 44;
    const podium = low ? 56 : tall ? 98 : 126;
    const laurel = low ? 20 : tall ? 38 : 48;
    /** Keeps a wreath of this size away from the edges of the page, leaves included. */
    const inside = (x: number, wreath: number): number => clamp(x, l + wreath * 1.26 + 12, r - wreath * 1.26 - 12);
    // Leaning, it takes up more room downhill than uphill.
    const [behind, reach] = flat ? [0, 0] : [tw * 0.4 + th * 0.62, tw * 0.42];

    // There is a floor at the foot of the stairs, and the top landing goes on behind the edge of the page.
    let floor = low ? 24 : (tall ? 34 : 56) * (worst ? 1.6 : 1);
    let landing = podium;
    let share = 0;
    let [whole, over] = [1, 1];
    let widths: readonly number[] = [];
    for (let turn = 0; turn < 10; turn++) {
      whole = r - l - floor;
      const wish = Array.from({ length: of }, (_, i) => (i === here && flat ? (here === best ? 2 * halo + 12 : tw + 24) : i === best ? landing : 0));
      const free = wish.filter((w) => w <= share).length;
      share = (whole - wish.reduce((sum, w) => sum + (w > share ? w : 0), 0)) / Math.max(1, free);
      widths = wish.map((w) => Math.max(w, share));
      over = whole / widths.reduce((sum, w) => sum + w, 0);
      floor = Math.max(floor, (box ? behind : 60) - level(here) * share);
      landing = Math.max(podium, reach + podium - (of - 1 - level(here)) * share);
    }
    const tread = share * over;
    const [x0, x1] = climbs ? [l + floor, r] : [l, r - floor];

    // The flag on its step: the number, and what there is to say about it.
    const size = low ? Math.min(34, safe.h * 0.22) : tall ? 60 : 76;
    const room = low ? 200 : Math.min((r - l) * 0.4, tall ? 236 : 290);
    const most = Math.max(least, tall ? 28 : 32);
    const noted = (w: number): Setting => fitted(label ?? '', w, (low ? 1.2 : 2.3) * most, most * (low ? 0.92 : 1));
    // A very long word gets a longer flag.
    const note = label ? noted(room * clamp((least * 0.8) / noted(room).size, 1, 1.5)) : null;
    const figure = wide(number) * size;
    const flag = low
      ? { w: figure + (note ? note.w + 12 : 0) + 20, h: size * 1.16 }
      : { w: Math.max(figure, note?.w ?? 0, size) + 36, h: size * 1.02 + (note ? note.h + 4 : 0) + 26 };

    const k = level(here);
    // The goose may stand on the highest step of all.
    const high = low ? 50 : tall ? 88 : 104;
    const crest = high + (low ? 4 : 14);
    const top = safe.y + (low ? 16 : 12);
    const above = here === best ? 2 * halo + 6 : flat ? th + (worst ? (low ? 34 : 66) : 0) : th * 0.86 + tw * 0.32;
    // Pushed, it is up on the next one for a moment.
    const highest = k + (onward ? 1 : 0);
    let rise = Math.min(STEEPEST * tread, low ? 26 : lerp(150, 260, few));
    let foot = bottom - 70;
    let drop = 0;
    let fx = 0;
    for (let turn = 0; turn < 6; turn++) {
      let x = x0;
      for (let i = 0; i < here; i++) x += (widths[i] ?? 0) * over;
      const own = (widths[here] ?? 0) * over;
      const middle = here === best ? inside(x + own / 2, halo) : x + own / 2;
      const pole = flat ? middle : middle - (uphill * tread) / 2;
      // It flies towards the side where there is more marble behind it.
      fx = clamp(flat ? middle : pole + uphill * (flag.w / 2 - 12), l + flag.w / 2 + 10, Math.min(r, art.x + art.w + 16) - flag.w / 2 - 6);
      const short = Math.max(0, uphill * (pole - fx) + flag.w / 2 - (flat ? own / 2 : 0));
      drop = (short * rise) / tread + (low ? 8 : 24);
      foot = Math.min(bottom - (low ? 24 : 64), bottom - drop - flag.h - (low ? 2 : 14) + k * rise);
      rise = Math.max(20 / of, Math.min(rise, (foot - top - crest) / Math.max(1, of - 1), highest > 0 ? (foot - top - above) / highest : 1e3));
    }
    foot -= Math.max(0, foot - top - Math.max(crest + (of - 1) * rise, above + highest * rise)) * few * 0.35;
    // The floor is one step down, but it always shows.
    const ground = low ? foot + rise : Math.min(foot + rise, bottom - 30);

    let x = x0;
    const steps = widths.map((w, i): Step => {
      const at = { x: x + (w * over) / 2, top: foot - level(i) * rise, w: w * over };
      x += w * over;
      return at;
    });
    const mine = steps[here] ?? { x: 0, top: 0, w: 1 };
    const surface = (x: number): number => (x < x0 || x > x1 ? ground : (steps.find((s) => x < s.x + s.w / 2) ?? steps.at(-1) ?? mine).top);

    // Leaning, it lies on the edges of the steps, or with one end on the floor or the landing.
    const middle = mine.x - (uphill * mine.w) / 2;
    const half = tw * 0.44 * Math.cos(Math.atan2(rise, tread));
    const corners = steps.flatMap((s) => [-1, 1].map((side): Point => [s.x + (side * s.w) / 2, -s.top])).filter(([x]) => Math.abs(x - middle) < half);
    const [a, b] = carried([[middle - half, -surface(middle - half)], ...corners, [middle + half, -surface(middle + half)]], middle);
    const slope = (b[1] - a[1]) / (b[0] - a[0]);
    const rest = flat ? { turn: 0, up: 0 } : { turn: -Math.atan(slope), up: a[1] + (middle - a[0]) * slope + mine.top };
    const [sin, cos] = [Math.sin(rest.turn), Math.cos(rest.turn)];
    /** All that it covers as it leans there, seen from its foot. */
    const covers = { x: (sin * th) / 2, y: (-cos * th) / 2, w: tw * cos + th * Math.abs(sin), h: tw * Math.abs(sin) + th * cos };

    // Whoever got there stands in the wreath. Until then it hangs where nothing leans over the top landing.
    const taken = flat ? 0 : Math.max(0, reach - (of - 1 - k) * tread);
    const glory = here === best ? inside(mine.x, halo) : inside((steps[best]?.x ?? 0) + (uphill * taken) / 2, laurel);
    const stand = here === best ? glory : mine.x;

    // The goose wants a place of her own, on the way ahead if there is one.
    const keep = [{ x: stand, r: (here === best ? halo : tw / 2) + high * 0.46 }, ...(here === best ? [] : [{ x: glory, r: laurel * 1.15 + high * 0.54 }])];
    let goose = { x: stand, top: bottom, worth: -1e9 };
    for (let gx = l + high * 0.45; gx <= r - high * 0.45; gx += 6) {
      const clear = Math.min(...keep.map((o) => Math.abs(gx - o.x) - o.r));
      const ahead = (gx - stand) * (onward || -uphill) > 0 ? 60 : 0;
      const worth = Math.min(clear, 0) * 20 + ahead - Math.abs(gx - stand) * 0.1;
      if (worth > goose.worth) goose = { x: gx, top: surface(gx), worth };
    }

    // As many numbers as can be read, and always the first and the last.
    const type = low ? least * 0.86 : Math.max(least, tall ? 24 : 27);
    const lip = clamp(tread * 0.22, 2.4, low ? 6 : 12);
    const gap = (i: number): number => wide(env.number(i + 1)) * type + 12;
    const shown = new Map<number, number>();
    /** Written on its step if that is not already taken, but never over the edge of the stairs. */
    const show = (i: number): void => {
      const s = steps[i];
      if (!s || i === here) return;
      const w = gap(i);
      const x = i === best ? glory : s.x + uphill * Math.max(0, (w - 10 - s.w) / 2);
      const y = s.top + lip + type * 0.7;
      if (Math.abs(x - fx) < (flag.w + w) / 2 && y > mine.top + drop - type * 0.7 && y < mine.top + drop + flag.h + type * 0.7) return;
      if (y + type * 0.4 > bottom + (tall ? 0 : 60)) return;
      if (Math.abs(x - goose.x) < (high * 0.5 + w) / 2 && y - type / 2 < goose.top + 4) return;
      if ([...shown].every(([j, at]) => Math.abs(at - x) > (w + gap(j)) / 2)) shown.set(i, x);
    };
    for (const i of [best, of - 1 - best]) show(i);
    const every = [1, 2, 5, 10, 20, 25, 50].find((e) => e * tread > gap(of - 1)) ?? 50;
    for (let i = every - 1; i < of; i += every) show(i);

    // Clouds hang in the corner that the stairs leave free, and beside what stands as high as they do.
    const sky = (k: number): number => Math.max(safe.y + 200 * k, lerp(safe.y, mine.top - above, 0.5));
    const usual = tall ? 0.5 : 0.62;
    const airy = mine.top - above > sky(usual) + 10 ? usual : Math.min((Math.abs(mine.x - (climbs ? l : r)) - above * 0.7) / 712, usual);

    // It sets off from the first step on which it does not hide the words.
    const begin = Math.min(here, Math.max(0, steps.findIndex((s) => s.x > l + Math.max(tw * 0.6, behind))));

    return {
      begin, low, steps, stand, fit, tw, th, flat, halo, laurel, reach, size, note, flag: { ...flag, x: fx, y: mine.top + drop + flag.h / 2 }, figure, type, lip, shown, tread, high, goose, glory,
      rest, covers, floor: ground, end: tall ? art.y + art.h + 10 : hh + 30, l, r, x0, x1, airy, sky: sky(airy),
    };
  });
  type Plan = ReturnType<typeof plan>;

  /** Between two steps it hops. `at` counts steps from the left. */
  const place = (p: Plan, at: number): readonly [number, number] => {
    const i = clamp(Math.floor(at), 0, of - 1);
    const [a, b] = [p.steps[i], p.steps[Math.min(i + 1, of - 1)]];
    if (!a || !b) return [0, 0];
    const t = at - i;
    // What lies across several steps lies on their edges.
    const edge = (j: number, s: Step): number => (here === best && j === best ? p.stand : p.flat ? s.x : s.x - (uphill * s.w) / 2);
    return [lerp(edge(i, a), edge(i + 1, b), smooth(t)), lerp(a.top, b.top, climbs ? smooth(t, 0, 0.6) : smooth(t, 0.4, 1)) - p.rest.up - Math.sin(Math.PI * t) * Math.min(16, p.tread * 0.8 + 4)];
  };

  const flagged = (p: Plan, y: number): void => {
    const { flag, note, low, size, figure } = p;
    const fy = flag.y + y;
    paper.rect(flag.x, fy, flag.w, flag.h, { c: INK.poppy, z: 12, on: 7, off: 2.4 });
    if (low) {
      const from = flag.x - flag.w / 2 + 10;
      stage.write(number, from, fy + size * 0.35, size, { c: INK.white, z: 13, on: 12 }, { narrow: true });
      if (note) set(stage, note, from + figure + 12 + note.w / 2, fy, { c: INK.white, z: 13, on: 12 });
    } else {
      stage.write(number, flag.x, fy - flag.h / 2 + 10 + size * 0.86, size, { c: INK.white, z: 13, on: 12 }, { align: 'middle', narrow: true });
      if (note) set(stage, note, flag.x, fy + flag.h / 2 - 13 - note.h / 2, { c: INK.white, z: 13, on: 12 });
    }
  };

  /** A cloud of its own, over whoever came last. */
  const weather = (x: number, y: number, k: number, shown: number, t: number, dt: number): void => {
    if (shown <= 0) return;
    const drift = still ? 0 : wobble(t * 0.4, 5) * 7;
    const [cx, cy] = [x + drift, y - 70 * k - (1 - settle(shown)) * 400];
    storm = still ? 0 : follow(storm, pushes % 2, 3, dt);
    const drops = Math.round(lerp(18, 46, storm));
    for (let i = 0; i < drops; i++) {
      const fell = (hash(i, 3) + (still ? 0 : t * lerp(1.1, 2.1, storm) * (0.8 + hash(i, 5) * 0.4))) % 1;
      paper.rect(cx + (hash(i, 7) - 0.5) * 150 * k - fell * 16 * k, cy + 20 * k + fell * 290 * k, 3.4 * k, lerp(17, 30, storm) * k, { c: SHADE, z: 30, on: 20, r: 0.08, a: clamp(shown * 2 - 1) });
    }
    paper.put(small, cx, cy + 30 * k, { c: INK.night, z: 34, on: 4, s: (1.5 + storm * 0.16) * k });
  };

  return {
    draw: (f, { room, here: come, gone, up }) => {
      const { hh, hw, tall } = stage;
      const p = plan(room);
      const { steps, low, lip } = p;
      if (up && !was) [stood, pushed, pushes] = [p.begin, -9, 0];
      was = up;

      const inn = come || 1;
      const away = leave(gone * 1.4) * hh * 1.8;
      const from = (part: number): number => (1 - settle(inn * 1.6 - 0.1 - part * 0.5)) * hh * 1.9 + away;
      const drift = still ? 0 : wobble(f.t * 0.35, 2) * 9;
      if (!low && !worst && p.airy > 0.3) {
        const { airy } = p;
        const [corner, inward] = climbs ? [p.l, 1] : [p.r, -1];
        const y = p.sky - (1 - settle(inn)) * 500 - away;
        paper.put(long, corner + inward * 356 * airy + drift, y, { c: SHADE, z: 3, s: airy, mirror: !climbs });
        paper.put(round, corner + inward * 210 * airy - drift, y + 40 * airy, { c: VEIN, z: 3.4, s: airy, mirror: climbs });
      }

      const [fl, fr] = climbs ? [tall ? -hw - 20 : p.l - 22, p.x0 + 2] : [p.x1 - 2, hw + 40];
      paper.rect((fl + fr) / 2, (p.floor + p.end) / 2 + from(climbs ? 0 : 1), fr - fl, p.end - p.floor, { c: DEEP, z: 3, off: 1 });
      steps.forEach((s, i) => {
        const y = from(i / of);
        const z = 4 + i * (2 / of);
        const off = Math.min(0.8, s.w * 0.04);
        // The top landing goes on out of sight.
        const [a, b] = [s.x - s.w / 2, i === best ? s.x + s.w / 2 + (climbs ? 40 : 0) : s.x + s.w / 2];
        const [x, w] = [(a + b) / 2, b - a];
        const marked = i === here && !p.flat;
        paper.rect(x, (s.top + p.end) / 2 + y, w + 0.6, p.end - s.top, { c: marked ? INK.poppy : i % 2 ? VEIN : SHADE, z, off, seed: i, shade: 0.8 });
        paper.rect(x, s.top + lip / 2 + y, w + Math.min(5, w * 0.3), lip, { c: LIT, z: z + 3, on: z, off, seed: i });
        // Everybody else who took part.
        const other = others[(i * 2 + Math.floor(i / 3)) % others.length];
        if (climbs || i === here || i === best || s.w < 15 || !other || Math.abs(s.x - p.goose.x) < p.high * 0.4 || Math.abs(s.x - p.stand) < p.reach) return;
        const fitting = (Math.min(s.w, 58) / 48) * (0.74 + hash(i, 12) * 0.3) * (low ? 0.6 : 1);
        const fallen = still ? 0 : (1 - settle(inn * 2.6 - 1.3 - (i / of) * 0.6)) * -hh * 2;
        paper.put(other[0], s.x, s.top + 1 + y + fallen, { c: LIT, z: z + 4, s: fitting });
        paper.put(other[1], s.x, s.top + 1 + y + fallen, { c: DEEP, z: z + 4.4, on: z + 4, s: fitting });
      });
      for (const [i, nx] of p.shown) stage.write(env.number(i + 1), nx, (steps[i]?.top ?? 0) + lip + p.type * (low ? 0.86 : 1.06) + from(i / of), p.type, { c: INK.aubergine, z: 9, on: 6 }, { align: 'middle', narrow: true });
      flagged(p, from(here / of));

      // Where it is: on its way, stuck, or pushed a little further for a moment.
      const age = f.bt - SETS_OFF;
      if (still || !up) stood = here;
      else {
        const before = stood;
        stood = lerp(p.begin, here, 1 - (1 - clamp(age / CLIMB)) ** 1.25);
        if (Math.floor(stood) > Math.floor(before)) sound.hit('tap', 0.6);
      }
      // Held still, one push moves it up and the next one back.
      const shoved = still ? (pushes % 2 ? UP : PUSH) : f.bt - pushed;
      const tries = climbs && onward && !still ? age - CLIMB - 0.5 : -1;
      const nudge = (t: number): number => (t < 0 || t > PUSH ? 0 : smooth(t, 0, UP) * (1 - smooth(t, UP + HOPE, PUSH)));
      const far = Math.min(clamp(56 / p.tread, 0.9, 4), Math.abs(best - here));
      const extra = onward * far * Math.max(nudge(shoved), nudge(tries) * 0.6);
      if (up && !still) for (const t of [shoved, tries]) if (t >= PUSH && t - f.dt < PUSH) sound.hit('drop');
      const moving = up && !still && age > 0 && age < CLIMB;
      const [x, top] = place(p, stood + extra);
      const y = top + away - (still || !up ? 0 : (1 - settle((f.bt - 0.55) / 0.5)) * hh * 2);

      const { glory } = p;
      if (here === best) leaves.wreath(paper, x, y - p.halo + 6, p.halo, still ? 0 : wobble(f.t, 3) * 0.03, 12, 4);
      else {
        leaves.wreath(paper, glory, (steps[best]?.top ?? 0) - p.laurel - (low ? 3 : 8) + away - (1 - settle(inn * 2.6 - 1.4)) * hh * 2, p.laurel, still ? 0 : wobble(f.t, 3) * 0.04, 12, 4);
      }

      const lean = (nudge(shoved) + nudge(tries) * 0.6) * 0.07 * onward + (moving ? Math.sin(twos(f.bt) * 11) * 0.05 : 0);
      if (thing && box) {
        paper.push(x, y, p.rest.turn + lean);
        stage.thing(thing, -(box.x + box.w / 2) * p.fit, -(box.y + box.h) * p.fit, p.fit * 200, { z: 22, on: 6, edge: card });
        paper.pop();
      } else if (person) {
        const proud = here === best;
        person.draw(paper, x, y, p.th, still ? 0 : f.t, { r: lean, z: 22, on: 6, walk: moving ? 1 : 0, crown: proud, arm: proud ? -3.45 + wobble(f.t, 5) * 0.1 : shoved < PUSH ? -2 : 0.1, far: proud ? -2.7 : 0.2, nod: proud ? -0.1 : worst ? 0.18 : -0.14, tired: !proud, lids: worst ? 0.4 : 0 });
      }
      if (worst) weather(x, y - p.th, p.th / 250, still ? 1 : clamp((age - CLIMB) / 0.9), f.t, f.dt);

      if (!up) return;
      const g = p.goose;
      stage.goose(g.x, g.top + away - (1 - settle(inn * 2.2 - 1)) * hh * 2, p.high, { z: 24, on: 8, flip: g.x < p.stand });
      if (gone > 0) return;
      // While it is further up, a second push may still land where it was.
      const [ox, oy] = place(p, stood);
      const { covers } = p;
      stage.spot('thing', env.say.templePush, (x + ox) / 2 + covers.x, y + (oy - top) / 2 + covers.y, covers.w + Math.abs(x - ox), covers.h + Math.abs(top - oy), () => {
        if (!still && shoved < PUSH) return;
        pushed = f.bt;
        pushes++;
        sound.hit('click');
      });
    },
    left: () => {
      was = false;
    },
  };
};
