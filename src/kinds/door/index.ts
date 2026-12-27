import { Donkey, Person } from '../../cast.js';
import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { layer, views } from '../../layer.js';
import { clamp, follow, glide, leave, lerp, settle, smooth, span } from '../../math.js';
import { fill } from '../../say.js';
import { edge } from '../../things/grounds.js';
import type { Frame, Layer, Rect, Stage } from '../../types.js';
import { Limbs } from '../../alive.js';
import { Pile } from '../../pieces.js';
import { paperwork } from './ajar.js';
import { DARK, OUT, blackout } from './blackout.js';
import { type Crew, HANDOVER, type Now, type Shot, between, door as leafAndFlaps, front, inside, jolt, lamp, shot, sign, touch, wall } from './house.js';
import { firstNight } from './locked.js';
import { LOCKS, drawLocks } from './locks.js';
import { DOOR, Leaf, cutParts } from './parts.js';
import { party as dance } from './party.js';
import { wrapping } from './wrapping.js';

type Door = Extract<Chapter, { readonly kind: 'door' }>;
type View = Door['pages'][number]['view'];

const STORY: readonly View[] = ['locked', 'ajar', 'party', 'blackout'];
/** What has to be in the picture on every page: from the left, to the right, from the top, to the bottom. */
const FRAMES: Readonly<Record<View, readonly [number, number, number, number]>> = {
  locked: [-62, 752, -704, 112],
  ajar: [-62, 752, -704, 112],
  party: [-62, 768, -704, 118],
  blackout: [-70, 984, -1118, 300],
};

/** The paper on the ground needs room above the words, if those are at the bottom. */
const LOW = [-62, 752, -650, 172] as const;
/** The smaller the picture, the closer the camera has to be for the terms, down to where the paper hangs. Sizes in CSS pixels to a unit. */
const CLOSE = { top: -578, from: 0.52, to: 0.36 } as const;

