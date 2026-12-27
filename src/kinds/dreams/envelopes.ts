import { type Outline, cut, disc, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK, type InkName, type PatternName } from '../../ink.js';
import { fitted, set, sized } from '../../lettering.js';
import { type Point, clamp, glide, lerp, mix3, settle, smooth } from '../../math.js';
import { FOCAL, type Look } from '../../paper.js';
import type { Frame, Stage } from '../../types.js';
import { type Room, type Touch, type Turn, twos } from './common.js';
import type { Flock } from './moths.js';
import { sheet } from './print.js';

/** The third picture: an envelope in an envelope in an envelope, all from the same person to the same person. */

/** One envelope is this much larger than the one inside it. */
const RATIO = 2;
const LEAST = 3;
/** Outside, inside, and what the inside is printed with. */
type Stationery = readonly [InkName, InkName, InkName, PatternName];
const PAPERS: readonly Stationery[] = [
  ['sky', 'night', 'cornflower', 'zigzag'],
  ['pink', 'aubergine', 'beetroot', 'dots'],
  ['lilac', 'night', 'lilac', 'stripes'],
  ['straw', 'petrol', 'mint', 'scales'],
];
/** The same moth on every stamp, and at last the moth itself. */
const MOTH = 22;
const SPAN = 270;
/** Seconds to read a letter, seconds to look at an envelope without one, and seconds from one to the next. */
const READ = 3.6;
const LOOK = 1.1;
const DIVE = 1.7;

const perforated = (w: number, h: number, across: number, down: number): Outline => {
  const out: Point[] = [];
  const run = (x0: number, y0: number, x1: number, y1: number, n: number, nx: number, ny: number): void => {
    for (let i = 0; i < n; i++)
      for (const [f, d] of [[0.16, 0], [0.3, 7], [0.7, 7], [0.84, 0]] as const) out.push([lerp(x0, x1, (i + f) / n) + nx * d, lerp(y0, y1, (i + f) / n) + ny * d]);
  };
  const [a, b] = [w / 2, h / 2];
  run(-a, -b, a, -b, across, 0, 1);
  run(a, -b, a, b, down, -1, 0);
  run(a, b, -a, b, across, 0, -1);
  run(-a, b, -a, -b, down, 1, 0);
  return out;
};

/** Everything about an envelope follows from how far down it is: 0 fills the picture, 1 is the one in its pocket. */
const opening = (l: number): number => 1 - smooth(l, 0.35, 0.95);
/** Deep enough in the pocket for the whole address to be out of sight. */
const sunk = (l: number): number => lerp(-300, -20, smooth(l, 0.35, 1.42));
/** The point all the smaller envelopes shrink towards, seen from envelope `l`. */
const heart = (l: number): number => {
  let sum = 0;
  for (let k = 1; k <= 12; k++) sum += sunk(l + k) / RATIO ** (k - 1);
  return sum;
};
/** Where the top edge of a letter is: down in its pocket, up to be read, or taken out of the picture on the way to the next. */
const raised = (l: number): number => lerp(-20, -632, 1 - smooth(l, 0.04, 0.55)) - 1000 * smooth(-l, 0.08, 0.8);

const LETTER = { w: 640, h: 560 } as const;

