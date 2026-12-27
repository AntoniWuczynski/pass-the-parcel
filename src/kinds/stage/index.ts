import type { Env } from '../../env.js';
import type { InkName } from '../../ink.js';
import { layer } from '../../layer.js';
import type { Layer } from '../../types.js';
import { type Data, SIZES, open, told } from './play.js';
import { small } from './wrapper.js';

const FLOORS: Readonly<Record<ReturnType<typeof told>[number]['backdrop'], InkName>> = { plain: 'marigold', hills: 'leaf', field: 'leaf', town: 'lilac', sea: 'straw', room: 'raspberry', space: 'snow' };

export const stage = (data: Data, env: Env): Omit<Layer, 'id'> => {
  const setting = { size: 'l', at: 'left', ink: 'white', accent: 'straw', text: 'white' } as const;
  const scenes = told(data);
  return layer(data, env, { one: setting, two: setting, three: setting, four: setting }, {
    ground: 'raspberry',
    open: open(data, env),
    plain: data.pages.flatMap((page) => [page.back, page.middle, page.front, page.person, page.donkey].flat()).flatMap((p) => (p?.says ? [['', p.says] as const] : [])),
    wrapping: {
      face: 'sky',
      back: 'snow',
      tagInk: 'beetroot',
      meaning: 'A small stage for every scene in this layer, with somebody already on it.',
      paint: small(scenes.map(({ page, backdrop, light }) => {
        const all = (['middle', 'back', 'front'] as const).flatMap((row) => page[row] ?? []);
        const largest = all.reduce<(typeof all)[number] | undefined>((a, b) => (!a || SIZES[b.size ?? 'normal'] > SIZES[a.size ?? 'normal'] ? b : a), undefined);
        return { thing: largest?.thing, floor: FLOORS[backdrop], light };
      })),
    },
  });
};
