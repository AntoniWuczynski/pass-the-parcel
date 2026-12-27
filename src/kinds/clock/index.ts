import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { settle } from '../../math.js';
import type { Beat, Frame, Layer, Stage } from '../../types.js';
import { Fence } from './fence.js';
import { hourly, minutes, teller } from './hours.js';
import { PLUMAGES, Rooster } from './rooster.js';
import { Room } from './room.js';
import { Row, mostlyDark } from './row.js';
import { Strip } from './strip.js';
import { Sun } from './sun.js';
import { paint } from './wrapping.js';

type Clock = Extract<Chapter, { readonly kind: 'clock' }>;
type View = Clock['pages'][number]['view'];

/** What is behind each picture. */
const grounds = (data: Clock): Readonly<Record<View, InkName>> => {
  const row = views(data.pages).page('roosters');
  return { roosters: row && mostlyDark(row.roosters) ? 'night' : 'sky', strip: 'sky', sun: 'sky', bed: 'night', awake: 'night' };
};

const open = (data: Clock, env: Env, ground: Readonly<Record<View, InkName>>) => (stage: Stage): ReturnType<Layer['open']> => {
  const { page, has, now } = views(data.pages);
  const order = data.pages.map((p) => p.view);
  const base = ground[order[0] ?? 'roosters'];
  const [told, panels, hours] = [page('roosters')?.roosters, page('strip')?.panels, page('sun') && env.counts?.hours];
  const rooster = new Rooster(stage.atlas);
  const fence = new Fence(stage);
  const row = told ? new Row(stage, env, told, ground.roosters, rooster, fence) : null;
  const hero = row && panels?.[0] ? row.nearest(minutes(panels[0].time)) : -1;
  const strip = panels ? new Strip(stage, env, panels, rooster, fence, row?.wears(hero) ?? PLUMAGES[6] ?? PLUMAGES[0]) : null;
  const sun = hours ? new Sun(stage, env, hours, data.name) : null;
  const room = has('bed') || has('awake') ? new Room(stage, env, page('bed'), page('awake'), data.name) : null;
  let showing: View | undefined;

  const sheet = (view: View, x: number): void => {
    const { hw, hh, paper } = stage;
    paper.rect(x, 0, hw * 2 + 60, hh * 2 + 60, { c: INK[ground[view]], z: 6 });
  };
  /** `on` runs up while a page comes and `gone` while it goes. */
  const pictures: Readonly<Record<View, (f: Frame, on: number, gone: number) => void>> = {
    roosters: (f, _, gone) => row?.draw(f, gone, strip && gone > 0 ? hero : -1),
    strip: (f, on, gone) => strip?.draw(f, on, gone, row?.perch(hero)),
    sun: (f, on) => sun?.draw(f, on, strip ? [0, 1, 2].map((i) => strip.sheet(i)) : [], showing === 'sun' && on > 0.9),
    bed: (f, on, gone) => room?.draw(f, on, gone, showing === 'bed'),
    // The two of them share a room, so it has been drawn already if they are both there.
    awake: (f, on) => { if (!has('bed') || on >= 1) room?.draw(f, on, 1, showing === 'awake'); },
  };

  return {
    frame: (f) => {
      showing = now(f);
      if (showing === 'roosters') row?.listen(f);
      if (showing === 'strip') strip?.listen(f);
      let covered = false;
      order.forEach((view, i) => {
        // The first page is there before its wrapping is off.
        const on = i ? f.on[i] ?? 0 : 1;
        const gone = f.on[i + 1] ?? 0;
        if (on <= 0 || gone >= 1) return;
        const before = order[i - 1];
        const other = before !== undefined && ground[before] !== ground[view];
        if (other && on < 1) sheet(view, (1 - settle(on)) * stage.hw * 2.2);
        else if (!covered && ground[view] !== base) sheet(view, 0);
        covered = true;
        pictures[view](f, on, gone);
      });
    },
    tap: (x, y) => showing === 'sun' && (sun?.tap(x, y) ?? false),
  };
};

/** What the times and hours say, for whoever cannot see them. */
const plain = (data: Clock, env: Env): NonNullable<Layer['plain']> => {
  const { page, has } = views(data.pages);
  const tell = teller(env);
  const bare = (text = ''): string => text.replace(/\*/g, '');
  const at = (time: string | undefined, what = ''): readonly (readonly [string, string])[] => (time ? [[tell(minutes(time)), what]] : what ? [[what, '']] : []);
  const [strip, bed, awake] = [page('strip'), page('bed'), page('awake')];
  return [
    ...(page('roosters')?.roosters ?? []).flatMap((r) => at(r.time, r.what)),
    ...(strip?.panels ?? []).flatMap((r) => at(r.time, r.what ?? bare(strip?.title))),
    ...(has('sun') ? hourly(env) : []).map((says) => [bare(says), ''] as const),
    ...(bed?.time ? at(bed.time, bare(bed.title)) : []),
    ...at(awake?.time, awake?.label ?? (awake?.time && bare(awake.title))),
  ];
};

export const clock = (data: Clock, env: Env): Omit<Layer, 'id'> => {
  const ground = grounds(data);
  const { page } = views(data.pages);
  const look = (view: View, size: 'xl' | 'l' | 'm', at: NonNullable<Beat['at']>): Beat =>
    ({ size, at, ...(ground[view] === 'night' ? { ink: 'straw', text: 'white' } : { ink: 'aubergine', text: 'aubergine' }), ground: ground[view] });
  const times = data.pages.flatMap((p) => (p.view === 'roosters' ? p.roosters.map((r) => r.time) : p.view === 'strip' ? p.panels.map((r) => r.time) : p.view === 'sun' ? [] : p.time ?? []));
  const hours = env.counts?.hours;
  return layer(data, env, {
    // A headline in two lines would cost the birds a good part of their sky.
    roosters: look('roosters', (page('roosters')?.title.length ?? 0) > 20 ? 'm' : 'l', 'top'),
    strip: look('strip', 'l', 'left'),
    sun: look('sun', 'l', 'left'),
    bed: look('bed', 'xl', 'right'),
    awake: look('awake', 'xl', 'right'),
  }, {
    ground: ground[data.pages[0]?.view ?? 'roosters'],
    open: open(data, env, ground),
    plain: plain(data, env),
    wrapping: {
      face: 'cornflower',
      back: 'snow',
      tagInk: 'night',
      meaning: hours ? 'One day, printed over and over. The longer the ray, the busier the hour.' : times.length ? 'The clocks stand at the times in this layer.' : 'Moons, because it was late.',
      paint: (c, size) => paint(c, size, hours, times.map(minutes)),
    },
  });
};
