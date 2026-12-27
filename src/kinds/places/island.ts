import type { Chapter } from '../../content.js';
import { box, cut, disc } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { type Setting, set } from '../../lettering.js';
import { SKIN_RGB } from '../../looks.js';
import { TAU, clamp, follow, hash, leave, settle, smooth, span, wobble } from '../../math.js';
import type { Room, Turn } from '../../turning.js';
import type { Frame, Stage } from '../../types.js';
import { Beach, Gull, Table } from './beach.js';
import { Cocktail } from './cocktail.js';
import { fitted } from '../../signs.js';
import type { Picture } from './picture.js';

type Island = Extract<Extract<Chapter, { readonly kind: 'places' }>['pages'][number], { readonly view: 'island' }>;

/** How far the crests of the sheets of sea lie below the first one. */
const SWELL = [0, 40, 88, 146, 216, 506, 540] as const;

export const island = (stage: Stage, env: Env, { n = 0, sign = env.say.placesReserved, things = [] }: Island): Picture => {
  const { atlas, paper, still } = stage;
  const cocktail = new Cocktail(atlas, n);
  const beach = new Beach(atlas, things);
  const table = new Table(atlas);
  const gull = new Gull(atlas);
  const sun = cut(atlas, [disc(100, 15, 0.025, 8)], 240);
  const glint = cut(atlas, [box(100, 7, 2, 4)], 70);
  const skin = SKIN_RGB[env.person?.skin ?? 'paper'];

  let closing = false;
  let waved = 9;
  let sips = 0;
  let full = 1;
  let spun = 9;
  let fed = false;
  let flight = 0;

  const plan = ({ art, safe }: Room) => {
    const { tall, view } = stage;
    const foot = safe.y + safe.h;
    const letters = (u: number): number => Math.max(28 * u, 14.6 / view.k);
    const signed = (u: number, k: number): Setting => fitted(sign, 226, 64, letters(u) / k);
    const right = art.x + art.w + (tall ? 14 : 20);
    // When the words leave no more than a strip, the table stands beside the beach and not above it.
    if (foot - safe.y < 330) {
      const u = clamp((foot - safe.y) / 460, 0.3, 0.7);
      const low = foot - 60 * u;
      const k = Math.min(u, (low - safe.y) / (345 + cocktail.high));
      const table = Math.max(0.62, letters(u) / 40);
      const bank = Math.max(art.x + 250 * table + 380 * u, art.x + art.w * 0.6);
      return { low, u, words: signed(u, table), k, far: low - 170 * u, table: { x: art.x + 128 * table, k: table }, bank, glass: Math.min(right - k * cocktail.wide, bank + 200 * u) };
    }
    const u = clamp(Math.min(art.w / (tall ? 760 : 860), (foot - art.y) / (tall ? 960 : 880)), 0.3, 1.1);
    const low = foot - (tall ? 76 * u : 0);
    const far = low - 450 * u;
    const table = Math.max(u, letters(u) / 34);
    const words = signed(u, table);
    const whole = (k: number) => {
      // Pushed together in the middle when there is more room than anybody needs.
      const left = art.x + Math.max(0, art.w - 378 * u - Math.max(270 * u + k * cocktail.wide, 400 * u)) / 2;
      return { low, u, words, k, far, table: { x: left + 214 * u, k: table }, bank: left + 378 * u, glass: Math.min(right - k * cocktail.wide, left + (n ? 708 : 668) * u) };
    };
    let p = whole(Math.min((n ? 0.92 : 1.12) * u, (right - art.x - 240 * u) / (2 * cocktail.wide), (low - safe.y) / (345 + cocktail.high)));
    // An umbrella may hide a chair, but not what is written on the table.
    const hem = far + SWELL[1] * u + (words.h / 2 - 20) * table;
    while (cocktail.hides((p.table.x + (words.w / 2 + 20) * table - p.glass) / p.k, (hem - low) / p.k + 341)) p = whole(p.k * 0.98);
    return p;
  };

  /** The umbrellas go down, or up again. Without any there is nothing left to do but drink. */
  const serve = (): void => {
    closing = !closing;
    waved = 0;
    sips = n ? 0 : (sips + 1) % 4;
    stage.sound.hit(n ? 'flutter' : 'click');
  };

  const scene = (after: number, f: Frame, { room, here, gone, up }: Turn): void => {
    const e = settle(span(here, 0.15, 1)) * (1 - leave(span(gone, 0, 0.55)));
    if (e <= 0) return;
    const p = plan(room);
    const down = (1 - e) * 620;
    const crest = (i: number): number => p.far + (SWELL[i] ?? 0) * p.u;
    const { x } = p.table;
    const k = p.table.k;
    if (after === -1) paper.put(sun, x + 34 * p.u, p.far - 96 * p.u + (1 - e) * 420, { c: INK.marigold, z: 4, s: 2.05 * p.u });
    if (after === 0) for (const [i, w] of [2.2, 1.5, 1, 0.55].entries()) paper.put(glint, x + 34 * p.u + (hash(i, 4) - 0.5) * 60 + Math.sin(f.t * 0.5 + i) * 10, crest(0) + (34 + i * 42) * p.u + down, { c: INK.marigold, z: 6, s: w * p.u });
    if (after === 1) {
      const y = crest(1) + 12 + down * 0.5;
      const hot = up && stage.spot('table', env.say.placesTable, x, y - 60 * k, 250 * k, 150 * k, () => {
        fed = !fed;
        stage.sound.hit('flutter');
      });
      const z = 8 + (hot ? 10 : 0);
      paper.push(x, y, 0, k);
      table.chairs(paper, z);
      if (up) stage.goose(86, -54, 118, { z: z + 1 });
      table.draw(paper, z, fed ? 1 : 0, f.t);
      const { words } = p;
      paper.push(0, -42, -0.05);
      paper.rect(0, 0, words.w + 26, words.h + words.size * 0.16, { c: INK.straw, z: z + 9, on: z + 3, off: 1.6 });
      set(stage, words, 0, 0, { c: INK.night, z: z + 9.6, on: z + 9 });
      paper.pop();
      paper.pop();
      flight = still ? (fed ? 1 : 0) : clamp(flight + (fed ? f.dt : -f.dt) / 1.1);
      const near = settle(flight);
      if (flight > 0) gull.draw(paper, x + (-116 + (1 - near) * 570) * k, y - (127 + (1 - near) * 290) * k, k * 0.62, f.t, 1 - smooth(flight, 0.8, 1));
    }
    if (after === 4) {
      spun += f.dt;
      beach.draw(paper, p.bank, p.low - 120 * p.u + down, 0.94 * p.u, f.t, skin, (p.glass - p.bank) / (0.94 * p.u), TAU * (1 - settle(spun / 1.6)));
    }
    if (after === 6) glass(f, { room, here, gone, up }, p);
  };

  const glass = (f: Frame, { here, gone, up }: Turn, p: ReturnType<typeof plan>): void => {
    const e = settle(span(here, 0.25, 1)) * (1 - leave(span(gone, 0, 0.6)));
    if (e <= 0) return;
    const { k, glass: x } = p;
    const y = p.low + 4 - 341 * k + (1 - e) * 900;
    waved += f.dt;
    const hot = up && stage.spot('drink', env.say.placesDrink, x, y + (300 - cocktail.high) * 0.5 * k, Math.min(420, cocktail.wide * 1.6) * k, (300 + cocktail.high) * k, serve);
    full = still ? 1 - sips / 4 : follow(full, 1 - sips / 4, 5, f.dt);
    const opened = still ? 1 : span(here, 0.55, 1) * 1.7;
    cocktail.draw(paper, x, y, k, stage.view.k, f.t, hot ? 1 : 0, full, (delay) => {
      const wave = still ? 1 : smooth(waved, delay, delay + 0.45);
      return (closing ? 1 - wave : wave) * smooth(opened, delay, delay + 0.6);
    });
  };

  return {
    sea: (i, room) => {
      const { far, u } = plan(room);
      const y = far + (SWELL[i] ?? 0) * u;
      // The last one has to reach the bottom of the page.
      return i === SWELL.length - 1 ? Math.max(y, stage.hh - 660) : y;
    },
    draw: scene,
    plane: (f, { room }) => {
      const p = plan(room);
      const sway = still ? 0 : wobble(f.t * 0.6, 6);
      // Never into the goose. There is no sky in a strip, so there it has flown on.
      const x = room.safe.h < 330 ? stage.hw + 200 : p.table.x + Math.max(166 * p.u, 84 * p.table.k + 60);
      return { x: x + sway * 6, y: Math.max(p.far - 290 * p.u, room.safe.y + 40) + sway * 5, r: -0.16 + sway * 0.03, face: 1, size: clamp(150 * p.u, 90, 150) };
    },
    tap: (x, y) => {
      const p = plan(stage);
      const b = 0.94 * p.u;
      const rim = p.low - 337 * p.k;
      if (!still && Math.hypot(x - p.bank + 140 * b, y - p.low + 120 * p.u + 46 * b) < 118 * b) {
        spun = 0;
        stage.sound.hit('flutter');
      } else if (Math.abs(x - p.glass) < cocktail.wide * p.k && y > rim - cocktail.high * p.k && y < rim + 30 * p.k) serve();
      else return false;
      return true;
    },
    left: () => {
      if (closing) [closing, waved] = [false, 0];
      [sips, fed] = [0, false];
    },
  };
};
