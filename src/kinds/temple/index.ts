import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { layer } from '../../layer.js';
import { glide, lerp } from '../../math.js';
import { turning } from '../../turning.js';
import type { Layer, Stage } from '../../types.js';
import { bell, waited } from './bell.js';
import { columns } from './columns.js';
import { eater } from './eater.js';
import { printCoins } from './marble.js';
import type { Picture } from './picture.js';
import { stairs } from './stairs.js';

type Temple = Extract<Chapter, { readonly kind: 'temple' }>;
type Page = Temple['pages'][number];

/** How the blue paper hangs behind each picture. */
const HANGS: Readonly<Record<Page['view'], number>> = { eater: 0.014, columns: -0.012, bell: 0, stairs: 0.012 };

const open = (data: Temple, env: Env) => (stage: Stage): ReturnType<Layer['open']> => {
  const { paper } = stage;
  const draw = (page: Page): Picture => {
    switch (page.view) {
      case 'eater': return eater(stage, env, page);
      case 'columns': return columns(stage, env, page);
      case 'bell': return bell(stage, env, page);
      case 'stairs': return stairs(stage, env, page);
    }
  };
  const pictures = data.pages.map(draw);
  const turned = turning(stage, pictures.length);
  let up = 0;

  return {
    frame: (f) => {
      const { art, tall, hw, hh } = stage;
      const now = Math.max(0, f.beat);
      if (now !== up) pictures[up]?.left?.();
      up = now;
      const lean = data.pages.reduce((from, page, i) => lerp(from, HANGS[page.view], i ? glide(f.on[i] ?? 0) : 1), 0);
      const edge = tall ? -hw - 30 : art.x - 17;
      const low = tall ? art.y + art.h + 6 : hh + 40;
      paper.rect((edge + hw + 60) / 2, (low - hh - 60) / 2, hw + 60 - edge, low + hh + 60, { c: INK.cornflower, z: 2, r: tall ? lean * 0.6 : lean, off: 4 });
      turned(f).forEach((turn, i) => {
        if ((turn.here > 0 || i === 0) && turn.gone < 1) pictures[i]?.draw(f, turn);
      });
    },
    grab: (x, y) => pictures[up]?.grab?.(x, y) ?? false,
    tap: (x, y) => pictures[up]?.tap?.(x, y) ?? false,
  };
};

/** What the pictures say, for a browser that cannot draw them. */
const told = (page: Page, env: Env): readonly (readonly [string, string])[] => {
  switch (page.view) {
    case 'eater': return page.jar || page.n ? [[page.jar ?? '', page.n ? env.number(page.n) : '']] : [];
    case 'columns': return page.columns.map(({ label, n, say }) => [label, say ?? env.number(n)] as const);
    case 'bell': {
      const { days, dated } = waited(page, env);
      return [...(page.label ? [[page.label, ''] as const] : []), ...[0, days].map((day) => [`${env.say.templeDay} ${env.number(day)}`, dated(day)] as const)];
    }
    case 'stairs': return [[page.label ?? '', `${env.number(Math.min(page.n, page.of))} / ${env.number(page.of)}`]];
  }
};

/** The numbers in the chapter that could be paid out on a sheet of wrapping paper. */
const sums = (page: Page, env: Env): readonly (readonly [number, string])[] => {
  switch (page.view) {
    case 'bell': return [[waited(page, env).days, 'days of waiting']];
    case 'stairs': return [[page.of, 'steps']];
    case 'eater': return page.n ? [[page.n, 'that got eaten']] : [];
    case 'columns': return [];
  }
};

export const temple = (data: Temple, env: Env): Omit<Layer, 'id'> => {
  const look = { size: 'm', at: 'left', ink: 'poppy', text: 'aubergine', accent: 'cornflower' } as const;
  // Fewer would look like a mistake, and more like a stain.
  const [sum] = (['bell', 'stairs', 'eater'] as const).flatMap((view) => data.pages.filter((page) => page.view === view)).flatMap((page) => sums(page, env)).filter(([n]) => n >= 12 && n <= 240);
  return layer(data, env, { eater: look, columns: look, bell: look, stairs: look }, {
    ground: 'straw',
    open: open(data, env),
    plain: data.pages.flatMap((page) => told(page, env)),
    wrapping: {
      face: 'bottle',
      back: 'snow',
      tagInk: 'bottle',
      meaning: sum ? `${sum[0]} gold coins, for the ${sum[0]} ${sum[1]}.` : 'Gold coins. None of them is worth anything.',
      paint: printCoins(sum?.[0] ?? 60),
    },
  });
};
