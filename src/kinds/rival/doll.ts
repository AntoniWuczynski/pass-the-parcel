import { cut, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { wide } from '../../lettering.js';
import { type Point, clamp, follow, glide, hash, leave, lerp, mix3, wobble } from '../../math.js';
import type { Phrase } from '../../say.js';
import { DOLL, type Garment } from './costume.js';
import { type Act, type Company, type Crop, blink, button, keyed, landed, says, spare } from './parts.js';

/** The cat as a paper doll, everything it needs to pass for the donkey, and the donkey. */

interface Piece {
  readonly name: Garment;
  readonly label: Phrase;
  /** Where it belongs, in the doll's units. */
  readonly on: Point;
  /** Where it lies until then, in board units, for every crop that still shows where it belongs. */
  readonly lies: readonly Point[];
  readonly turn: number;
  /** What a hand can take hold of: middle and half size, in the doll's units, before it is turned. */
  readonly middle: Point;
  readonly half: Point;
  /** Little white tabs: middle of the fold and the way they stick out. */
  readonly tabs: readonly (readonly [number, number, number])[];
  x: number;
  y: number;
  r: number;
  fold: number;
  worn: boolean;
  due: number;
}

/** Seconds until the first piece goes on by itself, and from each to the next. */
const FIRST = 5.2;
const EVERY = 1.3;
/** From this near a piece finds its place. */
const SNAP = 170;

const CROPS = [[50, 0, 680, 790], [50, 78, 680, 480], [62, 112, 640, 226]] as const;
/** Beside the words the goose needs room of her own in the lowest of them. */
const BESIDE: readonly Crop[] = [CROPS[0], CROPS[1], [-30, 112, 732, 226]];
/** For each of them the donkey: the middle of its face, and its size. */
const DONKEYS = [[672, 414, 420], [672, 396, 400], [850, 241, 250]] as const;
/** And the goose: where she stands and how large she is. In a low room above the words she moves over if she can. */
const GEESE = [[212, 770, 138], [226, 596, 150], [14, 372, 124]] as const;
const LOW = 2;

export const dollAct = ({ stage, env, letters, cat, donkey, costume, rival, before }: Company): Act => {
  const { atlas, paper, sound, still } = stage;
  const poly = (list: string, res: number) => cut(atlas, [pts(list)], res);
  const tab = poly('-11,1 -8,-17 8,-18 11,1', 40);
  const base = poly('-134,20 -126,-6 -98,-20 -60,-27 58,-28 98,-21 128,-6 137,19', 200);
  const brace = poly('-17,-24 15,-25 44,50 -47,48', 90);
  const leaf = poly('-34,-262 34,-276 34,254 -34,262', 260);
  const measure = poly('-7,-100 7,-101 6,100 -6,99', 110);

  const piece = (name: Garment, label: Phrase, on: Point, lies: readonly Point[], turn: number, middle: Point, half: Point, tabs: Piece['tabs']): Piece =>
    ({ name, label, on, lies, turn, middle, half, tabs, x: lies[0]?.[0] ?? 0, y: lies[0]?.[1] ?? 0, r: turn, fold: 0, worn: still, due: 0 });
  const pieces: readonly Piece[] = [
    piece('tail', 'rivalTail', [-44, -128], [[70, 636]], -1.1, [-24, 56], [44, 84], [[0, -8, 0.1]]),
    piece('sign', 'rivalSign', [0, -200], [[116, 452], [134, 440]], -0.13, [0, -20], [66, 104], [[-54, -40, -1.5], [56, -36, 1.6], [-52, 44, -1.6], [56, 40, 1.55]]),
    piece('nose', 'rivalNose', [0, -338], [[606, 116], [600, 150], [560, 150]], 0.16, [0, 2], [78, 48], [[-72, -12, -1.4], [72, -12, 1.4]]),
    piece('ears', 'rivalEars', [0, -420], [[128, 176], [140, 226], [160, 268]], -0.2, [0, -46], [80, 90], [[-68, 24, -2.4], [69, 24, 2.4]]),
  ];
  /** In which order they go on, the most telling first. */
  const turnOf: Readonly<Record<Garment, number>> = { ears: 0, nose: 1, tail: 2, sign: 3 };
  const plate = rival ? { size: Math.min(30, 210 / wide(rival)), w: Math.min(210, 30 * wide(rival)) } : null;
  const spelt = Math.min(40, 72 / wide(env.say.rivalSpelt, false));
  let held: Piece | null = null;
  let grip: Point = [0, 0];
  let slip = still ? 1 : 0;
  let quiet = 0;
  let crop = 0;
  /** Half of what a finger covers, in the doll's units. */
  let finger = 0;
  let hurt = 0;
  const here = (): readonly Piece[] => pieces.filter((p) => p.lies[crop]);

  const wear = (p: Piece, on: boolean): void => {
    if (p.worn === on) return;
    p.worn = on;
    p.due = quiet + 6;
    sound.hit(on ? 'click' : 'flutter');
  };
  const at = (x: number, y: number): Piece | undefined =>
    [...here()].reverse().find((p) => {
      const [c, n] = [Math.cos(p.r), Math.sin(p.r)];
      const [dx, dy] = [(x - p.x) / DOLL.size, (y - p.y) / DOLL.size];
      return Math.abs(dx * c + dy * n - p.middle[0]) < Math.max(p.half[0], finger) && Math.abs(dy * c - dx * n - p.middle[1]) < Math.max(p.half[1], finger);
    });

  return {
    crops: () => (stage.tall ? CROPS : BESIDE),
    floor: 754,
    begin: () => {
      quiet = 0;
      for (const p of pieces) [p.worn, p.due] = [still, 0];
    },
    draw: ({ f, b, hand, come, go, now }) => {
      quiet += f.dt;
      hurt = Math.max(0, hurt - f.dt / 2.6);
      crop = b.crop;
      finger = 24 / (b.px * DOLL.size);
      const all = here();
      if (held && !hand.down) {
        const [tx, ty] = [DOLL.x + held.on[0] * DOLL.size, DOLL.y + held.on[1] * DOLL.size];
        wear(held, Math.hypot(held.x - tx, held.y - ty) < SNAP);
        held.due = quiet + 6;
        held = null;
      }
      const dressed = all.every((p) => p.worn);
      if (now && !held && !still) for (const p of all) if (!p.worn && quiet > Math.max(FIRST + turnOf[p.name] * EVERY, p.due)) wear(p, true);
      slip = follow(slip, dressed ? 1 : 0, dressed ? 1.5 : 9, still ? 9 : f.dt);

      const away = leave(clamp(go / 0.55)) * 900;
      const rise = (1 - landed(come, 5)) * 420;

      // The donkey has come to see for itself, from behind a screen.
      const worn = all.filter((p) => p.worn).length / all.length;
      const [dx0, dy0, tall] = DONKEYS[b.crop] ?? DONKEYS[0];
      const k = tall / 240;
      const aside = (1 - landed(come, 9)) * 330 + away;
      const face = Math.min(dx0, b.right - 78 * k * 0.8);
      donkey.draw(paper, face + 50 * k + aside + wobble(f.t * 0.5) * 3, dy0 + 193 * k, tall, f.t, { front: true, flip: true, ears: lerp(0.1, -0.95, Math.max(worn, hurt)), z: 5, lids: Math.max(blink(f.t, 0.9), hurt > 0.3 ? 0.6 : 0) });
      const screen = face + 36 * k;
      for (let i = 2; i >= 0; i--) paper.put(leaf, screen + 34 + i * 66 + aside, dy0 + 90, { c: i % 2 ? mix3(INK.petrol, INK.night, 0.25) : INK.petrol, c2: INK.bottle, pattern: 'scales', repeat: 34, z: 12 + (i % 2) * 2, mirror: i % 2 === 1 });
      if (now) {
        button(stage, b, 'rival-donkey', env.say.rivalDonkey, face - 6, dy0, 130 * k * 0.6, 120 * k, () => {
          hurt = 1;
          sound.hit('bray');
        });
        if (hurt > 0.1) says(stage, b, b.crop === LOW, env.say.rivalMe, face, dy0 - 70 * k, 190);
      }

      const e = glide(come / 0.8);
      const turn = before?.view === 'peek' ? 0 : (1 - e) * (Math.PI / 2);
      const looking = held ?? hand;
      const near = held !== null || hand.here;
      const dx = near ? clamp((looking.x - DOLL.x) / 260, -1, 1) : 0;
      const dy = near ? clamp((looking.y - 262) / 260, -1, 1) : 0;
      if ((e >= 1 || before?.view !== 'peek') && go < 0.42)
        cat.doll(paper, lerp(DOLL.x, 300, glide(go / 0.42)), DOLL.y, DOLL.size, f.t, dressed ? { innocent: 1, dx: 0.75, dy: -0.8 } : { dx, dy }, { turn: turn + glide(go / 0.42) * (Math.PI / 2) });
      paper.put(base, DOLL.x, DOLL.y + 16 + rise + away, { c: INK.white, z: 13, on: 6 });
      if (rival && plate) {
        paper.push(DOLL.x, DOLL.y + 30 + rise + away, 0.012);
        paper.rect(0, 0, plate.w + 44, 46, { c: INK.white, z: 18.5, on: 13, off: 3, seed: 3 });
        letters.write(rival, 0, plate.size * 0.36, plate.size, { c: INK.beetroot, z: 19.5, on: 18.5 }, 'middle');
        paper.pop();
      } else paper.put(brace, DOLL.x + 4, DOLL.y + 18 + rise + away, { c: INK.snow, z: 18, on: 8, rx: 0.25 });

      all.forEach((p, i) => {
        const n = turnOf[p.name];
        const [lx, ly] = p.lies[b.crop] ?? [0, 0];
        const lies: Point = [lx, ly - (ly < 200 ? spare(b) : 0)];
        const goal: Point = p === held ? [hand.x - grip[0], hand.y - grip[1]] : p.worn ? [DOLL.x + p.on[0] * DOLL.size, DOLL.y + p.on[1] * DOLL.size] : lies;
        const rate = still ? 1e3 : p === held ? 26 : p.worn ? 9 : 6;
        p.x = follow(p.x, goal[0], rate, f.dt);
        p.y = follow(p.y, goal[1], rate, f.dt);
        p.r = follow(p.r, p.worn && p !== held ? 0 : p.turn, rate * 0.6, f.dt);
        const far = clamp(Math.hypot(p.x - goal[0], p.y - goal[1]) / 200);
        p.fold = follow(p.fold, p.worn && p !== held && far < 0.1 ? 1 : 0, still ? 1e3 : 7, f.dt);
        const [hx, hy] = [p.x + (p.middle[0] * Math.cos(p.r) - p.middle[1] * Math.sin(p.r)) * DOLL.size, p.y + (p.middle[0] * Math.sin(p.r) + p.middle[1] * Math.cos(p.r)) * DOLL.size];
        const focus = now && keyed(stage, b, `rival-${p.name}`, env.say[p.label], hx, hy, p.half[0] * 2 * DOLL.size, p.half[1] * 2 * DOLL.size, () => wear(p, !p.worn));
        const hot = !held && !p.worn && (focus || (near && at(hand.x, hand.y) === p));
        const enter = (1 - landed(come, 6 + n * 1.5)) * 800;
        const drop = leave(clamp((go - n * 0.04) / 0.5));
        const z = p.worn && p !== held ? 17 + i * 2 + far * 40 : 7 + (p === held ? 44 : 0) + (hot ? 12 : 0);
        paper.push(p.x, p.y + enter + drop * 1100, p.r + (hot ? 0.05 : 0) + drop * (hash(i, 5) - 0.5) * 2, DOLL.size);
        for (const [tx, ty, tr] of p.tabs) paper.put(tab, tx, ty, { c: mix3(INK.white, INK.snow, p.fold), c2: INK.snow, z: z - 1, on: p.worn ? z - 3 : 2, r: tr, rx: p.fold * 2.7 });
        costume.draw(paper, p.name, z, f.t, slip);
        if (p.name === 'sign') stage.write(env.say.rivalSpelt, 10, 11, spelt, { c: INK.aubergine, z: z + 0.8, on: z }, { align: 'middle', cut: 1 });
        paper.pop();
      });

      // The goose does the alterations.
      const [place, gy, goose] = GEESE[b.crop] ?? GEESE[0];
      const gx = b.tall && b.crop === LOW ? clamp(b.left + 44, -90, place) : place;
      const up = (1 - landed(come, 8)) * 460 + away;
      stage.goose(gx, gy + up, goose, { pose: b.crop ? 'peek' : 'stand', flip: true, z: 22, on: 8 });
      paper.put(measure, gx + goose * 0.46, gy + up - goose * 1.22, { c: INK.straw, c2: INK.beetroot, pattern: 'ruled', repeat: 13, z: 30, on: 18, r: 0.12 + wobble(f.t * 0.8, 4) * 0.02, s: goose / 138 });
    },
    grab: (x, y) => {
      const p = at(x, y);
      if (!p) return false;
      held = p;
      grip = [x - p.x, y - p.y];
      sound.hit('tap');
      return true;
    },
    tap: (x, y) => {
      const p = at(x, y);
      if (!p) return false;
      held = null;
      wear(p, !p.worn);
      return true;
    },
  };
};
