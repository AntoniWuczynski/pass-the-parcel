import type { Chapter } from '../../content.js';
import { along, cut } from '../../cut.js';
import type { Env } from '../../env.js';
import { HEX } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { clamp, follow, glide, hash, lerp } from '../../math.js';
import { fill } from '../../say.js';
import type { Frame, Layer, Scene, Stage } from '../../types.js';
import { fillPoints, tiled } from '../../wrap.js';
import { MusicBox, type Stand } from './box.js';
import { Feather } from './feather.js';
import { Gift } from './gift.js';
import { Grid } from './grid.js';
import { type Outdoors, WayHome } from './home.js';
import { Replies } from './replies.js';
import type { Weather } from './schema.js';
import { Air, SEASONS, crest, motif } from './weather.js';

type Middle = Extract<Chapter, { readonly kind: 'middle' }>;
type View = Middle['pages'][number]['view'];

const outdoors = (view: View | undefined): Outdoors | undefined => (view === 'walk' || view === 'credits' || view === 'encore' ? view : undefined);

const mix = (a: Stand, b: Stand, t: number): Stand => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), size: lerp(a.size, b.size, t), sunk: lerp(a.sunk, b.sunk, t) });

const open = (data: Middle, env: Env, weather: Weather) => (stage: Stage): Scene => {
  const { atlas, paper, sound, still } = stage;
  const season = SEASONS[weather];
  const { page, now, begun, shown } = views(data.pages);
  const order = data.pages.map((p) => p.view);
  /** 0 while a page is up or yet to come, and 1 once the next one has taken over. */
  const over = (f: Frame, at: View): number => f.on[order.indexOf(at) + 1] ?? 0;
  const box = new MusicBox(atlas);
  const air = new Air(stage, weather);
  const feather = new Feather(stage);
  const boxes = page('grid');
  const grid = boxes ? new Grid(stage, env, season, boxes) : null;
  const inside = page('gift');
  const gift = inside ? new Gift(stage, season, feather, inside) : null;
  const cards = page('replies')?.cards;
  const replies = cards ? new Replies(stage, env, cards, season.air === 'night') : null;
  const home = order.some(outdoors) ? new WayHome(stage, env, weather, air, feather) : null;
  // One behind the box and one in front of its feet. Both crest at (0, 0).
  const banks = {
    back: cut(atlas, along('M -1300 74 C -900 30 -520 52 -220 14 C -120 0 -60 -10 10 -10 C 120 -10 240 14 420 22 C 700 34 900 10 1100 40 L 1100 1500 L -1300 1500 Z', 44, 2.2, 2), 560),
    front: cut(atlas, along('M -1300 130 C -860 96 -560 104 -260 62 C -150 40 -110 2 -20 0 C 70 -2 120 12 230 44 C 420 90 760 60 1100 104 L 1100 1500 L -1300 1500 Z', 40, 2.2, 6), 560),
  };
  let clock = 0;
  let flow = 1;
  let view: View = 'box';
  let up: View | undefined;

  /** How far the town is up. */
  const raisedBy = (f: Frame): number => Math.max(begun(f, 'walk'), begun(f, 'credits'), begun(f, 'encore'));

  /** Where the box stands on each page. On the others it is gone. */
  const stand = (at: View): Stand => {
    const { art, hh } = stage;
    if (at === 'box') return { x: art.x + art.w * 0.47, y: art.y + art.h * 0.7, size: Math.min(art.w * 0.52, art.h * 0.5, 380), sunk: 0 };
    if (at === 'grid' && grid) return grid.stand(stage, up === 'grid');
    if (at === 'gift' && gift) return gift.place;
    return { x: 0, y: hh * 2.2, size: 200, sunk: 0 };
  };

  /** `calm` clears the air for reading, `dusk` is for what falls at night. */
  const fall = (f: Frame, calm: number, dusk: number): void => air.fall(stage, clock, still ? 0.4 : 1 - 0.45 * glide(shown(f, 'gift')), f.pointer, dusk, calm);

  /** The box, and all the pages that happen around it. */
  const indoors = (f: Frame): void => {
    const { x, y, size, sunk } = box.place;
    // Far enough to the left, wherever the box stands.
    const s = Math.max(0.8, (stage.hw + Math.abs(x) + 40) / 1300);
    air.hang(stage, clock, f.pointer, y + sunk + 20, 1 - 0.6 * begun(f, 'replies'));
    gift?.behind();
    paper.put(banks.back, x, y - 6 + sunk, { c: season.banks[0], z: 5, s });
    grid?.draw(stage, f, up === 'grid', begun(f, 'grid'), over(f, 'grid'));
    // She is behind the box until it opens, and then she comes round to see what was in it.
    const peek = shown(f, 'box') + shown(f, 'grid');
    const [gx, gy, bird] = gift?.goose ?? [x, y, size];
    if (peek > 0) stage.goose(x - size * 0.24, y - size * lerp(-0.04, 0.46, peek), size * 0.6, { pose: 'peek', flip: true, z: 9, on: 5, r: Math.sin(box.handle) * 0.05 });
    box.behind(stage, 12);
    gift?.inside(box);
    box.shut(stage, 14);
    paper.put(banks.front, x, y - 2 + sunk, { c: season.banks[1], z: 20, on: 5, s, seed: 4 });
    air.lie(stage, 90, 0, (i) => {
      const dx = (hash(i, 11) * 2 - 1) * 900;
      return [x + dx * s, y + sunk + (crest(dx) + 16 + hash(i, 12) ** 1.6 * 330) * s, 0];
    });
    if (shown(f, 'gift') > 0) {
      const away = 1 - glide(begun(f, 'gift'));
      stage.goose(gx + away * stage.hw, gy - Math.abs(Math.sin(away * 14)) * size * 0.06, bird, { z: 22, on: 5 });
    }
    if (raisedBy(f) <= 0) fall(f, begun(f, 'replies'), 0);
    gift?.before(up === 'gift', begun(f, 'gift'), over(f, 'gift'));
    grid?.tell(stage, up === 'grid', begun(f, 'grid'), over(f, 'grid'));
    replies?.draw(f, up === 'replies', begun(f, 'replies'), over(f, 'replies'), feather);
    if (up === 'replies') feather.draw(40);
    if ((up === 'box' || up === 'gift') && f.bt > 0.8) {
      const hot = stage.spot('handle', env.say.middleHandle, x - size * 0.14, y - size * 0.28, size * 0.72, size * 0.56, () => box.nudge(stage));
      // It is the goose who says it, wherever she is.
      if (hot && up === 'box') stage.slip(env.say.middleHandle, x + size * 0.01, y - size * 0.96, { width: 240, side: 'right' });
      else if (hot) stage.slip(env.say.middleHandle, gx, gy - bird * 0.96, { width: 240 });
    }
  };

  return {
    beat: (i) => {
      const first = i === 0 && clock === 0;
      if (first) sound.restart();
      view = data.pages[i]?.view ?? 'box';
      sound.play();
      if (view === 'walk' || view === 'encore') sound.finish();
      home?.begin(outdoors(view));
    },
    frame: (f: Frame) => {
      up = f.beat >= 0 ? now(f) : undefined;
      // When the music stops, so does everything else. That is the game.
      const stopped = up === 'walk' && home?.arrived && (!sound.going || f.bt > 14);
      flow = still ? 0 : follow(flow, stopped ? 0 : 1, 3.2, f.dt);
      clock += f.dt * flow;
      gift?.arrange(up === 'gift', f.dt);
      box.place = data.pages.reduce<Stand>((at, page, i) => (i ? mix(at, stand(page.view), glide(f.on[i] ?? 0)) : stand(page.view)), stand('box'));
      const opened = up === 'gift' && f.bt > (order[0] === 'gift' ? 1.5 : 0.6);
      box.lid = still ? Number(opened) : follow(box.lid, Number(opened), 4.5, f.dt);
      if (!outdoors(up)) box.turn(stage, f, flow);
      gift?.move(f, box, up === 'gift', over(f, 'gift'));
      const raised = raisedBy(f);
      if (raised < 1) indoors(f);
      const dusk = weather === 'stars' ? 1 : glide(Math.max(begun(f, 'credits'), begun(f, 'encore')));
      if (raised <= 0) return;
      home?.draw(f, outdoors(up), raised, dusk, flow, clock);
      fall(f, begun(f, 'replies') * (1 - raised), dusk);
    },
    grab: (x, y) => {
      if (view === 'grid') return grid?.holding(stage, x, y) ?? false;
      return ((view === 'box' || view === 'gift') && box.grab(stage, x, y)) || (view === 'gift' && (gift?.grab(box, x, y) ?? false));
    },
    tap: (x, y) => (view === 'grid' && (grid?.holding(stage, x, y) ?? false)) || (view === 'gift' && (gift?.grab(box, x, y) ?? false)),
    dispose: () => {
      sound.stop();
      replies?.close();
    },
  };
};

