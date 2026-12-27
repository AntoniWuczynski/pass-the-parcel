import { Donkey } from '../../cast.js';
import type { Env } from '../../env.js';
import { HEX, INK } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { type Point, hash, lerp, settle } from '../../math.js';
import type { Thing } from '../../things/things.js';
import type { Layer, Scene, Stage } from '../../types.js';
import { fillPoints, motifs, tiled } from '../../wrap.js';
import { Cat } from './cat.js';
import { Costume } from './costume.js';
import { deskAct } from './desk.js';
import { dollAct } from './doll.js';
import { Letters } from './letters.js';
import { markingAct } from './marking.js';
import { type Act, type Board, type Company, HEART, type Hand, type Page, type Rival, glided, hang, pathOf, trim } from './parts.js';
import { peekAct } from './peek.js';

const act = (page: Page, company: Company): Act => {
  switch (page.view) {
    case 'peek': return peekAct(company, page.times);
    case 'costume': return dollAct(company);
    case 'marking': return markingAct(company, page);
    case 'desk': return deskAct(company, page);
  }
};

const open = ({ pages, rival }: Rival, env: Env) => (stage: Stage): Scene => {
  const { atlas, paper } = stage;
  const shared = { stage, env, rival, letters: new Letters(atlas, paper), cat: new Cat(atlas), donkey: new Donkey(atlas), costume: new Costume(atlas) };
  const acts = pages.map((page, i) => act(page, { ...shared, before: pages[i - 1], after: pages[i + 1] }));
  const boards: Board[] = [];
  let shape = '';
  let current = 0;

  const on = (b: Board, x: number, y: number): Point => [(x - b.x) / b.s, (y - b.y) / b.s];
  const ask = (what: 'tap' | 'grab', x: number, y: number): boolean => {
    const b = boards[current];
    return b !== undefined && (acts[current]?.[what]?.(...on(b, x, y)) ?? false);
  };

  return {
    frame: (f) => {
      const { hw, hh, pointer } = { hw: stage.hw, hh: stage.hh, pointer: f.pointer };
      current = Math.max(0, f.beat);
      const window = `${stage.width}|${stage.height}`;
      acts.forEach((a, i) => {
        const come = f.on[i] ?? 0;
        const go = f.on[i + 1] ?? 0;
        const from = boards[i];
        const there = hang(stage, a.crops());
        if (!from || window !== shape || stage.still || come <= 0 || go >= 1) boards[i] = there;
        else if (i === current) boards[i] = glided(stage, from, there, f.dt);
      });
      shape = window;

      // The pink floor stays where it is as long as anybody needs it.
      const level = (i: number): number => {
        const b = boards[i];
        const y = acts[i]?.floor;
        return b && y !== undefined ? b.y + (b.crop ? b.hem : y) * b.s : hh + 40;
      };
      const floor = acts.reduce((y, _, i) => (i ? lerp(y, level(i), settle(f.on[i] ?? 0)) : level(0)), hh + 40);
      if (floor < hh) paper.rect(0, floor + 1000, hw * 2 + 60, 2000, { c: INK.pink, z: 2, off: 3 });

      for (let i = acts.length - 1; i >= 0; i--) {
        const b = boards[i];
        const come = f.on[i] ?? 0;
        const go = f.on[i + 1] ?? 0;
        if (!b || (i > 0 && come <= 0) || go >= 1) continue;
        const [x, y] = on(b, pointer.x, pointer.y);
        const hand: Hand = { x, y, here: pointer.here, down: pointer.down };
        paper.push(b.x, b.y, 0, b.s);
        trim(paper, b);
        acts[i]?.draw({ f, b, hand, come, go, now: i === f.beat, next: boards[i + 1] });
        paper.pop();
        paper.clip();
      }
    },
    beat: (i) => acts[i]?.begin?.(),
    tap: (x, y) => ask('tap', x, y),
    grab: (x, y) => ask('grab', x, y),
  };
};

