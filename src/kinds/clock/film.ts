import { type Outline, cut, disc } from '../../cut.js';
import { INK, type InkName } from '../../ink.js';
import { type Point, type RGB, clamp, lerp, mix3, smooth, wobble } from '../../math.js';
import type { Shape } from '../../sdf.js';
import { type Thing, Things } from '../../things/things.js';
import type { Stage } from '../../types.js';

/** The film that runs out of the phone, over the blanket and across the floor. In the units of the room. */

const REELS: readonly InkName[] = ['straw', 'sky', 'pink', 'mint', 'marigold', 'lilac', 'white', 'tissue'];
/** Out of the phone, over the blanket, off the bed and away across the floor. */
const RUNNING: readonly Point[] = [[-452, -196], [-405, -150], [-360, -112], [-300, -112], [-240, -96], [-178, -152], [-122, -84], [-136, 40], [-186, 160], [-214, 280], [-300, 346], [-440, 372], [-520, 420], [-420, 470], [-230, 446], [-60, 402], [110, 396], [300, 432], [520, 470], [780, 462], [1100, 440]];
const SLACK: readonly Point[] = [[-418, -96], [-380, -84], [-346, -76], [-300, -96], [-240, -74], [-178, -146], [-126, -60], [-122, 60], [-168, 180], [-240, 272], [-350, 322], [-470, 352], [-540, 408], [-430, 452], [-240, 440], [-70, 420], [110, 408], [300, 446], [520, 474], [780, 468], [1100, 452]];
/** On a phone there is less floor, so the film leaves by the shortest way. */
const FLOOR_TALL: readonly Point[] = [[-168, 236], [-112, 304], [0, 334], [120, 338], [300, 336], [900, 330]];
const OFF_BED = 9;
const FINE = 10;
const FRAMES = 60;
/** Length of one picture on the film. */
const PICTURE = 50;

const pick = <T>(all: readonly T[], id: number): T | undefined => all[((id % all.length) + all.length) % all.length];

export class Film {
  private readonly film: Shape;
  /** For somebody who has not said what kept them up. */
  private readonly shapes: readonly Shape[];
  private readonly things: Things;
  /** For each thing the papers it can be seen on. */
  private readonly behind: readonly (readonly InkName[])[];
  /** x, y, turn and size at every tenth of a picture. */
  private readonly path = new Float32Array((FRAMES + 2) * FINE * 4);
  private end = 0;
  private laid = -1;
  private laidTall = false;
  /** How many pictures have run through so far. */
  private run = 0;

  constructor(private readonly stage: Stage, private readonly shown: readonly Thing[]) {
    const { atlas } = stage;
    const poly = (points: Outline, res = 80): Shape => cut(atlas, [points], res);
    const holes = [-19, 0, 19].flatMap((x) => [-26, 26].map((y): Outline => [[x - 5, y - 4], [x + 5, y - 4], [x + 5, y + 4], [x - 5, y + 4]]));
    this.film = cut(atlas, [[[-28, -34], [28, -34], [28, 34], [-28, 34]], ...holes], 110);
    this.things = new Things(atlas, 110);
    this.behind = shown.map((thing) => REELS.filter((ink) => !Things.drawing(thing).parts.slice(0, 3).some((p) => p.ink === ink)));
    this.shapes = shown.length ? [] : [
      poly([[-10, 12], [-12, -4], [-13, -15], [-5, -9], [5, -9], [13, -15], [12, -3], [10, 12]], 44),
      poly(disc(12, 9, 0.06, 13), 44),
      poly([[-14, 12], [-3, -12], [3, 0], [8, -6], [15, 12]], 44),
      poly([[0, 13], [-13, 0], [-12, -9], [-5, -12], [0, -7], [5, -12], [12, -9], [13, 0]], 44),
    ];
  }

  forward(by: number): void {
    this.run += by;
  }

  private paper(id: number): RGB {
    return INK[pick(pick(this.behind, id) ?? [], id) ?? pick(REELS, id) ?? 'sky'];
  }

  /** What the phone is lit by. */
  get light(): RGB {
    return this.paper(-Math.floor(this.run));
  }

