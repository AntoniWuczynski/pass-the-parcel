import { HEX, INK } from '../../ink.js';
import { type Setting, fitted, print } from '../../lettering.js';
import { type Point, TAU, clamp, follow, hash, lerp, mix3, settle, smooth, span, wobble } from '../../math.js';
import type { Stage } from '../../types.js';
import { type Crew, type Now, touch, twos } from './house.js';

/** Terms and conditions. The door is on its chain, and the paper comes out through the gap. */

const SHEET = { x: 284, y: -208, w: 340, h: 556 } as const;
const TOP = -SHEET.h / 2;
/** The part of the sheet the terms are printed on, and the least there is between two of them. */
const TERMS = { y: TOP + 34, h: 382, w: SHEET.w - 46, gap: 14 } as const;
const CARD = { x: 46, y: TOP + 476 } as const;
/** One fold of the paper on the ground. */
const FOLD = { w: 148, h: 122 } as const;
const PERSON = 400;
const Q = PERSON / 260;
/** From the shoulder to the tip of the pen. */
const REACH = 192;
const SHARP = 3;
/** Seconds into the page. */
const FIRST = 1.3;
const MOST = 9;

/** All terms in the same size, one below the other, ruled off like in a contract. Each takes the lines it needs for the letters to be large. Only a word that is much too long is set smaller. */
const small = (stage: Stage, terms: readonly string[]): { readonly sheet: WebGLTexture; readonly ends: readonly number[] } => {
  let [size, high] = [60, Infinity];
  let set: readonly Setting[] = [];
  while (high > TERMS.h - TERMS.gap * terms.length) {
    size *= 0.96;
    set = terms.map((term) => fitted(term, TERMS.w, Infinity, size, { rows: 3, worth: 1 }));
    high = set.reduce((sum, { h }) => sum + h, 0);
  }
  const gap = Math.min((TERMS.h - high) / terms.length, 88);
  const top = TERMS.y + (TERMS.h - high - gap * terms.length) / 2;
  const ends = set.map((_, i) => top + set.slice(0, i + 1).reduce((sum, { h }) => sum + h + gap, 0));
  return {
    ends,
    sheet: stage.picture(SHEET.w * SHARP, SHEET.h * SHARP, (c) => {
      c.scale(SHARP, SHARP);
      c.translate(SHEET.w / 2, SHEET.h / 2);
      set.forEach((term, i) => {
        const end = ends[i] ?? 0;
        c.fillStyle = HEX.aubergine;
        print(c, term, 0, end - (term.h + gap) / 2);
        c.fillStyle = HEX.sky;
        c.fillRect(-TERMS.w / 2, end - 1.5, TERMS.w, 3);
      });
    }),
  };
};

interface Paperwork {
  /** Everything that lies or stands in front of the door. `on` is how far the page has come, `off` how far it has gone. */
  draw(now: Now, on: number, off: number, here: boolean): void;
  /** Whoever is behind the chain. */
  behind(now: Now, on: number, off: number): void;
  /** Whoever has just been let in, on the way past the open door. */
  entering(now: Now, off: number): void;
}

