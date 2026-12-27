import type { Chapter } from '../../content.js';
import { box, cut, disc, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { HEX, INK, type InkName } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { type RGB, TAU, clamp, follow, hash, lerp, mix3, settle, smooth, wobble } from '../../math.js';
import { el } from '../../text.js';
import { GOOSE, fitted, print } from '../../things/printed.js';
import type { Layer, Rect, Stage } from '../../types.js';
import { fillPoints, tiled } from '../../wrap.js';
import { Column, type Outline3D, type Pillar, type SheetPlace } from './column.js';
import { type Poster, dealt } from './deck.js';
import { handles } from '../../handles.js';
import { Pigeon } from './pigeon.js';
import { H, W } from './press.js';
import { NOTICE, drawNotice, drawWall } from './wall.js';

type Posters = Extract<Chapter, { readonly kind: 'posters' }>;

/** The angle a poster takes up on the column, and the least from one to the next: whoever had the glue let the edges overlap. */
const WIDE = 1.2;
const STEP = 1.17;
/** The one gap that was left, and somebody else has put up a notice in it. */
const GAP = 0.52;
/** Any shorter and one poster would be seen on both sides at once. */
const LEAST = 4.42;
const HIGH = (WIDE * H) / W;

/** Heights in radii of the column, measured from the top of its round body. */
const BODY = 1.9;
const TIP = -1;
const FLOOR = BODY + 0.3;
const TALLEST = 3.3;
const KNOB: Outline3D = [[0, TIP], [0.06, -0.97], [0.035, -0.9], [0.03, -0.82]];
const ONION: Outline3D = [[0.03, -0.84], [0.13, -0.8], [0.4, -0.67], [0.53, -0.53], [0.49, -0.4], [0.36, -0.32]];
const NECK: Outline3D = [[0.36, -0.33], [0.4, -0.3], [0.4, -0.24]];
const SKIRT: Outline3D = [[0.4, -0.25], [0.74, -0.17], [1.2, -0.07]];
const EAVES: Outline3D = [[1.2, -0.07], [1.22, 0], [1, 0.03]];
const VALANCE: Outline3D = [[1.13, 0], [1.13, 0.19]];
const PLINTH: Outline3D = [[1, BODY], [1.12, BODY], [1.12, BODY + 0.09], [1.2, BODY + 0.11], [1.22, FLOOR]];

/** Radians a second when nobody touches it. */
const DRIFT = -0.1;
/** Seconds from the column to the hand, and from the column to behind the slip. */
const FLIGHT = 0.8;
const HOP = 0.55;
/** How long she stays off the roof. */
const OUTING = 3.6;
const STONE = mix3(INK.beetroot, INK.aubergine, 0.4);
const COBBLES: readonly RGB[] = [0.1, 0.2, 0.3, 0.16].map((t) => mix3(INK.petrol, INK.lilac, t));
const SHADED: readonly RGB[] = COBBLES.map((c) => mix3(c, INK.night, 0.55));
/** In a tall window the street ends above the words. From its far edge to its last row of stones, in radii. */
const DEEP = 0.44;
/** Where they lie: radii beside the column, and how far down the street that is, from 0 to 1. */
const SCRAPS: readonly (readonly [x: number, down: number, ink: InkName, turn: number])[] = [
  [-1.24, 0.62, 'raspberry', 0.4], [-2.5, 0.66, 'marigold', 2.1], [1.5, 0.3, 'pink', 5], [-3.6, 0.46, 'leaf', 4.2],
];

const open = (name: string, posters: Posters['pages'][number]['posters'], art: readonly Poster[], { say }: Env) => (stage: Stage): ReturnType<Layer['open']> => {
  const { atlas, gl, paper } = stage;
  const COUNT = posters.length;
  const step = clamp((LEAST - GAP) / COUNT, STEP, WIDE + 0.06);
  /** The run of posters is longer than the column is round. Nobody can see the back, so nobody can tell. */
  const RUN = Math.max(LEAST, step * COUNT + GAP);
  const AT = posters.map((_, i) => (i + 0.5) * step);
  const LOST = (step * COUNT + RUN) / 2;
  /** The shortest way round the run. */
  const near = (angle: number): number => angle - Math.round(angle / RUN) * RUN;
  const wrap = (i: number): number => (i + COUNT) % COUNT;
  /** About how far the name of the chapter reaches into the window, in CSS pixels. It lies on a strip of the ground, and the goose would sit behind it. */
  const reach = [...name].reduce((x, c) => x + (c < '\u2e80' ? 8.5 : 18), 36);

  // Those that can be seen first are painted at once, the others while nobody is looking.
  const sheets: WebGLTexture[] = [];
  const printSheet = (i: number, k = 1): WebGLTexture => stage.picture(Math.round(W * k), Math.round(H * k), (c) => {
    c.scale(k, k);
    art[i]?.paint(c);
  });
  const waiting = [...new Set([0, 1, COUNT - 1, ...posters.keys()])];
  for (const i of waiting.splice(0, 3)) sheets[i] = printSheet(i);
  const notice = stage.picture(NOTICE[0], NOTICE[1], drawNotice);
  const wall = stage.picture(Math.round(RUN * 300), 560, (c) => drawWall(c, Math.round(RUN * 300), 560, Math.round(RUN * 9)));
  gl.bindTexture(gl.TEXTURE_2D, wall);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);

  const column = new Column(gl, stage);
  const pigeon = new Pigeon(atlas);
  const stones = [1, 2, 3, 4].map((seed) => cut(atlas, [disc(50, 8, 0.08, seed, 0.6)], 90));
  const scraps = [pts('-20,-9 -4,-13 18,-7 21,6 4,8 -8,13 -19,7'), pts('-14,-12 9,-10 16,2 3,12 -5,6 -17,8')].map((o) => cut(atlas, [o], 60));

  const plot = el('div', 'slip');
  plot.setAttribute('role', 'status');
  stage.props.append(plot);

  let pillar: Pillar = { x: 0, top: 0, foot: 1, r: 1 };
  let spin = -(AT[0] ?? 0);
  let speed = 0;
  let aim: number | null = null;
  let front = 0;
  let dragged: number | null = null;
  /** Seconds it stands still after somebody has turned it on purpose. */
  let rest = 0;
  let held = -1;
  /** The poster in the reader's hand, printed again for a closer look. */
  let sharp: WebGLTexture | null = null;
  let wanted = false;
  let flown = 0;
  let raised = 0;
  /** Which plot is on the slip, and the window it was laid out for. */
  let told = '';
  /** Where the slip is, and on a small window the copy of the poster that is on it. CSS pixels. */
  let slip = new DOMRect();
  let copy: DOMRect | null = null;
  /** Seconds until she is back on the roof. */
  let away = 0;

  const show = (i: number): void => {
    aim = spin - near((AT[i] ?? 0) + spin);
    rest = 7;
  };
  const toggle = (): void => {
    if (wanted) {
      wanted = false;
      rest = 4;
      stage.sound.hit('tap');
    } else if (flown === 0) {
      held = front;
      wanted = true;
      show(front);
      if (sharp) gl.deleteTexture(sharp);
      sharp = printSheet(held, clamp((stage.safe.h * stage.view.k * stage.dpr) / H, 1, 1.8));
      stage.sound.hit('flutter');
    }
  };
  const found = (): void => {
    away = OUTING;
    stage.sound.hit('honk');
  };

  const { button, tap, dispose } = handles(stage);

  const place = (i: number, turn: number): SheetPlace => ({
    angle: near((AT[i] ?? 0) + turn),
    y: (pillar.top + pillar.foot) / 2 + pillar.r * (0.06 + (hash(i, 3) - 0.5) * 0.07),
    tilt: (hash(i, 8) - 0.5) * 0.07,
    off: 0,
    w: WIDE * pillar.r,
    h: HIGH * pillar.r,
    free: 0,
    goal: [0, 0, 1],
  });
  const lost = (turn: number): SheetPlace => ({ ...place(0, turn), angle: near(LOST + turn), y: pillar.top + pillar.r * 0.82, tilt: 0.05, w: 0.4 * pillar.r, h: (0.4 * pillar.r * NOTICE[1]) / NOTICE[0] });

  /** What is under a point of the column: a poster, the notice, or nothing. */
  const under = (x: number, y: number): number | 'notice' | null => {
    const across = (x - pillar.x) / pillar.r;
    if (Math.abs(across) > 1 || y < pillar.top || y > pillar.foot) return null;
    const angle = Math.asin(across);
    const note = lost(spin);
    if (Math.abs(note.angle - angle) < 0.22 && Math.abs(note.y - y) < note.h / 2) return 'notice';
    return posters.findIndex((_, i) => Math.abs(near((AT[i] ?? 0) + spin) - angle) < step / 2);
  };

  /** Where the column stands: so that the page's own buttons cover neither a poster nor the roof. */
  const axis = (lowest: number, r: number): number => {
    const { art, hw, hh, tall, view, edge, bit, corner } = stage;
    if (tall) {
      // The roof gets wider on the way down from the knob.
      const below = (lowest - FLOOR * r - (edge + bit + 8 - view.y) / view.k) / r;
      return Math.min(hw * -0.08, hw - (edge + bit * 3 + 34) / view.k - 0.53 * r * clamp((0.84 - below) / 0.31));
    }
    const middle = art.x + art.w * 0.49;
    const under = lowest - r * 0.32 > hh - (edge + bit * 1.22) / view.k;
    return under ? Math.min(middle, Math.max(art.x + r * 1.22, hw - (corner + bit * 2.6 + 24) / view.k - r)) : middle;
  };

  const street = (horizon: number, end: number): void => {
    const { hw } = stage;
    const { x: cx, r } = pillar;
    // One long slab would swing like a gate when everything dances.
    const slabs = paper.boogie[0] > 0 ? 24 : 1;
    const slab = (hw * 2 + 40) / slabs;
    for (let i = 0; i < slabs; i++) paper.rect((i + 0.5) * slab - hw - 20, (horizon + end) / 2, slab + 2, end - horizon, { c: INK.night, shade: 0.5 });
    let y = horizon + r * 0.05;
    for (let row = 0; y < end && row < 12; row++) {
      const size = r * (0.2 + ((y - horizon) / r) * 0.16);
      for (let i = 0, x = -hw - size * (0.2 + (row % 2) * 0.5); x < hw + size; i++, x += size * 1.02) {
        const n = row * 61 + i;
        const lean = y - horizon - r * 0.2 - (x - cx) * 0.16;
        const dark = x > cx - r && Math.abs(lean) < r * 0.27;
        const stone = stones[n % 4];
        if (stone) paper.put(stone, x, y, { c: (dark ? SHADED : COBBLES)[Math.floor(hash(n, 2) * 4)], s: size / 104, r: (hash(n, 4) - 0.5) * 0.3, z: 2, mirror: hash(n, 5) > 0.5 });
      }
      y += size * 0.56;
    }
  };

  /** On the knob of the roof, unless somebody has read the notice. Then she is seen once all the way round. */
  const goose = (behind: boolean, ground: number): void => {
    const { x, r, top } = pillar;
    const home = column.seen(top + TIP * r) + r * 0.03;
    const u = 1 - away / OUTING;
    const turn = u * TAU + 0.5;
    if (behind !== (away > 0 && !stage.still && Math.cos(turn) < 0)) return;
    if (away <= 0) stage.goose(x, home, r * 0.3, { pose: 'stand', flip: !stage.tall, z: 4 });
    else if (stage.still) stage.goose(x + r * 1.3 * (stage.tall ? -0.7 : 1), ground, r * 0.36, { pose: 'stand', z: 6 });
    else {
      const wide = Math.sin(u * Math.PI);
      const near01 = (Math.cos(turn) + 1) / 2;
      stage.goose(x + Math.sin(turn) * wide * r * 1.5, home + wide * r * (0.35 + 0.5 * near01) - r * 0.12, r * (0.32 + 0.14 * near01), { pose: 'fly', flip: Math.cos(turn) > 0, z: behind ? 6 : 60 });
    }
  };

  return {
    frame: (f) => {
      const { safe, art: free01, hw, hh, tall, view, still } = stage;
      const top = tall && reach > stage.width * 0.46 - 20 ? safe.y : free01.y;
      const foot = free01.y + free01.h;
      const r = tall ? Math.min(hw * 0.78, (foot - top) / (TALLEST + 0.16)) : Math.min(free01.w * 0.42, (hh * 2 - 26) / TALLEST);
      const lowest = tall ? foot - r * 0.27 : hh - 6;
      const x = axis(lowest, r);
      pillar = { x, r, top: lowest - FLOOR * r, foot: lowest - (FLOOR - BODY) * r };
      const next = waiting.shift();
      if (next !== undefined) sheets[next] ??= printSheet(next);

      // ------------------------------------------------ how it turns
      const { pointer: p } = f;
      const dt = Math.max(f.dt, 0.001);
      away = Math.max(0, away - dt);
      if (dragged !== null && p.down) {
        const by = (p.x - dragged) / (r * 0.95);
        dragged = p.x;
        spin += by;
        speed = follow(speed, by / dt, 18, dt);
      } else {
        if (dragged !== null) {
          dragged = null;
          speed = clamp(speed, -9, 9);
          rest = 0;
        }
        const calm = rest > 0 || held >= 0 || raised > 0.5;
        rest = Math.max(0, rest - dt);
        if (aim !== null) {
          spin = still ? aim : follow(spin, aim, 5, dt);
          speed = 0;
          if (Math.abs(aim - spin) < 0.002) aim = null;
        } else {
          speed = still ? 0 : follow(speed, calm ? 0 : DRIFT, 1.2, dt);
          spin += speed * dt;
        }
      }
      const turn = spin + (1 - settle(f.on[0] ?? 0)) * 2.2;
      front = AT.reduce((best, at, i) => (Math.abs(near(at + turn)) < Math.abs(near((AT[best] ?? 0) + turn)) ? i : best), 0);
      flown = still ? Number(wanted) : clamp(flown + (wanted ? dt : -dt) / (copy ? HOP : FLIGHT));
      if (flown === 0 && !wanted) held = -1;

      // ------------------------------------------------ the street and the column
      const horizon = lowest - r * 0.24;
      street(horizon, tall ? horizon + r * DEEP : hh + 60);
      paper.shadow(x, lowest - r * 0.12, r * 2.3, r * 0.3, { z: 18, shade: 1.4 });
      goose(true, lowest);
      column.begin(pillar);
      column.turn(PLINTH, 16, turn, INK.beetroot, STONE);
      column.turn(KNOB, 6, turn, INK.marigold, INK.marigold);
      column.turn(ONION, 14, turn, INK.leaf, INK.bottle);
      column.turn(NECK, 14, turn, INK.raspberry, INK.straw);
      column.turn(SKIRT, 14, turn, INK.bottle, INK.leaf);
      column.turn(EAVES, 28, turn, INK.straw, INK.straw);
      column.wall(wall, turn, RUN);
      const note = lost(turn);
      if (Math.abs(note.angle) < 1.8) column.poster(notice, note);
      posters.forEach((_, i) => {
        const sheet = sheets[i];
        const at = place(i, turn);
        if (sheet && i !== held && Math.abs(at.angle) < (Math.PI + WIDE) / 2) column.poster(sheet, i === front ? { ...at, off: raised * r * 0.035 } : at);
      });
      column.turn(VALANCE, 28, turn, INK.raspberry, INK.raspberry, true);
      column.end();
      goose(false, lowest);

      // ------------------------------------------------ whoever is standing about
      const beat = Math.floor(f.t * 12) / 12;
      SCRAPS.forEach(([sx, down, ink, a], i) => {
        const shape = scraps[i % 2];
        const px = x + sx * r;
        const py = lerp(horizon, tall ? horizon + r * DEEP : hh, down);
        const stir = i === 0 ? Math.max(0, wobble(beat * 1.4)) : 0;
        // To the right of a wide window's column are the page's own buttons.
        if (shape && Math.abs(px) < hw - r * 0.12 && (tall || sx < 0)) paper.put(shape, px + stir * 7, py, { c: INK[ink], c2: INK.snow, r: a, rx: 0.5 + stir * 0.7, z: 4 + stir * 12, s: r / 210 });
      });
      const doubt = wobble(Math.floor(beat * 1.5) * 2.3, 4) * 0.07;
      if (tall) pigeon.draw(paper, x + r * 1.02, lowest + r * 0.06, r * 0.34, 0.62 + doubt, true, 6);
      else {
        // Words that come down as far as its head make it move up to the column.
        const [aside, low] = [x - r * 1.62, smooth(stage.words.y + stage.words.h, lowest - r * 0.65, lowest - r * 0.5)];
        pigeon.draw(paper, lerp(aside, Math.max(aside, stage.words.x + stage.words.w + r * 0.05), low), lowest - r * 0.04, r * 0.42, 0.62 + doubt, false, 6);
      }

      // ------------------------------------------------ the poster in the reader's hand
      const wide = tall ? Math.min(safe.w * 0.96, (safe.h - 10) * 0.72) : Math.min(safe.w - 250 / view.k - 34, safe.h * 0.72);
      const poster = posters[held >= 0 ? held : front];
      const now = `${held} ${stage.width} ${stage.height}`;
      const right = safe.x + safe.w - 6;
      if (wanted && poster && told !== now) {
        told = now;
        const text = el('div');
        text.append(...[poster.when, poster.plot].flatMap((said, i) => (said ? [Object.assign(el('p'), { dir: 'auto', textContent: said, style: i ? '' : 'font-style:italic' })] : [])));
        plot.replaceChildren(text);
        // Where there is hardly any room for a picture, the slip brings the poster along, and the one in the hand goes behind it.
        const own = el('canvas');
        const c = wide * view.k < 190 ? own.getContext('2d') : null;
        if (c) {
          [own.width, own.height] = [W, H];
          own.style.cssText = `all:unset;min-height:0;aspect-ratio:.72;${tall ? 'flex:0 1 auto' : `flex:none;height:${stage.height - 56}px`}`;
          art[held]?.paint(c);
          plot.prepend(own);
        }
        lay(plot, stage, right - wide, Boolean(c));
        slip = plot.getBoundingClientRect();
        copy = c ? own.getBoundingClientRect() : null;
        // A tap on the slip is meant for the poster, and not for the words under it.
        stage.props.querySelector<HTMLElement>('.spot.front')?.style.setProperty('z-index', '3');
      }
      const units = (r: DOMRect): Rect => ({ x: (r.x - view.x) / view.k, y: (r.y - view.y) / view.k, w: r.width / view.k, h: r.height / view.k });
      const hand = copy ? units(copy) : { x: tall ? -wide / 2 : right - wide, y: safe.y + (safe.h - wide / 0.72) / 2, w: wide, h: wide / 0.72 };
      const [gx, gy] = [hand.x + hand.w / 2, hand.y + hand.h / 2];
      const loose = smooth(flown);
      if (sharp && held >= 0) {
        paper.shadow(gx, gy, hand.w, hand.h, { z: 34 * loose, shade: loose ** 6 * 1.2 });
        column.begin(pillar);
        column.poster(sharp, { ...place(held, turn), free: loose, goal: [gx, gy, hand.w / (WIDE * r)] });
        column.end();
      }
      plot.classList.toggle('here', copy ? flown > 0.35 : wanted && flown > 0.7);

      // ------------------------------------------------ what can be touched
      if (f.beat < 0 || !poster) return;
      if (held >= 0) {
        const read = units(slip);
        const [x0, y0] = [Math.min(hand.x, read.x), Math.min(hand.y, read.y)];
        const [x1, y1] = [Math.max(hand.x + hand.w, read.x + read.w), Math.max(hand.y + hand.h, read.y + read.h)];
        button('front', `${say.postersBack}: ${poster.line}`, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, toggle);
      } else {
        const angle = near((AT[front] ?? 0) + turn);
        // No button is narrower than a thumb, and three thumbs do not fit on a very small column.
        const aside = Math.max(r * 0.98, 45 / view.k);
        const hot = [
          button('previous', say.postersPrevious, x - aside, (pillar.top + pillar.foot) / 2, r * 0.26, HIGH * r, () => show(wrap(front - 1))),
          button('front', `${say.postersRead}: ${poster.line}`, x + Math.sin(angle) * r, place(front, turn).y, r * 1.1 * Math.cos(angle), HIGH * r, toggle),
          button('next', say.postersNext, x + aside, (pillar.top + pillar.foot) / 2, r * 0.26, HIGH * r, () => show(wrap(front + 1))),
          Math.abs(note.angle) < 0.95 && button('notice', say.postersLost, x + Math.sin(note.angle) * r, note.y, note.w * Math.cos(note.angle), note.h, found),
        ];
        raised = follow(raised, hot.some(Boolean) && dragged === null ? 1 : 0, 9, dt);
      }
    },
    grab: (x, y) => {
      if (held >= 0 || under(x, y) === null) return false;
      dragged = x;
      aim = null;
      return true;
    },
    tap: (x, y) => {
      if (tap()) return true;
      if (wanted) {
        toggle();
        return true;
      }
      const what = under(x, y);
      if (what === null) return held >= 0;
      if (what === 'notice') found();
      else if (what === front) toggle();
      else if (what >= 0) show(what);
      return true;
    },
    key: (key) => {
      if (key !== 'Escape' || !wanted) return false;
      toggle();
      return true;
    },
    dispose: () => {
      dispose();
      column.dispose();
    },
  };
};

