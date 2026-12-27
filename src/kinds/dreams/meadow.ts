import type { Env } from '../../env.js';
import { cut } from '../../cut.js';
import { INK } from '../../ink.js';
import { ahead, fitted, set, wide } from '../../lettering.js';
import { type Point, clamp, glide, hash, lerp, mix3, rng, settle, smooth, span } from '../../math.js';
import type { Look } from '../../paper.js';
import { fill } from '../../say.js';
import type { Frame, Stage } from '../../types.js';
import type { Cabinet, Pose } from './cabinet.js';
import { type Place, type Room, type Touch, type Turn, limb, twos } from './common.js';
import type { Goal } from './moths.js';
import { Sheep } from './sheep.js';

/** The second picture: sheep with numbers on jump a gate, the cabinet counts them, and the moon keeps the score. */

/** Nobody can watch more sheep than this. With more to count, most of them go by too fast to be seen. */
const JUMPERS = 40;
/** More than this and one sheep on the hill stands for several. */
const FLOCK = 140;
/** Units from one sheep to the next, and how fast they come when there is no hurry. */
const APART = 330;
const STROLL = 240;
/** Seconds that a long count may take. */
const LONGEST = 15;
/** Half as wide as a jump, and how high it goes. */
const LEAP = 146;
const HIGH = 250;
/** How high somebody lies who has fallen asleep on the gate. */
const REST = 92;

/** The top of the hill, from the middle of the picture and up from the meadow. */
const RIDGE: readonly Point[] = [[-1900, -78], [-960, -104], [-560, -72], [-270, -142], [-96, -250], [34, -342], [128, -354], [286, -262], [450, -186], [900, -156], [1500, -130]];
const skyline = (x: number): number => {
  const i = clamp(RIDGE.findIndex(([rx]) => rx > x), 1, RIDGE.length - 1);
  const [[x0, y0] = [0, 0], [x1, y1] = [1, 0]] = [RIDGE[i - 1], RIDGE[i]];
  return lerp(y0, y1, span(x, x0, x1));
};

/** The hill in front, from where the picture begins. Sheep come from behind it, and not out of the words. */
const NEAR: readonly Point[] = [[-2300, -34], [-900, -52], [-620, -86], [-440, -138], [-290, -174], [-170, -178], [-60, -132], [50, -56], [150, 22], [290, 116], [430, 260], [560, 480]];

interface Count {
  readonly n: number;
  readonly from?: number | undefined;
  readonly label?: string | undefined;
}

/** Everything about the count that can be known before it begins. */
const planned = ({ n, from = 0 }: Count) => {
  const all = Math.abs(n - from);
  const up = n > from;
  const jumpers = Math.min(all, JUMPERS);
  /** The last one falls asleep on the gate. Going down, that is one of those who stay. */
  const line = up ? jumpers : jumpers + 1;
  /** How far the count is after so many jumps: one by one to begin with and at the end, and in leaps in between. */
  const after = (jumps: number): number => {
    const p = clamp(jumps / Math.max(jumpers, 1));
    const plain = jumpers / Math.max(all, 1);
    const [a, b] = [p ** 5, (1 - p) ** 5];
    return Math.floor(all * (plain * p + ((1 - plain) * a) / (a + b)) + 1e-6);
  };
  const way = (line - 1) * APART + 190;
  const seconds = Math.min(way / STROLL, LONGEST);
  const even = (STROLL * seconds) / way;
  return {
    up, jumpers, line, seconds,
    /** What the moon says after so many jumps. */
    score: (jumps: number): number => from + (up ? 1 : -1) * after(jumps),
    /** The number on a sheep. Going down, it takes its number with it. */
    tag: (k: number): number => (up ? from + after(k + 1) : k < jumpers ? from - after(k + 1) + 1 : n),
    /** How far the whole line has walked. */
    walked: (t: number): number => way * (even * clamp(t / seconds) + (1 - even) * smooth(t / seconds)),
    /** Sheep on the hill at most, and how many each of them stands for. */
    each: Math.max(1, Math.ceil(Math.max(n, from) / FLOCK)),
    most: Math.max(n, from),
  };
};