const open = (data: Door, env: Env, count: number) => (stage: Stage): ReturnType<Layer['open']> => {
  const { atlas, paper, sound, still } = stage;
  const { page, begun, has } = views(data.pages);
  const p = cutParts(atlas);
  const leaf = new Leaf(paper, atlas);
  const donkey = new Donkey(atlas);
  const crew: Crew = { stage, env, p, leaf, donkey, person: new Person(atlas, env.person), limbs: new Limbs(atlas) };
  const board = sign(stage, data.pages.map((d) => d.plate));
  const pile = new Pile(atlas, paper);
  const guilty = page('blackout')?.culprit;
  const did = guilty ? { thing: guilty, put: pile.add(guilty, 520_000, 2, edge(guilty, 'straw')) } : null;
  pile.cut();

  /** The donkey is on every page. If somebody else puts the light out, it stays where it is until then. */
  const until = (view: View): number => (data.pages[data.pages.findIndex((d) => d.view === view) + 1]?.view === 'blackout' && did ? 1 : HANDOVER);
  const strict = page('ajar')?.terms;
  const night = firstNight(crew, count);
  const papers = paperwork(crew, strict, until('ajar'));
  const disco = dance(crew, until('party'));
  const dark = blackout(crew, did, has('party'));

  /** The locks this door has, counted from the top. */
  const mine = LOCKS.flatMap((lock, i) => (lock.nth <= count ? [i] : []));
  const unlocked = new Float32Array(LOCKS.length);
  const lift = new Float32Array(LOCKS.length);
  const tried = new Float32Array(LOCKS.length).fill(-99);
  let clock = 0;
  let rapped = -99;
  let flashed = -99;
  let heard: readonly [beat: number, bt: number] = [-1, 0];
  let porch: Shot & { readonly shut: boolean } = { x: 0, y: 0, k: 1, shut: false };

  const starts = STORY.map((_, i) => data.pages.findIndex((d) => STORY.indexOf(d.view) >= i));
  /** How far the story has come to a page, or past the place where it would have been. */
  const reached = (f: Frame, view: View): number => {
    const i = starts[STORY.indexOf(view)] ?? -1;
    return i < 0 ? 0 : i === 0 ? 1 : f.on[i] ?? 0;
  };

  const listen = (f: Frame, view: View | undefined): void => {
    const from = heard[0] === f.beat ? heard[1] : -1;
    heard = [f.beat, f.bt];
    const at = (when: number, kind: 'stamp' | 'click' | 'flutter'): void => {
      if (from < when && f.bt >= when) sound.hit(kind);
    };
    if (still || f.beat < 0) return;
    if (view === 'locked') night.sounds(at);
    if (view === 'blackout') at(DARK, 'click');
  };

  /** She keeps the paper from blowing away, dances, and when it gets late she goes upstairs for a torch. */
  const bird = ({ f, away }: Now, up: View | undefined, came: number, danced: number): void => {
    if (came <= 0 || away >= 1 || up === 'locked') return;
    const beside = has('ajar') ? smooth(danced) : 1;
    const [x, y] = [lerp(18, 60, beside) - (1 - settle(came)) * 420, lerp(118, 98, beside)];
    if (away > 0) return stage.goose(lerp(x, 190, away), lerp(y, -900, away), 150, { pose: 'fly', flip: true, r: -0.5, z: 60 });
    const step = still ? 0 : Math.sin(Math.floor(f.t * 12) / 12 * 5.4) * beside;
    stage.goose(x, y - Math.abs(step) * 9, 132, { flip: true, r: step * 0.07, z: 20, on: came < 1 ? 0 : 6 });
  };

  const frame = (f: Frame): void => {
    clock += f.dt;
    const { hw, hh, safe, art, tall } = stage;
    const view = data.pages[Math.max(0, f.beat)]?.view;
    const up = f.beat < 0 ? undefined : view;
    listen(f, view);
    const bt = f.beat < 0 ? 0 : f.bt;
    const [on1, on2, on3] = [reached(f, 'ajar'), reached(f, 'party'), reached(f, 'blackout')];
    const [ajar, party, away] = [glide(on1), glide(on2), glide(on3)];

    // The camera. On a tall page it may use the margins, because nothing but wall is there.
    const space: Rect = tall ? { x: -hw + 4, y: safe.y, w: hw * 2 - 8, h: art.y + art.h - safe.y } : safe;
    const [left, right, top, bottom] = tall ? LOW : FRAMES.ajar;
    const small = strict ? smooth(shot(space, LOW).k * stage.view.k, CLOSE.from, CLOSE.to) : 0;
    const first = between(shot(space, FRAMES.locked), shot(space, [left, right, lerp(top, CLOSE.top, small), bottom]), ajar);
    const { x: ox, y: oy, k } = between(between(first, shot(space, FRAMES.party), party), shot(space, FRAMES.blackout), away);

    const waiting = view === 'locked';
    const flash = clock - flashed < 0.5;
    const out = up !== 'blackout' ? (view === 'blackout' ? 0 : on3) : still || bt > OUT || (bt > DARK && bt < DARK + 0.06) ? 1 : 0;
    const angle = lerp(lerp(waiting ? night.swing(bt) : 0, 0.72, ajar), 1.2, party);
    leaf.open(angle, k);
    const edge = leaf.seen(DOOR.w, -480, ox, oy, stage.view.k)[0];
    const slammed = waiting ? night.slammed(bt) : 0;
    const shake = still ? 0 : Math.max(jolt(clock - rapped) * 0.6, slammed, ...Array.from(tried, (at) => jolt(clock - at - 0.62) * 0.7));
    const now: Now = {
      f, bt, ajar, party, away, angle, dark: flash ? 0 : out, gap: (edge + DOOR.w) / 2, knock: still ? 0 : Math.max(jolt(clock - rapped), slammed),
      edges: { left: (-hw - ox) / k - 20, right: (hw - ox) / k + 20, top: (-hh - oy) / k - 20, bottom: (hh - oy) / k + 20 },
      room: { x: (space.x - ox) / k, y: (space.y - oy) / k, w: space.w / k, h: space.h / k },
    };
    porch = { x: ox, y: oy, k, shut: waiting && f.beat >= 0 && night.closed(bt) };

    const paging = (v: View): readonly [on: number, off: number] => {
      const next = data.pages.findIndex((q) => STORY.indexOf(q.view) > STORY.indexOf(v));
      const off = f.on[next] ?? 0;
      // Nobody is gone before the light is.
      return [begun(f, v), data.pages[next]?.view === 'blackout' && bt < OUT ? Math.min(off, 0.999) : off];
    };
    const [signOn, signOff] = paging('ajar');
    const [danceOn, danceOff] = paging('party');
    const darkOn = has('blackout') ? on3 : 0;
    const [, nightOff] = paging('locked');

    paper.push(ox + shake * 5, oy + shake * 2, 0, k);
    wall(crew, now);
    if (danceOn > 0) disco.light(now, danceOn);
    inside(crew, now, () => {
      if (signOn > 0) {
        papers.behind(now, signOn, signOff);
        papers.entering(now, signOff);
      }
    });
    const slot = waiting ? night.slot(now) : 0;
    const cat = up === 'locked' && angle < 0.02 ? night.cat(now) : 0;
    leafAndFlaps(crew, now, slot, () => night.eyes(now), cat, () => night.goose(now));
    front(crew, now);

    mine.forEach((i, n) => {
      const since = clock - (tried[i] ?? -99);
      const tapped = smooth(since, 0, 0.14) * (1 - leave(span(since, 0.5, 0.62)));
      // The chain stays on for as long as the door is only ajar.
      const freed = LOCKS[i]?.nth === 2 ? 0 : smooth(on1, 0, 0.35);
      unlocked[i] = Math.max(waiting ? 1 - night.shut(n, bt) : 0, tapped, freed);
    });
    drawLocks({ paper, leaf, p, state: {
      open: unlocked, lift, sway: still ? 0 : Math.sin(f.t * 1.7) * 0.05, barDown: smooth(on1, 0.05, 0.4), chainOff: smooth(on2, 0, 0.4), chainAt: leaf.seen(222, -590, ox, oy, stage.view.k),
    } }, mine);
    lamp(crew, now.dark);
    if (now.dark <= 0) board.draw(f);

    if (has('locked') && nightOff < 1) {
      const x = 552 + (still ? 0 : slammed * 26);
      if (nightOff === 0 || (!has('ajar') && nightOff < until('locked'))) donkey.draw(paper, lerp(x, 562, smooth(nightOff, 0, 0.5)), 52, 330, f.t, { flip: true, ears: -1, nod: lerp(0.24, -0.16, night.watched(bt)), lids: 0.25, z: 22 });
      night.parcel(now, x, leave(span(nightOff, 0.2, 0.6)));
    }
    if (signOn > 0 && signOff < 1) papers.draw(now, signOn, signOff, up === 'ajar');
    if (danceOn > 0) disco.draw(now, danceOn, danceOff, up === 'party');
    bird(now, up, Math.max(signOn, danceOn), danceOn);
    if (darkOn > 0) {
      dark.dim(now, darkOn, up === 'blackout');
      // White on black can still be read.
      if (now.dark > 0) board.draw(f);
      dark.draw(now, darkOn, flash ? 1 : 0, up === 'blackout', () => {
        flashed = clock;
        sound.hit('click');
      });
    }

    if (up === 'locked' && angle < 0.02) mine.forEach((i, n) => {
      const [x, y, w, h] = LOCKS[i]?.at ?? [0, 0, 1, 1];
      const hot = touch(stage, `lock-${n}`, fill(env.say.doorLock, { n: env.number(n + 1) }), x, y, w, h, () => {
        tried[i] = clock;
        sound.hit('click');
      });
      lift[i] = follow(lift[i] ?? 0, hot ? 1 : 0, 12, f.dt);
    });
    else lift.fill(0);
    paper.pop();
  };

  return {
    frame,
    // Between two locks there is still a door to knock on.
    tap: (x, y) => {
      const [u, v] = [(x - porch.x) / porch.k, (y - porch.y) / porch.k];
      if (!porch.shut || u !== clamp(u, -45, 445) || v !== clamp(v, -DOOR.h, 0)) return false;
      rapped = clock;
      sound.hit('tap');
      return true;
    },
  };
};

export const door = (data: Door, env: Env): Omit<Layer, 'id'> => {
  const { page } = views(data.pages);
  const locks = page('locked')?.locks ?? LOCKS.length;
  const look = { size: 'l', at: 'left', ink: 'straw', text: 'white' } as const;
  // A very long word has to shrink so far that the text below it would shrink as well.
  const long = /[^\s*]{10}/u.test(page('party')?.title ?? '');
  return layer(data, env, {
    locked: look,
    ajar: { ...look, tallSize: 'm' },
    party: { ...look, size: long ? 'l' : 'xl', tallSize: 'l', ground: 'night' },
    blackout: { ...look, tallSize: 'm', ground: 'night' },
  }, {
    ground: 'beetroot',
    open: open(data, env, locks),
    plain: [
      ...data.pages.flatMap((d) => (d.plate ? [['', d.plate] as const] : [])),
      ...(page('ajar')?.terms ?? []).map((t) => ['', t] as const),
    ],
    wrapping: wrapping(locks),
  });
};
