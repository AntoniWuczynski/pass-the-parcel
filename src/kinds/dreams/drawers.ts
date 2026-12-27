import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { TAU, clamp, follow, glide, hash, leave, lerp, settle, smooth } from '../../math.js';
import type { Frame, Stage } from '../../types.js';
import { Bed } from './bed.js';
import type { Cabinet, Drawer, Pose } from './cabinet.js';
import { type Place, type Room, type Touch, type Turn, twos, within } from './common.js';
import type { Flock, Goal } from './moths.js';
import { type Printed, sheet } from './print.js';

/** The first picture: a filing cabinet asleep in a bed, moths on their way from its top drawer to the moon, and notes for whoever pulls the others. */

/** Moths that come out of a drawer with nothing in it. */
const DUST = 9;
/** Four of them hold a note up to be read. */
const HANDS = 4;
const NOTHING = -1;
/** How large the notes are written, and how many CSS pixels that has to be for a note to stay beside the bed. */
const HAND = 34;
const READABLE = 14;
/** Out of an empty drawer, and in no hurry. */
const LOITER = -2;

export const openNight = (stage: Stage, env: Env, cabinet: Cabinet, flock: Flock, drawers: readonly Drawer[]) => {
  const { atlas, paper, sound, still } = stage;
  const bed = new Bed(atlas, cabinet.h / 2, cabinet.waist);
  const notes = drawers.map(({ label, note = '', n }): Printed | null => (note || n ? sheet(stage, note, { w: 460, margin: 42, size: HAND, head: label, tail: n && n > 1 ? `× ${env.number(n)}` : '' }) : null));

  /** How far each drawer is out. */
  const out = new Float32Array(drawers.length);
  /** The drawer somebody has opened, and the one whose note is in the air. */
  let opened = NOTHING;
  let shown = NOTHING;
  /** 0 is in its drawer, 1 is in front of the moon. */
  let read = 0;
  /** The drawer being dragged, where that began, and how far it was out then. */
  let held = NOTHING;
  let from = 0;
  let base = 0;
  let over = NOTHING;
  let awake = 0;
  let side = 1;
  let turning = 1;
  let company = 0;
  let rest = 0;
  let restX = 0;
  let restY = 0;
  let at: Place = { x: 0, y: 0, s: 1 };
  let moonSide: -1 | 1 = -1;
  let lean = -0.07;
  /** What each moth has to carry: a corner of the note, a copy of it, or nothing. */
  const job = new Int8Array(flock.many).fill(NOTHING);
  /** How far along the way to the moon each one is. */
  const along = new Float32Array(flock.many);

  /** `side` is where the moon is, -1 on the left of the bed and 1 on the right. */
  const layout = ({ art, safe, hw, hh, tall, s, cx }: Room): { readonly bed: Place; readonly moon: Place; readonly side: -1 | 1 } => {
    const { k } = stage.view;
    const above = cabinet.h / 2 + 150;
    if (tall) {
      const high = art.y + art.h - safe.y;
      const size = Math.min(0.9 * s, high / (above + bed.foot));
      // The moths need some room above it, and there is more of that when the page has few words.
      const sky = clamp((high - (above + bed.foot) * size) / s, 0, 130);
      return {
        side: -1,
        bed: { x: Math.max(cx + 76 * s, Math.min(cx + 130 * s, art.x + art.w - 282 * size)), y: art.y + art.h - bed.foot * size, s: size },
        moon: { x: cx - Math.max(160 * s, Math.min(300 * s, art.w / 2 - 230 * s)), y: safe.y + (212 + sky) * s, s: 1.46 * s },
      };
    }
    // Keeps the drawers above the page's own buttons.
    const low = drawers.length ? (stage.edge + stage.bit * 1.22 + 28) / k : 0;
    const size = Math.min(0.814 * s, (2 * hh - 56 - low) / (above + (drawers.length ? cabinet.waist : 0)));
    const y = Math.min(hh - 264 * s, drawers.length ? hh - low - cabinet.waist * size : hh);
    const free = 262 * size;
    const x = Math.max(Math.min(cx + 48 * s, hw - (stage.width < 760 ? 268 : 300) / k - 60 * s), art.x + free + 24 * s);
    // It hangs wherever there is more room.
    const side = hw - x - free > x - free - art.x + 40 * s ? 1 : -1;
    const moon = side > 0 ? { x: (x + free + hw) / 2, y: safe.y + Math.min(safe.h * 0.42, 235 * s) } : { x: Math.max(x - 262 * s, art.x + 130 * s), y: -hh + 216 * s };
    return { side, bed: { x, y, s: size }, moon: { ...moon, s: 1.46 * s } };
  };

  /** Somewhere on the cabinet, in scene units. */
  const on = (y: number, x = 0): readonly [number, number] => {
    const [c, s] = [Math.cos(lean) * at.s, Math.sin(lean) * at.s];
    return [at.x + x * c - y * s, at.y + x * s + y * c];
  };

  const turnOver = (): void => {
    if (turning < 1) return;
    opened = NOTHING;
    turning = 0;
    side = -side;
    sound.hit('drop');
  };

  /** Pulls one drawer out and pushes the last one back in. */
  const pull = (i: number): void => {
    opened = opened === i || turning < 1 ? NOTHING : i;
    sound.hit('drop');
    if (opened < 0) return;
    sound.hit('flutter');
    shown = i;
    read = 0;
    const copies = notes[i] ? drawers[i]?.n ?? 1 : 0;
    job.fill(NOTHING);
    // Those farthest on their way are behind the moon, so nobody sees them go.
    Array.from(along.keys()).sort((a, b) => (along[b] ?? 0) - (along[a] ?? 0)).slice(0, copies ? HANDS + copies - 1 : DUST).forEach((m, k) => {
      job[m] = copies ? k : LOITER;
      const [x, y] = on(cabinet.middle(i) - cabinet.high(i) * 0.4, (hash(m, 30) - 0.5) * 190);
      if (!still) flock.drop(m, x, y, 16 * at.s);
    });
  };

  let card: (Place & { readonly r: number; readonly note: Printed }) | null = null;
  const onNote = (x: number, y: number): boolean => card !== null && read > 0.5 && Math.abs(x - card.x) < (card.note.w / 2) * card.s && Math.abs(y - card.y) < (card.note.h / 2) * card.s;
  const drawerAt = (x: number, y: number): number => (turning < 1 || onNote(x, y) ? NOTHING : cabinet.drawerAt(at, lean, x, y, (i) => out[i] ?? 0));

  /** Copies of a note go up on both sides of the bed, and meet over the nightcap if there are very many. */
  const procession = (k: number): readonly [number, number] => {
    const each = Math.ceil(((drawers[shown]?.n ?? 1) - 1) / 2);
    const [side, nth, wide, top] = [k % 2 ? 1 : -1, Math.floor(k / 2), 208, 40 - cabinet.h / 2 - 70];
    const y = cabinet.middle(shown);
    const round = 300;
    const far = 24 + nth * Math.min(88, (y - top + round) / each);
    if (far < y - top) return on(y - far, side * (wide + (nth % 2 ? -16 : 16)));
    const a = ((far - y + top) / round) * Math.PI * 0.5;
    return on(top - Math.sin(a) * 150, side * Math.cos(a) * wide);
  };

  /** The note: in its drawer, on its way up, or in front of the moon. It leaves the other drawers in reach if it can be read beside the bed. */
  const lift = ({ safe, tall, s }: Room, moon: Place): typeof card => {
    const note = notes[shown];
    if (!note || read < 0.01) return null;
    const fit = (w: number, most: number): number => Math.min(most, (w - 40) / note.w, (safe.h - 30) / note.h);
    const edge = at.x + moonSide * 290 * at.s;
    const free = moonSide < 0 ? edge - safe.x : safe.x + safe.w - edge;
    const beside = fit(free, 1.2) * HAND * stage.view.k > READABLE;
    const size = beside ? fit(free, 1.2) : fit(safe.w, tall ? 1.2 : 0.98 * s);
    const [left, wide] = beside ? [moonSide < 0 ? safe.x : edge, free] : [safe.x, safe.w];
    const [ox, oy] = on(cabinet.middle(shown) - cabinet.high(shown) * 0.35);
    const p = glide(read);
    return {
      note,
      x: lerp(ox, within(moon.x, note.w * size + 40, left, wide), p),
      y: lerp(oy, within(moon.y, note.h * size + 30, safe.y, safe.h), p),
      s: size * lerp(0.12, 1, p),
      r: lerp(0.5, -0.035, p),
    };
  };

  return {
    layout,

    /** What is being pulled, who is watching, and where the bed stands. */
    think: (f: Frame, room: Room, moon: Place, turn: Turn): void => {
      const p = f.pointer;
      ({ bed: at, side: moonSide } = layout(room));
      turning = still ? 1 : Math.min(1, turning + f.dt / 1.1);
      const roll = glide(turning);
      lean = -0.07 + 0.07 * (roll < 0.5 ? -side : side) * Math.abs(roll * 2 - 1);
      if (!turn.now) opened = held = NOTHING;
      if (held >= 0) {
        const far = clamp(base + (p.y - from) / (90 * at.s));
        if (p.down) out[held] = far;
        else {
          if (far > 0.45 !== (opened === held)) pull(held);
          held = NOTHING;
        }
      }
      out.forEach((far, i) => {
        if (i === held) return;
        // They breathe one after the other, from the mouth down.
        const sigh = still ? 0.12 : 0.17 * (0.5 + 0.5 * Math.sin(twos(f.t) * 1.25 - 0.9 - i * 0.55)) ** 2;
        out[i] = follow(far, i === opened ? 1 : Math.max(sigh, i === over ? 0.42 : 0) * smooth(turning, 0.8, 1), still ? 1e3 : 9, f.dt);
      });
      const up = opened >= 0 && opened === shown;
      read = still ? (up ? 1 : 0) : clamp(read + f.dt / (up ? 1.25 : -0.45));
      if (read === 0 && !up) job.fill(NOTHING);
      card = lift(room, moon);
      awake = follow(awake, up ? 1 : over >= 0 ? 0.7 : 0, still ? 1e3 : 8, f.dt);

      // Whoever keeps still for a while is taken for a lamp.
      if (Math.hypot(p.x - restX, p.y - restY) > 5 || !p.here) [rest, restX, restY] = [0, p.x, p.y];
      else rest += f.dt;
      const { safe } = room;
      const inside = p.x > safe.x && p.x < safe.x + safe.w && p.y > safe.y && p.y < safe.y + safe.h;
      const calling = turn.now && inside && opened < 0 && over < 0 && rest > (p.down ? 0.7 : 2);
      company = follow(company, calling ? 1 : 0, calling ? 3 : 9, f.dt);
    },

    /** How many have come to the finger, 0 to 1. */
    company: (): number => company,

    /** Out of the drawer, round over the top of the moon, across its face, and away behind it. */
    goal: (i: number, to: Goal, f: Frame, { s, hw, tall, safe }: Room, moon: Place): void => {
      const { many } = flock;
      const [mouthX, mouthY] = on(cabinet.middle(NOTHING) - 8, -26);
      const reach = Math.hypot(mouthX - moon.x, mouthY - moon.y);
      const start = Math.atan2(mouthY - moon.y, mouthX - moon.x);
      const flown = still ? 0 : f.t * 0.013 - (1 - settle((f.t - 0.4) / 2.6)) * ((i + 0.5) / many);
      const q = (i + 0.5) / many + flown;
      const u = (q - Math.floor(q)) ** 1.65;
      const disc = moon.s * 100;
      const far = disc * 0.7 + (reach - disc * 0.7) * (1 - u) ** 2.1 + (hash(i, 3) - 0.5) * 104 * s * smooth(u, 0, 0.12);
      const a = start + moonSide * u * TAU * 1.42 + (hash(i, 2) - 0.5) * 0.12;
      // Behind the moon there may be less room than they would like.
      const wide = disc * 0.7 + (reach - disc * 0.7) * 0.42;
      const narrow = Math.cos(a) * moonSide > 0 ? Math.min(1, (hw - moonSide * moon.x - 100 * s) / wide) : 1;
      to.x = moon.x + Math.cos(a) * far * narrow;
      const squeezed = tall || moonSide > 0;
      to.y = moon.y + Math.sin(a) * far * lerp(1, squeezed ? 0.62 : 0.74, smooth(u, 0.05, 0.3));
      // Where there are buttons above them they crowd together below those.
      const crowd = 80 * s;
      const under = to.y - safe.y - 24 * s - crowd;
      if (squeezed && under < 0) to.y += crowd * Math.exp(under / crowd) - crowd - under;
      to.r = a - Math.PI * (moonSide > 0 ? 0.14 : 0.86) + (hash(i, 6) - 0.5) * 0.9;
      to.size = lerp(0.3, 1, smooth(u, 0, 0.1)) * (hash(i, 9) > 0.87 ? 104 : lerp(42, 72, hash(i, 10))) * s;
      to.depth = u > 0.7 ? 'behind' : 'before';
      to.rate = f.t < 4 ? 9 : 0;
      if (u < (along[i] ?? 0) - 0.5) flock.drop(i, to.x, to.y, to.size);
      along[i] = u;
      const task = job[i] ?? NOTHING;
      if (task >= 0 && task < HANDS && card) {
        const [cx, cy] = [(task % 2 ? 0.47 : -0.47) * card.note.w * card.s, (task > 1 ? 0.46 : -0.46) * card.note.h * card.s];
        const [c, sin] = [Math.cos(card.r), Math.sin(card.r)];
        to.x = card.x + cx * c - cy * sin;
        to.y = card.y + cx * sin + cy * c;
        to.r = (task % 2 ? 1 : -1) * (task > 1 ? 2.2 : 0.7);
        to.size = lerp(26, 84, read) * s;
        to.depth = 'above';
        to.rate = 40;
      } else if (task >= HANDS) {
        [to.x, to.y] = procession(task - HANDS);
        to.y += Math.sin(twos(f.t) * 2.2 + i) * 5 * at.s;
        to.r = Math.sin(i * 2.4) * 0.4;
        to.size = lerp(78, 50, smooth(drawers[shown]?.n ?? 1, 9, 40)) * at.s;
        to.depth = 'before';
        to.rate = 2.4 + hash(i, 12) * 2;
      } else if (task === LOITER) to.rate = 0.9 + hash(i, 12) * 0.5;
      if (company > 0.01) {
        const ring = i * 2.39996;
        const away = (50 + Math.sqrt(i) * 19) * s;
        const own = clamp(company * 1.5 - hash(i, 11) * 0.5);
        to.x = lerp(to.x, restX + Math.cos(ring) * away, own);
        to.y = lerp(to.y, restY + Math.sin(ring) * away, own);
        to.r = lerp(to.r, ring - TAU / 4, own);
        to.size = lerp(to.size, 38 * s, own);
        to.calm = own;
      }
    },

    /** How the cabinet lies in the bed. */
    pose: (f: Frame): Pose & { readonly at: Place; readonly lean: number; readonly yaw: number } => {
      const roll = glide(turning);
      return {
        at, lean,
        yaw: (roll < 0.5 ? roll : roll - 1) * Math.PI * 0.94 * side,
        side: roll < 0.5 ? -side : side,
        snore: still ? 0.5 : (0.5 + 0.5 * Math.sin(twos(f.t) * 1.25)) ** 1.6,
        open: still ? 1 : f.beat < 0 ? 0 : settle(f.t / 0.7),
        out: (i) => out[i] ?? 0,
        // One eye opens, and it looks at whoever is rummaging.
        lids: [1 - awake * 0.94, 1 - awake * 0.08],
        look: opened >= 0 ? [moonSide, 0.5] : [0, 1],
      };
    },

    under: ({ hh }: Room, { gone }: Turn): void => {
      if (gone >= 1) return;
      paper.push(at.x, at.y + leave(gone) * hh * 1.8, -0.07, at.s);
      bed.under(paper);
      paper.pop();
    },

    covers: (f: Frame, { hh }: Room, { gone }: Turn): void => {
      if (gone >= 1) return;
      const breath = still ? 0.5 : (0.5 + 0.5 * Math.sin(twos(f.t) * 1.25)) ** 1.6;
      paper.push(at.x, at.y + leave(gone) * hh * 1.8, -0.07, at.s * (1 + Math.sin(glide(turning) * Math.PI) * 0.05));
      bed.over(paper, breath);
      if (gone === 0) stage.goose(-254, cabinet.waist + 106 - breath * 3, 236, { pose: 'sleep', z: 34, on: 24, r: 0.05 });
      paper.pop();
    },

    /** The note itself. */
    note: (): void => {
      if (!card) return;
      paper.push(card.x, card.y, card.r, card.s);
      paper.print(card.note.texture, 0, 0, card.note.w, card.note.h, { c: INK.white, z: 44 * read, off: 4, seed: shown });
      paper.pop();
    },

    /** One more copy of the note, with a moth to carry it. */
    carry: (i: number, x: number, y: number, size: number): void => {
      const note = notes[shown];
      if ((job[i] ?? NOTHING) < HANDS || !note || read < 0.05) return;
      const k = (size * 1.6 * smooth(read, 0, 0.3)) / note.w;
      paper.push(x, y + size * 0.26 + note.h * k * 0.5, Math.sin(i) * 0.16, k);
      paper.print(note.texture, 0, 0, note.w, note.h, { c: INK.white, z: 30, off: 6, seed: i });
      paper.pop();
    },

    buttons: (f: Frame, touch: Touch): void => {
      const p = f.pointer;
      over = p.here && held < 0 ? drawerAt(p.x, p.y) : NOTHING;
      const [fx, fy] = on(-cabinet.h / 2 + 130);
      stage.spot('dreams-bed', env.say.dreamsAsleep, fx, fy, 270 * at.s, 330 * at.s, touch.key(turnOver));
      drawers.forEach(({ label, note = '' }, i) => {
        const [x, y] = on(cabinet.middle(i));
        const hot = stage.spot(`dreams-drawer${i}`, note ? `${label}: ${note}` : label, x, y, 250 * at.s, cabinet.high(i) * at.s, touch.key(() => pull(i)));
        if (hot && !p.here) over = i;
      });
    },

    grab: (x: number, y: number): boolean => {
      held = drawerAt(x, y);
      if (held < 0) return false;
      [from, base] = [y, out[held] ?? 0];
      return true;
    },

    tap: (x: number, y: number): boolean => {
      const i = drawerAt(x, y);
      held = NOTHING;
      if (i >= 0) pull(i);
      else if (!onNote(x, y) && Math.abs(x - at.x) < 200 * at.s && y > at.y - (cabinet.h / 2 + 130) * at.s) turnOver();
      else if (opened >= 0) opened = NOTHING;
      else return false;
      return true;
    },
  };
};
