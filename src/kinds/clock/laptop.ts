import { type Outline, along, cut, disc, fringe } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { broken, fitted, set, sized, wide } from '../../lettering.js';
import { type Point, clamp, follow, hash, lerp, mix3, settle, smooth } from '../../math.js';
import type { Look } from '../../paper.js';
import type { Shape } from '../../sdf.js';
import type { Frame, Stage } from '../../types.js';

const EYES: readonly Point[] = [[-88, -30], [88, -30]];
/** Seconds it sleeps once a matchstick is gone. */
const NAP = 1.9;
/** The last part of that, in which the next match is put in. */
const HANDOVER = 0.36;
/** Its size in the units of the room. */
const SIZE = 0.92;
/** Where the goose has her feet. */
const GOOSE: Point = [128, -150];
/** How wide the words on the note may be, so that it ends before she begins. */
const NOTE = 230;

/** A laptop with its eyes held open by matchsticks. The goose sees to it that they stay in. */
export class Laptop {
  private readonly ball: Shape;
  private readonly iris: Shape;
  private readonly pupil: Shape;
  private readonly cloth: Shape;
  private readonly lidback: Shape;
  private readonly display: Shape;
  private readonly keys: Shape;
  private readonly flap: Shape;
  private readonly stick: Shape;
  private readonly head: Shape;
  private readonly vein: Shape;
  private readonly mouth: Shape;
  private readonly naps = new Float32Array(EYES.length);
  private readonly lifts = new Float32Array(EYES.length);

  constructor(private readonly stage: Stage, private readonly env: Env, private readonly label: string) {
    const { atlas } = stage;
    const curve = (d: string, seed: number, res = 150, step = 12): Shape => cut(atlas, along(d, step, 0.8, seed), res);
    const poly = (points: Outline, res = 80): Shape => cut(atlas, [points], res);
    this.ball = poly(disc(50, 15, 0.022, 14), 130);
    this.iris = poly(disc(24, 11, 0.04, 15), 60);
    this.pupil = poly(disc(12, 9, 0.05, 16), 40);
    const lace = Array.from({ length: 13 }, (_, i): Outline => [[(i - 6) * 40, -8], [(i - 6) * 40 + 9, 8], [(i - 6) * 40, 26], [(i - 6) * 40 - 9, 8]]);
    this.cloth = cut(atlas, [fringe(520, 116, 13, 38), ...lace], 340);
    this.lidback = poly([[-204, -144], [-192, -154], [193, -153], [205, -142], [203, 136], [-202, 138]], 160);
    this.display = poly([[-184, -133], [185, -134], [184, 116], [-183, 117]], 130);
    this.keys = poly([[-204, -4], [203, -5], [238, 50], [232, 62], [-233, 63], [-239, 51]], 160);
    this.flap = curve('M -57 0 C -58 -2 58 -3 57 0 C 60 34 50 72 30 92 C 14 104 -14 104 -30 92 C -50 72 -60 34 -57 0 Z', 17, 150, 11);
    this.stick = poly([[-4, -34], [4, -35], [5, 36], [-4, 36]], 60);
    this.head = curve('M -8 4 C -10 -14 8 -16 9 2 C 8 12 -6 12 -8 4 Z', 18, 34, 5);
    this.vein = poly([[0, 0], [9, -4], [13, 3], [22, -1], [15, 7], [8, 2]], 34);
    this.mouth = curve('M -34 6 C -20 -4 -8 8 4 -1 C 14 -8 22 4 34 -4 C 35 2 33 6 26 6 C 18 8 14 0 6 6 C -8 16 -18 4 -28 12 C -32 14 -35 10 -34 6 Z', 19, 70, 6);
  }

  /** How awake it is. */
  private glare(): number {
    const nap = Math.max(...this.naps);
    return 1 - 0.86 * smooth(nap, 0.1, 0.4) * (1 - smooth(nap, NAP - 0.6, NAP - 0.3));
  }

