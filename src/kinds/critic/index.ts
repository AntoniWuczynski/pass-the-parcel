import { toPath } from '../../cut.js';
import type { Env } from '../../env.js';
import { HEX } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { hash } from '../../math.js';
import type { Beat, Layer, Wrapping } from '../../types.js';
import { tiled } from '../../wrap.js';
import { CROSS, TICK, printEye } from './judge.js';
import { type Critic, open } from './scene.js';
import { strewn, tiles } from './wall.js';

const look = (title = ''): Beat => ({ title, at: 'left', ink: 'straw', accent: 'white', text: 'white' });

/** More marks than this on one sheet and nobody can tell what they are. */
const MARKS = 150;

/** `n` places in rows that go on without a seam. */
const rows = (n: number, size: number, paint: (i: number, x: number, y: number, room: number) => void): void => {
  const many = Math.max(1, Math.round(Math.sqrt(n)));
  let i = 0;
  for (let row = 0; row < many; row++) {
    const here = Math.floor((n * (row + 1)) / many) - Math.floor((n * row) / many);
    for (let k = 0; k < here; k++, i++) paint(i, ((k + (row % 2 ? 0.8 : 0.3)) * size) / here, ((row + 0.5) * size) / many, Math.min(size / Math.sqrt(many * here), (size / Math.max(many, here)) * 1.2));
  }
};

const marked = (n: number, broken: number): Pick<Wrapping, 'meaning' | 'paint'> => {
  const each = Math.ceil(n / MARKS);
  const bad = tiles(broken, each);
  const count = bad + tiles(n - broken, each);
  const torn = strewn(bad, count, Math.max(1, Math.round(Math.sqrt(count))));
  return {
    meaning: each > 1 ? `Ticks and crosses, one for every ${each} that were judged.` : 'Ticks and crosses, one for each that was judged.',
    paint: (c, size) => rows(count, size, (i, x, y, room) => tiled(c, size, x, y, room * 0.6, () => {
      c.rotate((hash(i, 4) - 0.5) * 0.5);
      c.scale(room / 84, room / 84);
      c.fillStyle = torn.has(i) ? HEX.poppy : HEX.bottle;
      c.fill(toPath([torn.has(i) ? CROSS : TICK]));
    })),
  };
};

const watched: Pick<Wrapping, 'meaning' | 'paint'> = {
  meaning: 'The judge, watching you open it.',
  paint: (c, size) => rows(12, size, (i, x, y, room) => tiled(c, size, x, y, room * 0.6, () => {
    c.scale(((i % 2 ? -1 : 1) * room) / 330, room / 330);
    c.translate(0, 20);
    printEye(c, i % 2 ? -1 : 1);
  })),
};

export const critic = (data: Critic, env: Env): Omit<Layer, 'id'> => {
  const { page } = views(data.pages);
  const wall = page('wall');
  const mark = page('mark');
  const who = page('face')?.who;
  const broken = wall ? Math.min(wall.broken, wall.n) : 0;
  return layer(data, env, { face: look(page('face')?.title), wall: look(wall?.title), guess: look(page('guess')?.title), mark: look(mark?.title) }, {
    ground: 'bottle',
    open: open(data, env),
    plain: [
      ...(who ? [[env.say.criticJudge, who] as const] : []),
      ...(wall ? [[wall.good ?? '\u2713', env.number(wall.n - broken)] as const, [wall.bad ?? '\u2717', env.number(broken)] as const] : []),
      ...(mark ? [[mark.for ?? env.say.criticJudge, mark.mark] as const] : []),
    ],
    wrapping: { face: 'mint', back: 'snow', tagInk: 'bottle', ...(wall ? marked(wall.n, broken) : watched) },
  });
};
