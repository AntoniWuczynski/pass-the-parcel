import type { Chapter } from '../../content.js';
import { cut, disc } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { type Point, glide, leave, lerp, mix3, settle, smooth, span } from '../../math.js';
import type { Frame, Layer, Stage } from '../../types.js';
import { Cabinet } from './cabinet.js';
import { type Place, type Room, type Turn, aloft, between, passOn, room } from './common.js';
import { openNight } from './drawers.js';
import { openEnvelopes } from './envelopes.js';
import { openMeadow } from './meadow.js';
import { Flock, paintMoths } from './moths.js';
import { openOffice } from './office.js';

type Dreams = Extract<Chapter, { readonly kind: 'dreams' }>;
type View = Dreams['pages'][number]['view'];

/** Enough for sixty copies of a note, one of them held up by four. */
const MOTHS = 64;
const nowhere: Place = { x: 0, y: 0, s: 1 };
const nothing: Point = [0, 0];

const open = (data: Dreams, env: Env) => (stage: Stage): ReturnType<Layer['open']> => {
  const { atlas, paper } = stage;
  const { page, has, begun } = views(data.pages);
  const first = data.pages[0]?.view;
  const flock = new Flock(stage, MOTHS);
  const touch = passOn(stage);
  const drawers = page('drawers')?.drawers ?? [];
  const cabinet = new Cabinet(stage, drawers);
  const night = has('drawers') ? openNight(stage, env, cabinet, flock, drawers) : null;
  const herd = page('sheep');
  const meadow = herd ? openMeadow(stage, env, cabinet, herd) : null;
  const mail = page('envelopes');
  const order = page('cake');
  const office = order ? openOffice(stage, env, order) : null;
  const post = mail ? openEnvelopes(stage, env, flock, mail.who ?? env.name, mail.letters ?? []) : null;
  let now = first;
  const disk = cut(atlas, [disc(100, 15, 0.035, 12)], 260);
  const crater = cut(atlas, [disc(20, 8, 0.12, 4)], 50);

  const turn = (f: Frame, view: View): Turn => {
    const i = data.pages.findIndex((p) => p.view === view);
    return { come: view === first ? 1 : begun(f, view), gone: f.on[i + 1] ?? 0, now: Math.max(f.beat, 0) === i };
  };

  const drawMoon = ({ x, y, s }: Place): void => {
    paper.push(x, y, 0.1, s);
    paper.put(disk, 0, 0, { c: INK.lilac, z: 4 });
    for (const [cx, cy, k] of [[-52, -38, 1.1], [58, 34, 0.8], [40, -62, 0.5]] as const) paper.put(crater, cx, cy, { c: mix3(INK.lilac, INK.night, 0.13), s: k, z: 4.4, on: 4, shade: 0.4, r: k });
    paper.pop();
  };

  /** From one picture to the next the moon moves as well. */
  const moonAt = (f: Frame, at: Room): Place => {
    const places: Readonly<Record<View, () => Place>> = {
      drawers: () => night?.layout(at).moon ?? nowhere,
      sheep: () => meadow?.layout(at).moon ?? nowhere,
      envelopes: () => ({ x: at.cx - 60 * at.s, y: -at.hh - 300, s: 1.5 * at.s }),
      cake: () => office?.moon(office.room(at)) ?? nowhere,
    };
    return data.pages.reduce((moon, { view }, i) => (i ? between(moon, places[view](), glide(f.on[i] ?? 0)) : places[view]()), nowhere);
  };

  /** The cabinet lies in bed in one picture and sits on a chair in the next, and it has to get from one to the other. */
  const drawCabinet = (f: Frame, at: Room, asleep: Turn, counting: Turn, low: number): void => {
    const lying = night?.pose(f);
    const chair = meadow?.layout(at).cabinet;
    if (lying && !(meadow && counting.come > 0)) {
      cabinet.draw({ ...lying.at, y: lying.at.y + leave(asleep.gone) * at.hh * 1.8 }, lying);
      return;
    }
    if (!meadow || !chair || counting.gone >= 1) return;
    const sitting = meadow.pose(f);
    if (!lying) {
      cabinet.draw({ ...chair, y: chair.y + low }, sitting);
      return;
    }
    const t = glide(counting.come);
    const place = between(lying.at, chair, t);
    const mixed = (a = 0, b = 0): number => lerp(a, b, t);
    const [a, b] = [lying.lids ?? [1, 1], sitting.lids ?? [1, 1]];
    cabinet.draw({ ...place, y: place.y + (t < 1 ? 0 : low) }, {
      yaw: mixed(lying.yaw, sitting.yaw), lean: mixed(lying.lean, sitting.lean), snore: mixed(lying.snore, sitting.snore),
      open: mixed(lying.open, 0), side: lying.side ?? 1, out: (i) => mixed(lying.out?.(i), 0),
      lids: [mixed(a[0], b[0]), mixed(a[1], b[1])], look: sitting.look ?? [0, 0],
      arm: (sitting.arm ?? 0) * smooth(t, 0.6, 1), mark: sitting.mark ?? 0, z: 8,
    });
  };

  /** The top drawer of the cabinet, wherever that is on the page before the envelopes. */
  const drawerAt = (at: Room, before: View | undefined): Point => {
    const c = before === 'sheep' ? meadow?.layout(at).cabinet : before === 'drawers' ? night?.layout(at).bed : undefined;
    return c ? [c.x, c.y + cabinet.middle(-1) * c.s] : [at.cx, at.art.y + at.art.h / 2];
  };

  let pressed = 0;
  let last: Frame | null = null;

  return {
    frame: (f) => {
      const at = room(stage);
      const { hh, s } = at;
      const { pointer: p } = f;
      pressed = p.down ? pressed + f.dt : 0;
      last = f;
      const bureau = office?.room(at) ?? at;
      const [asleep, counting, unfolding, working] = [turn(f, 'drawers'), turn(f, 'sheep'), turn(f, 'envelopes'), turn(f, 'cake')];
      const moon = moonAt(f, at);
      night?.think(f, at, moon, asleep);
      meadow?.think(f, at, counting);
      post?.think(f, unfolding);
      office?.think(f, bureau, working);
      flock.fly(f.dt, p, night && asleep.now && night.company() < 0.5 ? 150 * s : 0, (i, to) => {
        if (night && asleep.now) night.goal(i, to, f, at, moon);
        else if (meadow && counting.now) meadow.goal(i, to, at, moon);
        else if (office && working.now) office.goal(i, to, f, bureau, moon);
        else [to.x, to.y, to.size] = [...aloft(at, stage, i), 40 * s];
      });
      // How far below its place the meadow is.
      const low = (1 - settle(counting.come)) * hh * 1.1 + leave(span(counting.gone, 0, 0.62)) * hh * 1.9;
      const outside = !meadow || counting.come <= 0 || counting.gone >= 0.62;
      const behind = (): void => flock.draw(f.t, 'behind');
      if (!office || working.come <= 0) behind();
      if (moon.y > -hh - 200 * s) drawMoon(moon);
      if (!outside) meadow.behind(f, at, low);
      night?.under(at, asleep);
      if (!outside) meadow.chair(at, low);
      drawCabinet(f, at, asleep, counting, low);
      night?.covers(f, at, asleep);
      if (!outside) meadow.ahead(f, at, counting, moon, low, touch);
      office?.draw(f, bureau, working, moon, behind);
      flock.draw(f.t, 'before', night?.carry);
      if (!outside) meadow.ribbon(at, moon, low);
      post?.draw(f, at, unfolding, drawerAt(at, data.pages[data.pages.findIndex((p) => p.view === 'envelopes') - 1]?.view), office?.tray(bureau) ?? nothing);
      night?.note();
      flock.draw(f.t, 'above');
      if (asleep.now) night?.buttons(f, touch);
      if (counting.now) meadow?.buttons(at, touch);
      if (unfolding.now) post?.buttons(f, at, touch);
      if (working.now) office?.buttons(bureau, touch);
    },
    grab: (x, y) => (now === 'drawers' ? night?.grab(x, y) : now === 'envelopes' ? post?.grab(room(stage), x, y) : now === 'cake' ? office?.grab(office.room(room(stage)), x, y) : false) ?? false,
    tap: (x, y) => {
      if (pressed > 0.45) return true;
      const at = room(stage);
      const kept = (now === 'drawers' ? night?.tap(x, y) : now === 'sheep' ? meadow?.tap(at, x, y) : now === 'envelopes' && last ? post?.tap(last, at, x, y) : now === 'cake' ? office?.tap(office.room(at), x, y) : false) ?? false;
      if (kept) touch.tapped();
      return kept;
    },
    beat: (i) => { now = data.pages[i]?.view ?? now; },
    dispose: touch.stop,
  };
};