export const openEnvelopes = (stage: Stage, env: Env, flock: Flock, who: string, letters: readonly string[]) => {
  const { atlas, paper, sound, still } = stage;
  const many = Math.max(LEAST, letters.length);
  const flapShape = cut(atlas, [pts('-500,0 500,0 330,262 292,290 -286,290 -326,260')], 320);
  const lining = cut(atlas, [pts('-446,26 446,26 296,246 270,264 -266,264 -292,244')], 320);
  const stampPaper = cut(atlas, [perforated(150, 176, 6, 7)], 180);
  const postmark = cut(atlas, [disc(74, 15, 0.02, 3), disc(62, 14, 0.02, 4)], 170);
  const wave = cut(atlas, [pts('0,-4 24,-16 52,-4 80,8 108,-4 136,-16 164,-4 192,6 192,14 164,4 136,-7 108,4 80,17 52,5 24,-7 0,5')], 150);
  // Nothing stands in front of the last one, so it has the whole sheet.
  const written = letters.map((text, i) => sheet(stage, text, { ...LETTER, margin: 50, ...(i < letters.length - 1 ? { size: 82, room: 276 } : { size: 104, room: 420 }) }));
  const address = fitted(who, 820, 154, 122, { rows: 2, narrow: false });
  const sender = fitted(who, 470, 88, 54, { rows: 2 });
  const front = [
    [address, -410, 250],
    [sized([env.say.to], 42), -410, 250 - address.h / 2 - 22],
    [sender, -462, 2 + sender.h / 2],
    [sized([env.say.from], 42), -462, -22],
  ] as const;
  const addressed = (look: Look): void => { for (const [words, x, y] of front) set(stage, words, x, y, look, { align: 'left' }); };
  addressed({ a: 0 });

  /** How deep it is, where it is going, and where it came from. */
  let zoom = 0;
  let goal = 0;
  let from = 0;
  let going = 1;
  let rested = 0;
  /** Somebody has taken over, so nothing opens by itself any more. */
  let led = false;
  let scrub = Number.NaN;
  let base = 0;
  let here = 0;
  /** What the moth is up to. */
  let flight = 1;
  let out = 0;

  const go = (to: number): void => {
    if (to === goal && going >= 1 && zoom === to) return;
    [from, goal, going, rested] = [zoom, to, 0, 0];
    sound.hit('flutter');
  };
  const onward = (): void => {
    led = true;
    go(goal < many - 1 ? goal + 1 : 0);
  };

  const place = ({ art, safe, cx }: Room) => {
    const unit = Math.min((art.w * 0.97) / 1000, (safe.h * 0.97) / 1010);
    return { unit, x: cx, y: safe.y + safe.h / 2 + 150 * unit };
  };

  const back = (l: number, n: number, [skin, inside, ink, pattern]: Stationery, turned: boolean): void => {
    const z = Math.min(9, 7 * RATIO ** -l);
    const printed = mix3(INK[inside], INK[ink], 0.45);
    paper.rect(0, 0, 1000, 700, { c: INK[skin], z, off: 4, seed: 4 });
    if (turned) {
      const tip = (1 - opening(l)) * Math.PI;
      paper.push(0, -348, Math.PI);
      paper.put(flapShape, 0, 0, { c: INK[skin], c2: INK[skin], z, rx: tip });
      paper.put(lining, 0, 0, { c: INK[inside], c2: printed, pattern, repeat: 46, z: z + 0.3, rx: tip, shade: 0 });
      paper.pop();
    }
    paper.rect(0, -12, 948, 660, { c: INK[inside], c2: printed, pattern, repeat: 46, z: z + 0.3, shade: 0, off: 3, seed: 9 });
    // The last letter is in the innermost envelope.
    const letter = written[n - many + letters.length];
    const top = raised(l);
    if (letter && top < -60 && top > -1500) paper.print(letter.texture, -70, top + LETTER.h / 2, LETTER.w, LETTER.h, { c: INK.white, z: z + 2, on: z + 0.3, off: 3, r: -0.012, seed: n });
  };

  const pocket = (l: number, n: number, [skin]: Stationery, turned: boolean): void => {
    const z = Math.min(9, 7 * RATIO ** -l);
    const fine = Math.min(2, RATIO ** -l);
    const over = z + 2.4 * fine;
    paper.rect(0, 146, 1000, 410, { c: INK[skin], z: over, on: z, off: 4, seed: 6 });
    addressed({ c: INK.aubergine, z: over + fine, on: over });
    paper.push(390, 62, 0.045);
    paper.put(stampPaper, 0, 0, { c: INK.white, z: over + fine, on: over });
    paper.rect(0, 0, 118, 142, { c: INK[n % 2 ? 'petrol' : 'raspberry'], z: over + fine * 1.2, on: over + fine, off: 2, shade: 0 });
    flock.single(MOTH, 0, 0, 104, 0, 0.2, over + fine * 1.4, over + fine);
    paper.pop();
    const faint: Look = { c: INK.night, z: over + fine * 2, on: over + fine, shade: 0.4 };
    paper.put(postmark, 262, 70, { ...faint, r: 0.3 });
    for (const [i, y] of [34, 64, 94].entries()) paper.put(wave, 60 - i * 6, y, { ...faint, r: -0.04 });
    if (!turned) paper.put(flapShape, 0, -348, { c: INK[skin], c2: INK[skin], z: over + fine * 3, on: z, rx: opening(l) * Math.PI });
  };

  /** Where the moth sits at the end, and where it goes when it is touched. */
  const mothAt = (f: Frame, room: Room): Point => {
    const { unit, x, y } = place(room);
    const p = clamp(flight);
    const loop = Math.sin(p * Math.PI);
    return [
      x + (236 + Math.sin(p * Math.PI * 4) * 190 * loop) * unit,
      y - (lerp(-40, 58, settle(out)) + loop * 330 + (p < 1 ? Math.sin(f.t * 9) * 14 : 0)) * unit,
    ];
  };

  return {
    think: (f: Frame, turn: Turn): void => {
      here = glide(turn.come) * (1 - glide(turn.gone));
      if (here <= 0) {
        [zoom, goal, from, going, rested, led, scrub, out, flight] = [0, 0, 0, 1, 0, false, Number.NaN, 0, 1];
        return;
      }
      const p = f.pointer;
      if (!Number.isNaN(scrub)) {
        zoom = clamp(base + (scrub - p.y) / 330, 0, many - 1);
        if (!p.down) {
          // Lets go at the nearest one, or at the next if the pull was meant.
          const to = clamp(Math.round(zoom + Math.sign(zoom - base) * 0.3), 0, many - 1);
          scrub = Number.NaN;
          goal = -1;
          go(to);
        }
      } else if (going < 1) {
        going = still ? 1 : Math.min(1, going + f.dt / (DIVE * Math.max(1, Math.abs(goal - from) ** 0.5)));
        zoom = lerp(from, goal, glide(going));
      } else {
        zoom = goal;
        rested += turn.now && here > 0.98 ? f.dt : 0;
        const long = goal >= many - letters.length ? READ : LOOK;
        if (!led && !still && goal < many - 1 && rested > long + (goal ? 0 : 0.8)) go(goal + 1);
      }
      const home = goal === many - 1 && going >= 1 && zoom === goal;
      out = home ? Math.min(1, out + f.dt / (still ? 0.01 : 1.4)) : 0;
      flight = Math.min(1, flight + f.dt / 3);
    },

    /** `home` is where the smallest envelope comes from, and `to` where it goes in the end. */
    draw: (f: Frame, room: Room, turn: Turn, home: Point, to: Point): void => {
      if (here <= 0) return;
      const { art, hw, hh, tall } = room;
      const { unit, x, y } = place(room);
      const far = still ? zoom : lerp(-4.5, zoom, here);
      const [ox, oy] = turn.gone > 0 ? to : home;
      const [px, py] = [lerp(ox, x, here), lerp(oy, y + unit * heart(0), here)];
      const edge = tall ? art.y + art.h + 6 : art.x - 6;
      if (tall) paper.clip(-hw, -hh, hw * 2, edge + hh);
      else paper.clip(edge, -hh, hw - edge, hh * 2);
      const each = (n: number, paint: (l: number, n: number, ink: Stationery, turned: boolean) => void): void => {
        const l = n - far;
        const scale = unit * RATIO ** -l;
        const ink = PAPERS[n % PAPERS.length];
        if (!ink || l < -2.6 || l > 5.5) return;
        const middle = py - scale * heart(l);
        // The flap shows its lining from the moment it is edge on to the eye, which is not quite a quarter turn.
        const edgeOn = Math.atan2(FOCAL, (348 * scale - middle) * stage.view.k);
        paper.push(px, middle, 0, scale);
        paint(l, n, ink, opening(l) * Math.PI > edgeOn);
        paper.pop();
      };
      for (let n = 0; n < many; n++) each(n, back);
      const last = goal === many - 1 && here === 1 && going >= 1;
      const [mx, my] = mothAt(f, room);
      const beat = still ? 0.5 : 0.5 + Math.sin(twos(f.t) * (flight < 1 ? 15 : 1.6)) * 0.42;
      if (last && out < 0.55) flock.single(MOTH, mx, my, SPAN * unit, 0.2, beat, 12);
      for (let n = many - 1; n >= 0; n--) each(n, pocket);
      if (last && out >= 0.55) flock.single(MOTH, mx, my, SPAN * unit, lerp(0.2, Math.sin(flight * 12.6) * 0.7, flight < 1 ? 1 : 0), beat, 26, 12);
      // The page lies on top, so its cut edge throws a shadow on whatever is in the window.
      const over = smooth(far, 0.12, 0.5) * smooth(here, 0.9, 1);
      if (over > 0 && !tall) paper.shadow(edge - 400, 0, 800, hh * 2 + 400, { z: 26 * over, shade: over, r: 0.004 });
      paper.clip();

      // She reads along from the top edge, and has to fly up whenever it goes.
      const lift = Math.sin(clamp(going) * Math.PI) * (still ? 0 : 1);
      const size = 208 * unit;
      const arrive = smooth(here, 0.8, 1);
      stage.goose(x + 404 * unit + (1 - arrive) * art.w * 0.7, y - (340 + lift * 60) * unit, size, { pose: lift > 0.12 || arrive < 1 ? 'fly' : 'stand', z: 30, on: 8, r: lift > 0.12 ? 0 : Math.sin(twos(f.t) * 0.9) * 0.03 - 0.05 });
    },

    buttons: (f: Frame, room: Room, touch: Touch): void => {
      const { unit, x, y } = place(room);
      const end = goal === many - 1;
      const letter = letters[goal - many + letters.length];
      const next = end ? env.say.dreamsShut : env.say.dreamsDeeper;
      stage.spot('dreams-envelope', letter ? `${next}. ${letter}` : next, x, y - 141 * unit, 1000 * unit, 990 * unit, touch.key(onward));
      if (!end || out < 1) return;
      const [mx, my] = mothAt(f, room);
      stage.spot('dreams-moth', env.say.dreamsMoth, mx, my, SPAN * unit, SPAN * 0.76 * unit, touch.key(flutter));
    },

    grab: ({ art }: Room, x: number, y: number): boolean => {
      if (x < art.x || x > art.x + art.w || y < art.y || y > art.y + art.h) return false;
      [scrub, base] = [y, zoom];
      return true;
    },

    tap: (f: Frame, room: Room, x: number, y: number): boolean => {
      const { art } = room;
      scrub = Number.NaN;
      const [mx, my] = mothAt(f, room);
      if (goal === many - 1 && out > 0.4 && Math.hypot(x - mx, y - my) < SPAN * 0.5 * place(room).unit) {
        flutter();
        return true;
      }
      if (x < art.x || x > art.x + art.w || y < art.y || y > art.y + art.h) return false;
      onward();
      return true;
    },
  };

  function flutter(): void {
    if (flight < 1) return;
    flight = 0;
    sound.hit('flutter');
  }
};