/** The plot lies beside the poster, or under it on a tall screen, where it has to cover all of the words. There it is set as large as its sheet allows. */
const lay = (plot: HTMLElement, { tall, view, width, height, art }: Stage, left: number, poster: boolean): void => {
  const top = tall ? (art.y + art.h) * view.k + view.y + (poster ? -8 : 2) : 14;
  // Clear of the buttons.
  const [w, h] = tall ? [width - 28, height - top - 82] : poster ? [width - 278, height - 28] : [250, 0];
  const least = 19;
  // A large sheet is cut no more crookedly than a small one.
  const edge = h ? `padding:${poster ? 14 : 26}px 20px;clip-path:polygon(3px 9px,calc(100% - 6px) 0,100% calc(100% - 9px),0 100%);` : '';
  const style = (size: number, more: string): string => `z-index:2;font-size:${size}px;width:${w}px;overflow-wrap:anywhere;${edge}${more}`;
  let size = poster ? least : tall ? 44 : 18;
  plot.style.cssText = style(size, '');
  for (; tall && size > least && plot.offsetHeight > h; size -= 1) plot.style.cssText = style(size - 1, '');
  if (h) plot.style.cssText = style(size, `height:${h}px;display:flex;gap:16px;align-items:${poster ? 'center' : 'stretch'};justify-content:center;flex-direction:${tall ? 'column' : 'row'}`);
  const [x, y] = h ? [14, top] : [left * view.k + view.x - 266, height / 2 - plot.offsetHeight / 2];
  plot.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) rotate(-.6deg)`;
};

/** A ticket with a row of half holes at each end. */
const stub = (w: number, h: number): readonly (readonly [number, number])[] => {
  const teeth = 5;
  const side = (s: number): (readonly [number, number])[] =>
    Array.from({ length: teeth }, (_, i) => {
      const y = -h / 2 + ((i + 0.5) / teeth) * h;
      return [[s * w * 0.5, y - h * 0.055], [s * (w * 0.5 - 8), y], [s * w * 0.5, y + h * 0.055]] as const;
    }).flat();
  return [[-w / 2, -h / 2], [w / 2, -h / 2], ...side(1), [w / 2, h / 2], [-w / 2, h / 2], ...side(-1).reverse()];
};

export const posters = (data: Posters, env: Env): Omit<Layer, 'id'> => {
  const all = views(data.pages).page('column')?.posters ?? [];
  const art = dealt(all);
  return layer(data, env, { column: { size: 'l', at: 'left', ink: 'beetroot', text: 'aubergine' } }, {
    ground: 'mint',
    open: open(data.name, all, art, env),
    plain: all.map(({ line, when, plot }) => [line, when ? `${when}. ${plot}` : plot] as const),
    wrapping: {
      face: 'straw',
      back: 'snow',
      tagInk: 'beetroot',
      meaning: 'Tickets for every film in this layer, in the colours of its poster.',
      paint: (c, size) => {
        const [columns, rows] = [4, 8];
        const [w, h] = [size / columns, size / rows];
        const tears = box(4, 9);
        for (let row = 0; row < rows; row++)
          for (let i = 0; i < columns; i++) {
            const n = row * columns + i;
            const k = (n + row * 2) % art.length;
            const { main, deep, pale, hot } = art[k]?.scheme ?? { main: 'raspberry', deep: 'aubergine', pale: 'white', hot: 'straw' };
            // Straw would not show on straw.
            const paper: InkName = main === 'straw' ? hot : main;
            const thing = all[k]?.thing ?? GOOSE;
            const { k: scale, h: tall } = fitted(thing, w * 0.5, h * 0.62);
            tiled(c, size, (i + 0.5 + (row % 2) * 0.5) * w, (row + 0.5) * h + Math.sin((i / columns) * TAU + row * 1.7) * 7, w, () => {
              c.rotate((hash(n, 2) - 0.5) * 0.12);
              c.fillStyle = HEX[paper];
              fillPoints(c, stub(w * 0.93, h * 0.78));
              c.fillStyle = HEX[paper === pale ? deep : pale];
              for (const side of [-1, 1]) for (let j = -2; j <= 2; j++) fillPoints(c, tears.map(([px, py]) => [side * w * 0.335 + px, j * 15 + py] as const));
              print(c, thing, 0, tall / 2, scale, { on: paper });
            });
          }
      },
    },
  });
};