export const dreams = (data: Dreams, env: Env): Omit<Layer, 'id'> => {
  const { page } = views(data.pages);
  const sheep = page('sheep');
  const counted = sheep && sheep.n >= 5 && sheep.n <= 120 ? sheep.n : 0;
  return layer(data, env, {
    drawers: { size: 'l', at: 'left', ink: 'straw', text: 'white' },
    sheep: { size: 'l', at: 'left', ink: 'straw', text: 'white' },
    envelopes: { size: 'm', at: 'left', ink: 'straw', text: 'white' },
    cake: { size: 'l', at: 'left', ink: 'straw', text: 'white' },
  }, {
    ground: 'petrol',
    open: open(data, env),
    plain: [
      ...(page('drawers')?.drawers ?? []).map(({ label, note = '' }) => [label, note] as const),
      ...(sheep ? [[sheep.label ?? '', env.number(sheep.n)] as const] : []),
      ...(page('envelopes')?.letters ?? []).map((l) => ['', l] as const),
      ...(page('cake') ? [['', page('cake')?.label ?? ''] as const] : []),
    ],
    wrapping: {
      face: 'lilac',
      back: 'snow',
      tagInk: 'aubergine',
      meaning: counted ? 'Moths, one for each sheep in here.' : 'Moths. Nobody has counted them.',
      paint: paintMoths(counted || 48),
    },
  });
};