const TUNES = {
  'auld-lang-syne': 'middleAuld', 'ode-to-joy': 'middleJoy', greensleeves: 'middleGreen', lullaby: 'middleLullaby', twinkle: 'middleTwinkle', 'jingle-bells': 'middleBells', lulajze: 'middleLulajze',
} as const satisfies Record<NonNullable<Env['tune']>, keyof Env['say']>;

/** What is true of every parcel, and then whatever is only true of this one. */
const credits = ({ say, year, tune = 'auld-lang-syne' }: Env, body: string | undefined, lines: readonly string[] = []): string =>
  [body ?? [say.middleCut, fill(say.middleMade, { year }), fill(say.middleTune, { tune: say[TUNES[tune]] })].join('\n\n'), lines.join('\n')].filter(Boolean).join('\n\n');

export const middle = (data: Middle, env: Env): Omit<Layer, 'id'> => {
  const weather = data.weather ?? 'snow';
  const { air, title, text, sky, hills: [, , foot] } = SEASONS[weather];
  const night = { ink: 'straw', text: 'white', ground: 'night' } as const;
  const pages = data.pages.map((p) => (p.view === 'credits' ? { ...p, body: credits(env, p.body, p.lines) } : p));
  const { page } = views(pages);
  const [grid, gift, replies] = [page('grid'), page('gift'), page('replies')];
  /** A few words go into the sky above the town. Many would fill the whole side, and then they start in the middle of it. */
  const at = (view: Outdoors): 'left' | 'high-left' => (`${page(view)?.title ?? ''}${page(view)?.body ?? ''}`.length > 180 ? 'left' : 'high-left');
  return layer({ ...data, pages }, env, {
    box: { size: 'm', at: 'left', ink: title, text, foot },
    grid: { size: 'xl', at: 'left', ink: title, text, foot },
    gift: { size: 'l', tallSize: 'm', at: 'left', ink: title, text, foot },
    replies: { size: 'm', tallSize: 's', at: 'left', share: 0.58, ink: title, text },
    walk: { size: 'l', tallSize: 'm', at: at('walk'), tall: 'bottom', ink: title, text, ground: sky, foot },
    credits: { size: 'm', at: at('credits'), tall: 'bottom', title: env.say.middleCredits, ...night },
    encore: { size: 'm', at: at('encore'), tall: 'bottom', title: env.say.middleEncore, body: env.say.middleWants, ...night },
  }, {
    ground: air,
    open: open(data, env, weather),
    plain: [
      ...(grid ? [[grid.label ?? '', env.number(grid.n)] as const] : []),
      ...[gift?.card ?? [], replies?.cards ?? []].flat().map((words) => ['', words] as const),
    ],
    wrapping: {
      face: 'poppy',
      back: 'snow',
      tagInk: 'poppy',
      meaning: { snow: 'One snowflake for each layer of the parcel. No two are folded alike.', leaves: 'One leaf for each layer of the parcel.', blossom: 'One flower for each layer of the parcel.', stars: 'One star for each layer of the parcel.' }[weather],
      paint: (c, size) => {
        const n = env.names.length;
        const inks = { snow: ['white'], leaves: ['straw', 'marigold', 'white', 'beetroot'], blossom: ['white', 'pink', 'tissue'], stars: ['straw', 'white', 'straw'] } as const;
        const rows = Math.max(2, Math.round(Math.sqrt(n * 1.2)));
        const reach = clamp(size / Math.sqrt(n) * 0.38, size * 0.08, size * 0.2);
        for (let i = 0, row = 0; row < rows; row++) {
          const many = Math.floor((n * (row + 1)) / rows) - Math.floor((n * row) / rows);
          for (let k = 0; k < many; k++, i++) {
            const x = ((k + 0.5 + (row % 2 ? 0.25 : -0.25)) / Math.max(1, many)) * size;
            const [whole, middle] = motif[weather](reach * (0.85 + hash(i, 3) * 0.3), i + 1);
            tiled(c, size, x, ((row + 0.5) / rows) * size, reach * 1.2, () => {
              c.rotate((hash(i, 5) - 0.5) * 1.2);
              c.fillStyle = HEX[inks[weather][i % inks[weather].length] ?? 'white'];
              if (whole) fillPoints(c, whole);
              c.fillStyle = HEX.poppy;
              if (middle) fillPoints(c, middle);
            });
          }
        }
      },
    },
  });
};