  /** `room` is where the bedroom stands and how big it is. */
  draw(f: Frame, later: number, room: { readonly x: number; readonly y: number; readonly s: number }, live: boolean): void {
    const { stage } = this;
    const { paper, tall } = stage;
    const up = settle(smooth(later, 0.12, 1));
    this.naps.forEach((v, i) => { this.naps[i] = Math.max(0, v - f.dt); });
    const twitch = Math.floor(f.t * 12);
    const awake = this.glare();
    const at = { x: tall ? -218 : -212, y: 66 + (1 - up) * 640 };
    paper.push(room.x, room.y, 0, room.s);
    paper.push(at.x, at.y, 0, SIZE);
    // The bedside table and its best cloth. On a phone the words lie on it.
    paper.rect(0, 184 + 1000, tall ? 2600 : 460, 2000, { c: mix3(INK.night, INK.beetroot, 0.42), z: 12, off: 3, seed: 21 });
    paper.rect(0, 184, tall ? 2600 : 500, 34, { c: mix3(INK.night, INK.poppy, 0.5), z: 14, on: 9, off: 3, seed: 22 });
    paper.put(this.cloth, 0, 212, { c: mix3(INK.night, INK.sky, 0.66), z: 15, on: 13, s: 0.93 });

    this.goose(f, awake, later, (-104 + smooth(later) * 32 - at.y) / SIZE);
    paper.put(this.lidback, 0, 0, { c: INK.aubergine, z: 15, on: 5 });
    paper.put(this.display, 0, 0, { c: mix3(INK.night, INK.cornflower, 0.25 + 0.75 * awake), z: 15.5, on: 15 });
    paper.put(this.keys, 0, 134, { c: mix3(INK.night, INK.lilac, 0.35 + 0.35 * awake), z: 18, on: 14 });
    for (let row = 0; row < 3; row++)
      for (let key = 0; key < 11; key++) {
        const wide = 32 + row * 1.8;
        paper.rect((key - 5) * (wide + 3), 144 + row * 12, wide, 7.5, { c: INK.aubergine, z: 18.4, on: 18, off: 0.8, seed: row * 11 + key });
      }

    const px = ((f.pointer.x - room.x) / room.s - at.x) / SIZE;
    const py = ((f.pointer.y - room.y) / room.s - at.y) / SIZE;
    EYES.forEach(([cx, cy], i) => {
      const left = this.naps[i] ?? 0;
      const other = this.naps[1 - i] ?? 0;
      const m = i ? 1 : -1;
      const gone = NAP - left;
      const since = NAP - other;
      const shut = left > 0 ? smooth(gone, 0.08, 0.34) * (1 - smooth(gone, NAP - 0.28, NAP - 0.04)) : other > 0 ? 0.94 * smooth(since, 0.4, 0.62) * (1 - smooth(since, NAP - 0.2, NAP)) : 0;
      const strain = awake > 0.9 && !stage.still ? (hash(twitch, i + 60) - 0.5) * 0.035 : 0;
      paper.put(this.ball, cx, cy, { c: INK.white, z: 16, on: 15.5, s: 1.36, mirror: i === 1 });
      for (const [vx, vy, r] of [[-60, 6, 0.2], [-50, 30, -0.4], [58, 16, 2.9], [46, 40, 3.6]] as const) paper.put(this.vein, cx + vx, cy + vy, { c: INK.poppy, z: 16.3, on: 16, r, s: 1.1 });
      let [gx, gy] = [Math.sin(f.t * 0.6) * 0.5, 0.35];
      if (f.pointer.here) {
        const far = Math.max(Math.hypot(px - cx, py - cy), 60);
        [gx, gy] = [(px - cx) / far, (py - cy) / far];
      }
      paper.put(this.iris, cx + gx * 22, cy + 14 + gy * 19, { c: INK.leaf, z: 16.8, on: 16, s: 1.25 });
      paper.put(this.pupil, cx + gx * 26, cy + 14 + gy * 23, { c: INK.night, z: 17.2, on: 16.8, s: 1.1 });
      // The lid is a flap hinged at the top. The match holds its edge up.
      paper.put(this.flap, cx, cy - 70, { c: mix3(INK.night, INK.lilac, 0.4 + 0.6 * awake), z: 18, on: 16, rx: lerp(1.12, 0, shut) + strain, s: 1.38 });
      const mx = cx + m * 34;
      const my = cy + 18;
      const hot = live && this.spot(i, room.x + (at.x + cx * SIZE) * room.s, room.y + (at.y + (cy + 2) * SIZE) * room.s, room.s);
      const lift = follow(this.lifts[i] ?? 0, hot ? 1 : 0, 12, f.dt);
      this.lifts[i] = lift;
      const fly = clamp(gone / 0.7);
      if (left > 0 && fly < 1) this.match(mx + m * fly * 170, my - Math.sin(fly * Math.PI * 0.8) * 120 + fly * fly * 240, m * fly * 7, 46);
      // The next one comes straight out of the goose.
      const back = left > 0 ? smooth(HANDOVER - left, 0, HANDOVER) : 1;
      const [bx, by, br] = this.beak(GOOSE[1]);
      if (back > 0) this.match(lerp(bx, mx, back), lerp(by, my, back), lerp(br, (other > 0 ? m * 0.7 * shut : m * -0.05) + lift * m * 0.12, back), 20 + lift * 10 + (1 - back) * 30);
    });
    paper.put(this.mouth, 0, 92, { c: INK.night, z: 16, on: 15.5, s: 1.25 });
    if (this.label) this.note(room.s);
    paper.pop();
    paper.pop();
  }

