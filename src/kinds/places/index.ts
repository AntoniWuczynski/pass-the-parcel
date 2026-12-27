import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { layer, views } from '../../layer.js';
import { clamp, glide, lerp, wobble } from '../../math.js';
import { turning } from '../../turning.js';
import type { Layer, Stage } from '../../types.js';
import { airmail } from './airmail.js';
import { border } from './border.js';
import { island } from './island.js';
import { type Picture, SHEETS } from './picture.js';
import { Plane, type Pose, between, eased } from './plane.js';
import { postcard } from './postcard.js';
import { route } from './route.js';
import { Sea, water } from './sea.js';

type Places = Extract<Chapter, { readonly kind: 'places' }>;
type Page = Places['pages'][number];

const open = (data: Places, env: Env) => (stage: Stage): ReturnType<Layer['open']> => {
  const { paper, still } = stage;
  const sea = new Sea(stage);
  const plane = new Plane(stage);
  const draw = (page: Page): Picture => {
    switch (page.view) {
      case 'route': return route(stage, sea, page.stops);
      case 'island': return island(stage, env, page);
      case 'border': return border(stage, env, page);
      case 'postcard': return postcard(stage, env, page);
    }
  };
  const pictures = data.pages.map(draw);
  const turned = turning(stage, pictures.length);
  let last: Pose | null = null;
  let up = 0;

  return {
    frame: (f) => {
      const now = Math.max(0, f.beat);
      if (now !== up) pictures[up]?.left?.();
      up = now;
      const turns = turned(f);
      const each = (after: number): void => pictures.forEach((picture, i) => {
        const turn = turns[i];
        if (turn && (turn.here > 0 || i === 0) && turn.gone < 1) picture.draw(after, f, turn);
      });
      each(-1);
      for (let i = 0; i < SHEETS; i++) {
        const y = pictures.reduce((from, picture, n) => {
          const turn = turns[n];
          if (!turn) return from;
          const to = picture.sea(i, turn.room);
          return n ? lerp(from, to, glide(clamp(turn.here * 1.25 - i * 0.03))) : to;
        }, 0);
        sea.draw(i, y, f.t, { c: water(i / SHEETS) });
        each(i);
      }
      const at = pictures.reduce<Pose | null>((from, picture, i) => {
        const turn = turns[i];
        if (!turn || (from && turn.here <= 0)) return from;
        const to = picture.plane(f, turn);
        return from ? between(from, to, still ? 1 : glide(turn.here)) : to;
      }, null);
      if (!at) return;
      last = still || !last ? at : eased(last, at, f.dt);
      plane.draw(paper, last, clamp(last.r * 0.9 + (still ? 0 : wobble(f.t * 0.7, 9) * 0.08), -0.8, 0.8));
      each(SHEETS);
    },
    tap: (x, y) => pictures[up]?.tap?.(x, y) ?? false,
  };
};

/** What the pictures say, for a browser that cannot draw them. */
const told = (page: Page, env: Env): readonly (readonly [string, string])[] => {
  switch (page.view) {
    case 'route': return page.stops.map(({ name, when, note }) => [name, [when, note].filter(Boolean).join('. ')] as const);
    case 'island': return [...(page.sign ? [[page.sign, ''] as const] : []), ...(page.n ? [[env.say.placesUmbrellas, env.number(page.n)] as const] : [])];
    case 'border': return [[page.asks, page.answer ?? '']];
    case 'postcard': return [[[page.to, page.when].filter(Boolean).join(', '), page.text]];
  }
};

export const places = (data: Places, env: Env): Omit<Layer, 'id'> => {
  const stops = views(data.pages).page('route')?.stops;
  return layer(data, env, {
    route: { size: 'm', at: 'left', ink: 'white', text: 'white', accent: 'straw' },
    island: { size: 'm', at: 'left', ink: 'white', text: 'white', accent: 'straw' },
    border: { size: 'm', at: 'right', ink: 'white', text: 'white', accent: 'straw', ground: 'night' },
    postcard: { size: 'm', at: 'left', ink: 'white', text: 'white', accent: 'straw' },
  }, {
    ground: 'cornflower',
    open: open(data, env),
    plain: data.pages.flatMap((page) => told(page, env)),
    wrapping: {
      face: 'snow',
      back: 'snow',
      tagInk: 'cornflower',
      meaning: stops ? 'Airmail stripes, one for every leg of the journey. The further it was, the wider the stripe.' : 'Airmail stripes, for a letter this size.',
      paint: airmail(stops),
    },
  });
};
