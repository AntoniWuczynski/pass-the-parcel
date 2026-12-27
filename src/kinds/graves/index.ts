import type { Chapter } from '../../content.js';
import { cut, disc, pts } from '../../cut.js';
import type { Env } from '../../env.js';
import { layer, views } from '../../layer.js';
import { clamp, hash, lerp, settle, smooth } from '../../math.js';
import { fill } from '../../say.js';
import { edge } from '../../things/grounds.js';
import type { Layer, Stage } from '../../types.js';
import { ceremony } from './brief.js';
import { LEAF, LEAF_INK, graveyard } from './graveyard.js';
import { NIGHT } from './night.js';
import { Pile } from '../../pieces.js';
import { cutStones, ordinaryThing } from './stones.js';
import { parade } from './survivors.js';
import { graveside } from './visit.js';
import { wrapping } from './wrapping.js';
import { Yard } from './yard.js';

type Graves = Extract<Chapter, { readonly kind: 'graves' }>;

const open = (data: Graves, env: Env) => (stage: Stage): ReturnType<Layer['open']> => {
  const { atlas, paper } = stage;
  const { begun, page } = views(data.pages);
  const nth = (view: Graves['pages'][number]['view']): number => data.pages.findIndex((p) => p.view === view);
  const yard = new Yard(atlas);
  const stones = cutStones(stage, data.graves);

  const moon = cut(atlas, [disc(100, 21, 0.022, 4)], 240);
  const farther = cut(atlas, [pts('-1700,60 -1420,-10 -1180,-52 -960,-20 -760,-66 -520,-104 -300,-70 -80,-96 160,-128 420,-84 640,-110 900,-60 1200,-96 1450,-30 1700,20 1700,1500 -1700,1500')], 340);
  const nearer = cut(atlas, [pts('-1700,-40 -1400,-86 -1100,-40 -820,-8 -560,-50 -260,-20 40,30 380,-6 700,-54 1040,-10 1360,-70 1700,-20 1700,1500 -1700,1500')], 340);
  const leaf = cut(atlas, [LEAF], 30);

  const yardPage = nth('graveyard');
  const all = yardPage < 0 ? null : graveyard(stage, env, yard, data.graves, stones, yardPage);

  /** Finds a grave by its name, however carelessly that was typed. */
  const plain = (name: string): string => name.trim().toLowerCase();
  const find = (name: string): number => data.graves.findIndex((g) => plain(g.name) === plain(name));

  const pile = new Pile(atlas, paper);
  const [briefPage, visitPage, lastPage] = [nth('brief'), nth('visit'), nth('survivors')];
  const short = page('brief');
  const own = short && data.graves[find(short.name)]?.thing;
  const opening = short ? ceremony(stage, env, yard, pile, { ...short, things: short.things ?? (own === undefined ? [] : [own]) }) : null;

  const seen = page('visit');
  const dead = seen ? find(seen.name) : -1;
  // Without a thing to its name, the gravestone itself has to get up.
  const thing = seen?.thing ?? data.graves[dead]?.thing ?? ordinaryThing(data.graves.slice(0, Math.max(0, dead)).filter((g) => g.thing === undefined).length);
  const stone = seen && (stones[dead] ?? cutStones(stage, [{ name: seen.name }])[0]);
  const visit = seen && stone ? graveside(stage, env, yard, { name: seen.name, thing, giant: pile.add(thing, 640_000, 2.3), stone, says: seen.says }) : null;

  const alive = page('survivors');
  const last = alive ? parade(stage, env, yard, data.graves, stones, alive.things.map((t) => ({ ...t, put: pile.add(t.thing, 150_000, 1.25, edge(t.thing, 'straw')) })), seen ? { name: seen.name, thing, put: pile.add(thing, 60_000, 0.6) } : null) : null;
  pile.cut();

  return {
    tap: () => all?.hush() ?? false,
    beat: (b) => {
      all?.hush();
      if (b === briefPage) opening?.restart();
    },
    frame: (f) => {
      const { hw, hh, safe: room, tall } = stage;
      const walk = f.on.reduce((sum, on, b) => (b ? sum + settle(on ** 1.35) : 0), 0);
      const s = tall ? Math.min(room.w / 555, room.h / 668) : Math.min(room.w / 700, room.h / 788);
      const cx = room.x + room.w / 2;
      const cy = room.y + room.h / 2;
      const step = tall ? hw + 2100 : hw + 1540 + Math.abs(cx);
      const far = -walk * 170;
      const ground = tall ? cy - 120 * s : cy;
      paper.put(moon, cx + (tall ? 66 : 176) * s, cy - (tall ? 296 : 172) * s, { c: NIGHT.moon, z: 2, s: (tall ? 2.5 : 2.9) * s, shade: 0 });
      paper.put(farther, far * 0.6, ground - (tall ? 40 : 10) * s, { c: NIGHT.far, z: 4 });
      paper.put(nearer, far, ground + 70 * s, { c: NIGHT.hills, z: 6 });
      const near = (b: number): number => (b - walk) * step;

      if (all) {
        all.live(f);
        all.lamps(f, far, ground, s);
        const slide = near(yardPage);
        if (slide > -hw * 2 - 700) {
          all.draw(f, cx + slide, cy, s, clamp(room.w / s, 500, 1500), clamp(room.h / s, 520, 860));
        }
      }
      const dawn = begun(f, 'survivors');
      if (dawn > 0) last?.sky(f, f.beat === lastPage, room, dawn);
      if (!stage.still && dawn < 1) for (let i = 0; i < 3; i++) {
        const t = (f.t * (0.05 + i * 0.011) + hash(i, 2)) % 1;
        const down = lerp(-hh - 20, hh + 20, (t * 1.3 + hash(i)) % 1);
        const gone = tall ? smooth(down, room.y + room.h - 90, room.y + room.h - 30) : 0;
        paper.put(leaf, cx + (lerp(300, -340, t) + Math.sin(f.t * 1.1 + i * 2) * 26) * s, down, { c: LEAF_INK, a: 1 - gone, z: 24, r: f.t * 0.6 + i, rx: Math.sin(f.t * 1.4 + i) * 1.2, s: 0.9 });
      }
      const close = (b: number): boolean => Math.abs(near(b)) < step * 0.98;
      if (opening && close(briefPage)) opening.draw(f, f.beat === briefPage, near(briefPage), room);
      if (visit && close(visitPage)) visit.draw(f, f.beat === visitPage, near(visitPage), room);
      if (last && close(lastPage)) last.draw(f, f.beat === lastPage, near(lastPage), room, smooth(dawn));
    },
  };
};

export const graves = (data: Graves, env: Env): Omit<Layer, 'id'> => {
  const { page } = views(data.pages);
  const night = { size: 'l', at: 'left', ink: 'straw', text: 'white' } as const;
  const brief = page('brief');
  return layer(data, env, {
    graveyard: night,
    brief: night,
    visit: night,
    survivors: { size: 'l', at: 'left', ink: 'aubergine', text: 'aubergine', ground: 'pink' },
  }, {
    ground: 'night',
    open: open(data, env),
    plain: [
      ...data.graves.map((g) => [g.name, [g.years, g.words && fill(env.say.gravesSaid, { words: g.words })].filter(Boolean).join('. ')] as const),
      ...(brief ? [[brief.name, `${env.say.gravesBorn} ${brief.born}, ${env.say.gravesDied} ${brief.died}`] as const] : []),
      ...(page('survivors')?.things.map((t) => ['', t.name] as const) ?? []),
    ],
    wrapping: wrapping(data.graves.length),
  });
};