/** `until` says how long the donkey stays while the page is being turned. */
export const paperwork = ({ stage, env, p, person, donkey, limbs }: Crew, terms: readonly string[] | undefined, until: number): Paperwork => {
  const { paper, sound, still } = stage;
  const contract = terms && small(stage, terms);
  let clock = 0;
  let since = -99;
  let signed = 1;
  let lift = 0;

  /** Where the n-th signature goes, on the sheet: the first one on the dotted line, then one behind every term. */
  const place = (n: number): readonly [x: number, y: number, s: number] => {
    if (n === 0) return [CARD.x, CARD.y - 6, 0.98];
    if (contract) return [SHEET.w / 2 - 56, (contract.ends[(n - 1) % contract.ends.length] ?? 0) - 8, 0.5];
    return [n % 2 ? -72 : 74, CARD.y - 96 - Math.floor((n - 1) / 2) * 63, 0.62];
  };
  const last = contract ? contract.ends.length : MOST;

  const sign = (): void => {
    since = clock;
    signed = signed > last ? 1 : signed + 1;
    sound.hit('flutter');
  };

  return {
    behind: ({ f, bt, gap }, on, off) => {
      if (off > 0.4) return;
      const { pointer } = f;
      const to: Point = pointer.here ? [clamp(pointer.x / 300 - 0.7, -1, 1), clamp(pointer.y / 300, -0.6, 1)] : [hash(Math.floor(f.t * 0.45), 3) > 0.3 ? 0.5 : -0.8, 0.55];
      const blink = !still && hash(Math.floor(f.t * 1.6), 5) > 0.88;
      const suspicious = 0.42 + 0.1 * wobble(bt * 0.8);
      // They look round the edge of the door.
      limbs.eyes(paper, gap + 2 - (1 - settle(on)) * 170, -536, 23, { to, shut: blink || off > 0.1 ? 1 : suspicious, skin: INK.lilac, z: 4 });
    },
    entering: ({ f }, off) => {
      const x = lerp(340, -160, smooth(off, 0.24, 0.56));
      if (off > 0.24 && off < 0.56) person.draw(paper, x, -4, PERSON, f.t, { flip: true, coat: true, walk: still ? 0 : 1, z: 4 });
    },
    draw: ({ f, bt, edges, room, gap }, on, off, here) => {
      clock += f.dt;
      lift = follow(lift, here && touch(stage, 'sheet', env.say.doorSign, SHEET.x, SHEET.y, SHEET.w, SHEET.h, sign) ? 1 : 0, 10, f.dt);
      const fallen = smooth(off, 0, 0.32);
      const gone = span(off, 0.2, 1) ** 3 * 2400;
      const come = settle(span(on, 0.1, 0.85));
      const cx = SHEET.x - gone;
      const cy = lerp(SHEET.y, 100, fallen) - (1 - come) * 1100;
      const z = 27 + lift * 10 + (1 - come) * 160;

      // It goes on and on, out of the light and into the dark, where the words are.
      const folds = Math.ceil((cx - edges.left) / FOLD.w) + 1;
      for (let i = folds; i >= 0; i--) {
        const lay = settle(span(on, 0.5 + i * 0.02, 0.72 + i * 0.02));
        if (lay <= 0) continue;
        const odd = i % 2 === 1;
        const x = cx - 40 - (i + 0.5) * FOLD.w * lay;
        const lost = clamp((room.x - x) / 200 + 0.5, 0, 0.93) * (room.x > edges.left + 60 ? 1 : 0);
        const tint = (c: typeof INK.white): typeof INK.white => mix3(c, mix3(INK.aubergine, INK.beetroot, 0.35), lost);
        paper.rect(x, 104 + (odd ? 5 : -5), FOLD.h * 0.6, FOLD.w + 10, { c: tint(odd ? INK.snow : INK.white), c2: tint(INK.lilac), pattern: 'ruled', repeat: 17, z: odd ? 9 : 14, on: 5, r: TAU / 4 + (odd ? 0.1 : -0.08), off: 3, seed: i });
      }

      const act = still ? 99 : signed > 1 || since > clock - bt ? clock - since : bt - FIRST;
      const now = signed - 1;
      const written = smooth(act, 0.45, 1.05);

      paper.push(cx, cy, (1 - come) * 0.7 - 0.012 + fallen * (TAU / 4), 1 - fallen * 0.55);
      if (contract) paper.print(contract.sheet, 0, 0, SHEET.w, SHEET.h, { c: INK.white, z, on: 6, off: 5, seed: 21 });
      else paper.rect(0, 0, SHEET.w, SHEET.h, { c: INK.white, c2: INK.sky, pattern: 'ruled', repeat: 31, z, on: 6, off: 5, seed: 21 });
      paper.rect(CARD.x, CARD.y, 204, 96, { c: INK.straw, z: z + 0.6, on: z, off: 3 });
      paper.rect(CARD.x, CARD.y + 30, 172, 5, { c: INK.aubergine, z: z + 1, on: z + 0.6, off: 1 });
      if (come > 0.98) for (let i = 0; i <= now; i++) {
        const scribble = p.scribbles[i % p.scribbles.length];
        const [sx, sy, s] = place(i);
        const part = i < now ? 1 : written;
        if (!scribble || part <= 0) continue;
        if (part < 1) paper.clip(sx - 74 * s, sy - 60 * s, 148 * s * part, 100 * s);
        paper.put(scribble, sx, sy, { c: INK.beetroot, z: z + 1.2, on: z + 0.8, s });
        if (part < 1) paper.clip();
      }
      paper.pop();
      // Four fingers hold it from behind.
      if (off < 0.05) for (let i = 0; i < 4; i++) paper.rect(gap - 24 + i * 19, cy + TOP + 9 + (i % 3 ? 3 : 0), 16, 40, { c: INK.lilac, z: z + 4, on: z, off: 3, seed: i + 3 });

      const back = settle(span(on, 0.2, 0.9));
      const leaves = smooth(off, 0, 0.5);
      if (off < until) donkey.draw(paper, lerp(lerp(552, 866, back), 562, leaves), 46, 330, f.t, { flip: true, ears: lerp(-0.4, 0.7, smooth(bt, 0, 1)), nod: -0.06 + (still ? 0 : Math.sin(twos(f.t) * 0.8) * 0.03), pace: back < 1 && on < 1 ? 1 : 0, z: 22 });

      // Up to the sheet, a flourish, and back to read on.
      if (off >= 0.24) return;
      const near = smooth(act, 0, 0.4) * (1 - smooth(act, 1.2, 1.7));
      const [tx, ty, ts] = place(now);
      const feet = 58;
      const goal: Point = [cx + tx + lerp(-58, 60, written) * ts, cy + ty - 4 + (written > 0 && written < 1 ? Math.sin(act * 38) * 7 * ts : 0)];
      const down = goal[1] - (feet - 166 * Q);
      const reachable = clamp(down, -REACH * 0.94, REACH * 0.94);
      const ahead = Math.sqrt(REACH * REACH - reachable * reachable);
      const enter = 1 - settle(span(on, 0.15, 0.8));
      const x = lerp(594 + enter * 420 + (still ? 0 : wobble(f.t * 0.5, 2) * 4), goal[0] + ahead - 22 * Q, near) + (off > 0 ? -smooth(off, 0, 0.24) * 250 : 0);
      const y = feet + (down - reachable) * near - smooth(off, 0.05, 0.24) * 62;
      const arm = lerp(-0.72 + (still ? 0 : wobble(f.t * 0.7, 5) * 0.06), -Math.atan2(ahead, reachable), near);
      const moving = still ? 0 : Math.max(near * (1 - near) * 3.2, enter > 0.02 && enter < 1 ? 1 : 0, off > 0 ? 1 : 0);
      person.draw(paper, x, y, PERSON, f.t, { flip: true, coat: true, arm, far: 0.12, nod: lerp(0.1 + (still ? 0 : wobble(f.t * 0.4, 8) * 0.05), 0.02, near), walk: Math.min(1, moving), z: z + 10 });
      const [hx, hy] = [x + Q * (22 + Math.sin(arm) * 86), y + Q * (-166 + Math.cos(arm) * 86)];
      const tilt = lerp(-arm + 0.5, Math.atan2(hx - goal[0], goal[1] - hy), near);
      paper.put(p.pen, hx - Math.sin(tilt) * 14, hy + Math.cos(tilt) * 14, { c: INK.poppy, z: z + 17, on: z + 8, r: tilt, s: 0.92 });
    },
  };
};