  /** The picture that is on the phone just now, in a box `size` units high. */
  screen(x: number, y: number, size: number, r: number, z: number): void {
    this.picture(-Math.floor(this.run), x, y, size, r, z);
  }

  private picture(id: number, x: number, y: number, size: number, r: number, z: number): void {
    const { shown, shapes, stage: { paper } } = this;
    const thing = pick(shown, id);
    if (thing) this.things.draw(paper, thing, x - Math.sin(r) * size * 0.46, y + Math.cos(r) * size * 0.46, size * 0.94, { r, z: z + 0.6, on: z });
    const shape = pick(shapes, id);
    if (shape) paper.put(shape, x, y, { c: INK[id % 3 ? 'night' : 'beetroot'], z: z + 0.4, on: z, r, s: size / 36 });
  }

  /** Lays the film along its curve. Pictures grow as they come nearer. */
  private lay(slack: number, tall: boolean): void {
    if (Math.abs(slack - this.laid) < 1e-4 && tall === this.laidTall) return;
    this.laid = slack;
    this.laidTall = tall;
    const count = tall ? OFF_BED + FLOOR_TALL.length : RUNNING.length;
    const { path } = this;
    const at = (i: number): Point => {
      const k = clamp(i, 0, count - 1);
      const short = tall ? FLOOR_TALL[k - OFF_BED] : undefined;
      if (short) return [short[0] - slack * 14, short[1] + slack * 6];
      const [ax, ay] = RUNNING[k] ?? [0, 0];
      const [bx, by] = SLACK[k] ?? [0, 0];
      return [lerp(ax, bx, slack), lerp(ay, by, slack)];
    };
    let n = 0;
    let due = 0;
    let [lx, ly] = at(0);
    for (let i = 0; i < count - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let j = 1; j <= 24; j++) {
        const t = j / 24;
        const on = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
        const [x, y] = [on(0), on(1)];
        const size = lerp(0.72, 1.85, smooth(y, -120, 470));
        const step = (PICTURE * size) / FINE;
        const length = Math.hypot(x - lx, y - ly);
        let done = 0;
        while (length - done >= due && (n + 1) * 4 <= path.length) {
          done += due;
          const k = done / length;
          path.set([lerp(lx, x, k), lerp(ly, y, k), Math.atan2(y - ly, x - lx), size], n * 4);
          n++;
          due = step;
        }
        due -= length - done;
        [lx, ly] = [x, y];
      }
    }
    this.end = n;
  }

  /** `slack` is 1 once nobody holds the phone any more, and `held` keeps the film from running. */
  draw(t: number, slack: number, held: boolean): void {
    const { stage: { paper, tall }, path, film } = this;
    this.lay(slack, tall);
    const whole = Math.floor(this.run);
    const part = this.run - whole;
    const jolt = held ? wobble(t * 9) * 0.4 : 0;
    // Nearer pictures lie on top.
    for (let n = 0; n < FRAMES; n++) {
      const k = Math.floor((n + part) * FINE) * 4;
      if (k / 4 >= this.end) break;
      const j = (n + part) * FINE - k / 4;
      const last = k / 4 + 1 >= this.end;
      const at = (i: number): number => lerp(path[k + i] ?? 0, last ? path[k + i] ?? 0 : path[k + 4 + i] ?? 0, j);
      const [x, y, size] = [at(0), at(1) + jolt, at(3)];
      const r = path[k + 2] ?? 0;
      const id = n - whole;
      const floor = smooth(y, 236, 262);
      const z = lerp(8, 4, floor) + wobble(n * 0.8) * 0.8;
      paper.put(film, x, y, { c: INK.aubergine, z, on: lerp(6, 1, floor), r, s: size });
      paper.rect(x, y, 40 * size, 38 * size, { c: mix3(this.paper(id), INK.night, 0.06), z: z + 0.4, on: z, r, off: 1, seed: (id & 31) + 1 });
      // Upright, whichever way the film is running at that point.
      this.picture(id, x, y, 36 * size, r + (Math.cos(r) < -0.2 ? Math.PI : 0), z + 0.4);
      if (slack > 0) paper.rect(x, y, 42 * size, 40 * size, { c: INK.night, a: slack * 0.66, z: z + 6, on: z + 6, r, shade: 0 });
    }
  }
}