  /** She stands on the lid with the next match ready. Before the laptop came she was asleep on the bed, `y` is where that takes her. */
  private goose(f: Frame, awake: number, later: number, y: number): void {
    const { stage } = this;
    const nod = stage.still ? 0 : (1 - awake) * Math.sin(f.t * 9) * 3;
    stage.goose(GOOSE[0], y + nod, 150, { z: 14 });
    const nap = Math.max(...this.naps);
    if (nap <= 0 || nap > HANDOVER) this.match(...this.beak(y + nod), 16, smooth(later, 0.5, 0.8));
  }

  private beak(y: number): readonly [x: number, y: number, r: number] {
    return [GOOSE[0] - 73, y - 129, 1.4];
  }

  /** A sticky note on the corner of the lid. */
  private note(s: number): void {
    const { stage, label } = this;
    const { paper, view } = stage;
    const pixel = 1 / (view.k * s * SIZE);
    const [least, most] = [Math.max(18, 11 * pixel), Math.max(30, 13.5 * pixel)];
    // Two lines at the most, or it hangs over the clock, and no wider than it takes. If it takes more than there is next to the goose, the words are cut.
    const [square, wider] = [NOTE * 0.65, NOTE].map((room) => fitted(label, room, Infinity, most, { rows: 2, worth: 1 }));
    const best = square?.size === most ? square : wider;
    const words = best && best.size >= least ? best : sized(broken(label, (line) => wide(line) * least <= NOTE), least);
    const [w, h] = [words.w + 34, words.h + 30];
    paper.push(-190 + w / 2, -150 - h * 0.3, -0.05);
    paper.rect(0, 0, w, h, { c: INK.straw, z: 20, on: 16, off: 2, seed: 31 });
    set(stage, words, 0, 0, { c: INK.aubergine, z: 20.4, on: 20 });
    paper.pop();
  }

  /** The whole eye with its lid, and not only the match. */
  private spot(i: number, x: number, y: number, s: number): boolean {
    return this.stage.spot(`match${i}`, this.env.say.clockMatch, x, y, 152 * s, 134 * s, () => {
      if (Math.max(...this.naps) > 0) return;
      this.naps[i] = NAP;
      this.stage.sound.hit('click');
    });
  }

  private match(x: number, y: number, r: number, z: number, a = 1): void {
    const { paper } = this.stage;
    const look: Look = { z, on: 16, a };
    paper.push(x, y, r);
    paper.put(this.stick, 0, 0, { ...look, c: INK.straw, s: 1.24 });
    paper.put(this.head, 0, -46, { ...look, z: z + 0.5, on: z, c: INK.poppy, s: 1.4 });
    paper.pop();
  }
}