export const openMeadow = (stage: Stage, env: Env, cabinet: Cabinet, told: Count) => {
  const { atlas, paper, sound, still } = stage;
  const sheep = new Sheep(stage);
  const hill = cut(atlas, [[...RIDGE, [1500, 900], [-1900, 900]]], 520);
  const near = cut(atlas, [[...NEAR, [640, 900], [-2300, 900]]], 420);
  const { up, jumpers, line, seconds, score, tag, walked, each, most } = planned(told);
  const grazing = Math.max(1, Math.round(most / each));
  /** 0 is out of sight on the right, 1 is in its place, 2 has gone off on the left. */
  const walk = new Float32Array(grazing);
  const hopping = new Float32Array(grazing);
  const label = told.label ? fitted(told.label, 330, 44, 40, { rows: 1 }) : null;
  // Every figure that may turn up is cut now, and not while the sheep are running.
  for (const narrow of [false, true]) ahead(stage, `${env.number(1234567890)}×`, narrow);
  if (label) set(stage, label, 0, 0, { a: 0 });

  /** Seconds since the count began, and since the page did when it began. */
  let clock = 0;
  let began = 0;
  let shown = Number.NaN;
  let flip = 1;
  let jumped = 0;
  /** What has happened to the sheep that were tapped. */
  const shorn = new Set<number>();
  const hop = new Map<number, number>();
  const wool: { x: number; y: number; t: number; s: number }[] = [];
  let places: readonly (readonly [x: number, deep: number])[] = [];
  let placed = '';

  const layout = ({ art, safe, hh, tall, s, cx }: Room) => {
    const floor = tall ? art.y + art.h - 60 * s : Math.min(hh - 124, safe.y + safe.h + 10);
    const seat = { x: cx + (tall ? 236 : 250) * s, y: floor - 240 * s, s: 0.43 * s };
    // With only a few words below it there is more sky than usual, and the moon makes use of it.
    const sky = (floor - safe.y) / s;
    const grown = clamp(sky / 780, 1, 1.45);
    // With less of it the sheep would jump into the moon, so that hangs further away from the gate if it can.
    const aside = lerp(60, clamp(art.w / 2 / s - 215, 60, 330), smooth(sky, 780, 700));
    return {
      floor, seat,
      gate: cx + (tall ? -44 : 22) * s,
      cabinet: { x: seat.x, y: seat.y - (cabinet.h / 2 + 18) * seat.s, s: seat.s },
      moon: { x: cx - aside * s, y: safe.y + 142 * s * grown ** 1.5, s: 1.5 * s * grown },
    };
  };

  /** Spreads the flock over the hill, no two of them too close. */
  const settleDown = ({ art, hw, tall, s, cx }: Room): void => {
    const key = [art.x, art.w, hw, s].map(Math.round).join();
    if (key === placed) return;
    placed = key;
    const random = rng(5);
    const [left, right] = [((tall ? -hw + 24 : art.x + 120 * s) - cx) / s, 330];
    const out: (readonly [number, number])[] = [];
    for (let i = 0; i < grazing; i++) {
      let best: readonly [number, number] = [0, 0];
      let far = -1;
      for (let k = 0; k < 14; k++) {
        const at: readonly [number, number] = [lerp(left, right, random()), random() ** 0.8];
        // Closest neighbour, with the slope counting for more than the width.
        let near = 1e9;
        for (const [x, deep] of out) near = Math.min(near, Math.hypot(at[0] - x, (at[1] - deep) * 330));
        if (near > far) [best, far] = [at, near];
      }
      out.push(best);
    }
    places = out;
  };

  const start = (f: Frame): void => {
    [clock, began, shown] = [0, f.bt, Number.NaN];
    shorn.clear();
    sound.hit('wrong');
  };
  let restart = false;

  /** Where sheep `k` is on its way, 0 being right above the gate. Those who are over it walk on when the count has ended. */
  const way = (k: number): number => walked(clock) - k * APART - 190 + (k < line - 1 ? Math.max(0, Math.min(clock, 1e3) - seconds) * STROLL : 0);
  const done = (): boolean => clock >= seconds;
  const jumps = (): number => (done() ? jumpers : clamp((walked(clock) - 190) / APART + 1, 0, jumpers));

  const at = (k: number): { readonly x: number; readonly y: number; readonly air: number; readonly limp: number } => {
    const x = way(k);
    const air = Math.max(0, 1 - (x / LEAP) ** 2);
    // The last one gets as far as the gate.
    const limp = k === line - 1 ? (still ? 1 : settle(span(clock, seconds, seconds + 0.6))) : 0;
    return { x, y: -lerp(air * HIGH, REST, limp), air, limp };
  };

  const seen: number[] = [];

  return {
    layout,

    think: (f: Frame, room: Room, turn: Turn): void => {
      settleDown(room);
      if (restart) start(f);
      restart = false;
      if (turn.now) {
        const t = still ? 1e3 : f.beat < 0 ? 0 : f.bt - began;
        if (t < 0) began = 0;
        clock = Math.max(0, t);
      }
      // Whoever is at the gate is not on the hill.
      const here = Math.round((score(jumps()) - (up && !done() ? 0 : 1)) / each);
      for (let i = 0; i < grazing; i++) {
        const first = i < Math.round((told.from ?? 0) / each);
        const goal = up ? (first || i < here ? 1 : 0) : i < here ? 1 : first ? 2 : 0;
        const from = walk[i] ?? 0;
        const [x] = places[i] ?? [0];
        const speed = f.dt / (1.2 + Math.abs((up ? room.hw + 40 - room.cx : -room.hw - 40 - room.cx) / room.s - x) / 260);
        // Called back to begin again, they run.
        walk[i] = still || (first && clock < 0.1) ? goal : goal > from ? Math.min(goal, Math.max(from, first ? 1 : 0) + speed) : Math.max(goal, from - f.dt / 0.8);
        hopping[i] = Math.max(0, (hopping[i] ?? 0) - f.dt / 0.5);
      }
    },

    /** A wreath round the moon, heavy on one side. */
    goal: (i: number, to: Goal, { s }: Room, moon: Place): void => {
      const a = 2.3 + hash(i, 12) ** 1.5 * (i % 2 ? 1 : -1) * 2.7;
      const far = moon.s * 100 * (1.02 + hash(i, 13) * 0.36 * (1.2 - Math.abs(a - 2.3) / 3));
      to.x = moon.x + Math.cos(a) * far;
      to.y = moon.y + Math.sin(a) * far;
      to.r = a - Math.PI / 2 + (hash(i, 14) - 0.5) * 1.2;
      to.size = lerp(28, 66, hash(i, 15) ** 1.6) * s;
      to.calm = 1;
    },

    /** How the cabinet sits up there and counts, until it no longer does. */
    pose: (f: Frame): Pose => {
      const p = still ? 1 : clamp(clock / seconds);
      const gone = still ? 1 : smooth(clock, seconds + 0.2, seconds + 1.6);
      const nearest = Math.min(...seen.map((k) => Math.abs(way(k))), 999);
      const nod = Math.sin(twos(f.t) * 1.1) * 0.012;
      return {
        yaw: -0.14,
        lean: lerp(0.02 + nod, 0.13 + nod, gone),
        lids: [lerp(0.06, 0.9, p ** 2) * (1 - gone) + gone, lerp(0.14, 1, p ** 1.6) * (1 - gone) + gone],
        look: [-1, 0.7],
        arm: 1 - gone * 0.8,
        mark: smooth(1 - nearest / 120),
        snore: gone * (0.5 + 0.5 * Math.sin(twos(f.t) * 1.25)) ** 1.6,
        z: 8,
      };
    },

    /** The hill, everybody who has been counted, and the dark in front. */
    behind: (f: Frame, room: Room, low: number): void => {
      const { hw, s, cx } = room;
      const { floor, gate } = layout(room);
      paper.push(0, low);
      paper.put(hill, cx, floor, { c: mix3(INK.petrol, INK.night, 0.62), z: 3, s, shade: 0.6 });
      const size = lerp(62, 40, smooth(grazing, 12, 90)) * s;
      const order = Array.from(walk.keys()).sort((a, b) => (places[a]?.[1] ?? 0) - (places[b]?.[1] ?? 0));
      for (const i of order) {
        const way = walk[i] ?? 0;
        const [px, deep] = places[i] ?? [0, 0];
        if (way <= 0 || way >= 2) continue;
        const x = way < 1 ? lerp((hw + 40 - cx) / s, px, way) : lerp(px, (-hw - 40 - cx) / s, way - 1);
        const d = deep * (way < 1 ? smooth(way) : 1) * 0.66;
        const moving = way !== 1;
        paper.push(0, -Math.sin((hopping[i] ?? 0) * Math.PI) * 26 * s);
        sheep.far(cx + x * s, floor + (skyline(x) * (1 - d) + 5) * s, size * lerp(0.88, 1.16, d), moving && !still ? twos(f.t) * 15 + i : hash(i, 3) * 0.3, 3 + d * 2);
        paper.pop();
      }
      if (each > 1) key(room, floor, gate);
      paper.rect(0, floor + 720, hw * 2 + 80, 1400, { c: INK.night, z: 6, off: 14, seed: 5 });
      paper.pop();
    },

    /** An umpire's chair. `rise` is how far it has still to come up. */
    chair: (room: Room, low: number): void => {
      const { s } = room;
      const { seat, floor } = layout(room);
      paper.push(seat.x, seat.y - 142 * s + low, 0, s);
      const h = (floor - seat.y) / s + 142;
      const wood: Look = { c: INK.straw, z: 7 };
      for (const m of [-1, 1]) {
        limb(paper, 52 * m, 130, 92 * m, h + 30, 18, { ...wood, c: INK.marigold, z: 5 });
        limb(paper, 74 * m, 128, 124 * m, h + 44, 22, wood);
      }
      for (const [i, y] of [188, 252, 318].entries()) paper.rect(0, y, 170 + i * 28, 17, { ...wood, z: 9, off: 3, seed: i });
      paper.rect(0, 142, 208, 28, { ...wood, z: 11, off: 3 });
      paper.pop();
    },

    ahead: (f: Frame, room: Room, turn: Turn, moon: Place, low: number, touch: Touch): void => {
      const { hw, hh, s, art } = room;
      const m = moon.s / 1.5;
      const { floor, gate } = layout(room);
      paper.push(0, low);
      const close = Math.max(0, ...seen.map((k) => 1 - Math.abs(way(k) - 150) / 90));
      stage.goose(gate + 232 * s, floor + 12 * s, 176 * s, { z: 13, r: close * 0.16 });
      drawGate(gate, floor + 26 * s, s, true);
      seen.length = 0;
      for (let k = line - 1; k >= 0; k--) {
        const q = at(k);
        const x = gate + q.x * s;
        if (x < (room.tall ? -hw - 180 * s : art.x - 200 * s) || x > hw + 180 * s) continue;
        seen.push(k);
        const lift = Math.max(0, (hop.get(k) ?? 0) - f.dt / 0.55);
        hop.set(k, lift);
        const extra = still ? 0 : Math.sin(lift * Math.PI);
        // They come up from behind the hill.
        const deep = room.tall ? 0 : 130 * (1 - smooth(x, art.x - 200 * s, art.x + 60 * s));
        const y = floor + (34 + q.y + deep - extra * 60) * s;
        const step = q.limp > 0 ? 0 : twos(clock) * 9 + k * 2;
        sheep.draw(x, y, 236 * s, {
          tag: env.number(tag(k)), step, limp: q.limp, shorn: shorn.has(k),
          air: Math.max(smooth(q.air, 0, 0.35), extra * 0.7), r: q.air > 0 ? lerp(clamp(q.x / LEAP, -1, 1) * 0.3, 0.05, q.limp) : 0, z: 14 + q.air * 26 + extra * 16,
        });
      }
      drawGate(gate, floor + 58 * s, s, false);
      if (!room.tall) paper.put(near, art.x, floor, { c: INK.night, z: 22, s, shade: 0.7 });
      // The first button is always the sheep nearest to the gate, so nobody at a keyboard loses it when one walks off.
      if (turn.now)
        seen.map((k) => ({ k, ...at(k) })).filter(({ x }) => gate + x * s > art.x - 40 * s && gate + x * s < hw - 40 * s).sort((a, b) => Math.abs(a.x) - Math.abs(b.x)).forEach(({ k, x, y }, i) => {
          const [sx, sy] = [gate + x * s, floor + (y - 90) * s];
          stage.spot(`dreams-sheep${i}`, fill(env.say.dreamsSheep, { n: env.number(tag(k)) }), sx, sy + low, 210 * s, 180 * s, touch.key(() => shear(k, sx, sy, s)));
        });
      for (const w of wool) {
        w.t += f.dt / (still ? 0.01 : 3.4);
        const p = clamp(w.t);
        sheep.puff(w.x + Math.sin(p * 5) * 40 * s + p * 60 * s, w.y - glide(p * 0.7) * 620 * s - p * 120 * s, 200 * w.s * lerp(1, 0.8, p), Math.sin(p * 4) * 0.2, 40, 1 - smooth(p, 0.75, 1));
      }
      while (wool[0] && wool[0].t >= 1) wool.shift();
      paper.pop();

      const count = score(jumps());
      if (count !== shown) {
        const passed = Math.floor(jumps() + 1e-6);
        if (!Number.isNaN(shown) && turn.now && passed !== jumped) sound.hit('tap');
        jumped = passed;
        if (Number.isNaN(shown) || flip > 0.5) flip = 0;
        shown = count;
      }
      flip = Math.min(1, flip + f.dt / 0.5);
      const land = settle(flip);
      const text = env.number(count);
      const size = Math.min(156, 254 / wide(text, false));
      const there = 1 - smooth(low / hh);
      const lifted = label ? 16 : 0;
      stage.write(text, moon.x, moon.y + (size * 0.35 - lifted) * m, size * m, { c: INK.night, z: 7 + (1 - land) * 40, on: 4, a: there }, { align: 'middle', cut: count % 3 });
    },

    /** What is being counted, on a ribbon across the moon. */
    ribbon: ({ hh }: Room, moon: Place, low: number): void => {
      const a = 1 - smooth(low / hh);
      if (!label || a <= 0) return;
      const s = moon.s / 1.5;
      paper.push(moon.x, moon.y + 104 * s, -0.045, s);
      paper.rect(0, 0, label.w + 52, 62, { c: INK.straw, z: 30, on: 14, off: 3, seed: 4, a });
      set(stage, label, 0, 0, { c: INK.aubergine, z: 31, on: 30, a });
      paper.pop();
    },

    buttons: (room: Room, touch: Touch): void => {
      const { cabinet: c } = layout(room);
      stage.spot('dreams-clerk', env.say.dreamsAwake, c.x, c.y, 290 * c.s, cabinet.h * c.s, touch.key(() => { restart = true; }));
    },

    tap: (room: Room, x: number, y: number): boolean => {
      const { s } = room;
      const { floor, gate, cabinet: c } = layout(room);
      if (Math.abs(x - c.x) < 160 * c.s && Math.abs(y - c.y) < (cabinet.h / 2 + 90) * c.s) {
        restart = true;
        return true;
      }
      for (const k of seen) {
        const q = at(k);
        const [sx, sy] = [gate + q.x * s, floor + (q.y - 86) * s];
        if (Math.hypot((x - sx) / 140, (y - sy) / 112) < s) {
          shear(k, sx, sy, s);
          return true;
        }
      }
      // Those on the hill only jump for joy.
      let near = 46 * s;
      let who = -1;
      places.forEach(([px, deep], i) => {
        const d = Math.hypot(room.cx + px * s - x, floor + (skyline(px) * (1 - deep * 0.66) - 14) * s - y);
        if (walk[i] === 1 && d < near) [near, who] = [d, i];
      });
      if (who < 0) return false;
      hopping[who] = 1;
      sound.hit('baa');
      return true;
    },
  };

  /** What sheep wear underneath. */
  function shear(k: number, x: number, y: number, s: number): void {
    hop.set(k, 1);
    sound.hit('baa');
    if (shorn.has(k)) return;
    shorn.add(k);
    sound.hit('flutter');
    wool.push({ x, y, t: 0, s });
  }

  function drawGate(x: number, y: number, s: number, back: boolean): void {
    paper.push(x, y, 0, s);
    const look: Look = { c: INK.lilac, z: 12 };
    if (back) {
      for (const [i, by] of [-150, -112, -74, -36].entries()) paper.rect(0, by, 176, 19, { ...look, c: i % 2 ? INK.lilac : INK.snow, z: 9, off: 3, seed: i });
      limb(paper, -80, -30, 80, -152, 17, { ...look, c: INK.pink, z: 10 });
      paper.rect(88, -86, 26, 210, { ...look, z: 11, off: 3, seed: 7 });
    } else paper.rect(-92, -104, 28, 236, { ...look, z: 30, off: 3, seed: 6 });
    paper.pop();
  }

  /** A signpost says how many each of them stands for. */
  function key({ art, hw, tall, s, cx }: Room, floor: number, gate: number): void {
    const text = `× ${env.number(each)}`;
    const long = wide(text) * 40;
    const from = tall ? -hw + 30 : art.x + 116 * s;
    const k = Math.min(s, (gate - 112 * s - from) / (long + 92));
    const x = from + ((long + 92) * k) / 2;
    paper.push(x, floor + skyline((x - cx) / s) * 0.42 * s, 0, k);
    paper.rect(0, 22, 14, 90, { c: INK.straw, z: 6, off: 1.5 });
    paper.rect(0, -30, long + 92, 62, { c: INK.straw, z: 9, off: 3, seed: 9 });
    sheep.far(-long / 2 - 2, -8, 48, 0, 10);
    stage.write(text, 34, -16, 40, { c: INK.aubergine, z: 10, on: 9 }, { align: 'middle', narrow: true });
    paper.pop();
  }
};