const look = { size: 'm', at: 'left', ink: 'beetroot', text: 'aubergine' } as const;

/** Taped shut again: middle, turn, length, width. */
const STRIPS = [[0.36, 0.3, -0.42, 520, 104], [0.86, 0.62, 0.95, 430, 96], [0.24, 0.84, 0.16, 360, 100]] as const;
const ROWS = 15;
/** One heart for each time, as long as they can be told apart. */
const COUNTED = 150;
const TOKEN: Thing = { parts: [{ ink: 'raspberry', d: pathOf(HEART.map(([x, y]) => [x * 4.6, y * 4.6 - 104])) }] };

const uncounted = (c: CanvasRenderingContext2D, size: number): void => {
  let i = 0;
  const pitch = size / ROWS;
  for (let row = 0; row < ROWS; row++) {
    const across = row % 2 ? 14 : 15;
    for (let n = 0; n < across; n++) {
      const ink = hash(i, 2) < 0.56 ? 'raspberry' : 'white';
      const [x, y] = [((n + (row % 2 ? 0.75 : 0.25)) / across) * size + (hash(i, 3) - 0.5) * 12, (row + 0.5) * pitch + (hash(i, 4) - 0.5) * 12];
      tiled(c, size, x, y, 40, () => {
        c.rotate((hash(i, 5) - 0.5) * 0.9);
        c.scale(1.08, 1.08);
        c.fillStyle = HEX[ink];
        fillPoints(c, HEART);
      });
      i++;
    }
  }
};

export const rival = (data: Rival, env: Env): Omit<Layer, 'id'> => {
  const { pages, rival: name } = data;
  const times = views(pages).page('peek')?.times ?? [];
  const told = typeof times === 'number' ? [{ label: name ?? env.say.rivalCat, n: times }] : times;
  const total = told.reduce((all, t) => all + t.n, 0);
  const counted = total > 0 && total <= COUNTED;
  return layer(data, env, { peek: look, costume: look, marking: look, desk: look }, {
    ground: 'lilac',
    open: open(data, env),
    plain: [
      ...(name ? [[env.say.rivalCat, name] as const] : []),
      ...told.map((t) => [t.label, env.number(t.n)] as const),
      ...pages.flatMap((page) => {
        if (page.view === 'marking') return [page.mark, ...(page.notes ?? [])].flatMap((text) => (text ? [[env.say.rivalPencil, text] as const] : []));
        if (page.view === 'desk') return ([[env.say.rivalMade, page.label], [env.say.rivalDonkey, page.motto]] as const).flatMap(([what, text]) => (text ? [[what, text] as const] : []));
        return [];
      }),
    ],
    wrapping: {
      face: 'pink',
      back: 'snow',
      tagInk: 'beetroot',
      meaning: counted ? (total > 1 ? `${env.number(total)} hearts, one for each time somebody else was asked. I did not put the tape on.` : 'One heart, for the one time somebody else was asked. I did not put the tape on.') : 'Hearts. I did not put the tape on.',
      paint: (c, size) => {
        if (counted) motifs(TOKEN, total, 'pink').paint(c, size);
        else uncounted(c, size);
        for (const [x, y, turn, long, wide] of STRIPS)
          tiled(c, size, x * size, y * size, long, () => {
            c.rotate(turn);
            c.globalAlpha = 0.62;
            c.fillStyle = HEX.straw;
            const end = (side: number): Point[] => Array.from({ length: 9 }, (_, k) => [side * (long / 2 - (k % 2) * 13), side * wide * (k / 8 - 0.5)] as const);
            fillPoints(c, [...end(1), ...end(-1)]);
            c.globalAlpha = 0.34;
            c.fillStyle = HEX.white;
            for (const [at, thick] of [[-0.44, 0.05], [0.18, 0.1]] as const) fillPoints(c, [[-long * 0.46, wide * at], [long * 0.46, wide * (at + 0.03)], [long * 0.46, wide * (at + thick)], [-long * 0.46, wide * (at + thick)]]);
          });
      },
    },
  });
};
