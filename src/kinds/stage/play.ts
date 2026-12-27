import { Donkey, Person } from '../../cast.js';
import type { Chapter } from '../../content.js';
import { cut, disc } from '../../cut.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { clamp, follow, hash, leave, mix3, settle, smooth, span, wobble } from '../../math.js';
import { FOCAL, type Paper } from '../../paper.js';
import type { Thing } from '../../things/things.js';
import type { Frame, Layer, Rect, Stage } from '../../types.js';
import { handles } from '../../handles.js';
import { act as perform } from './acting.js';
import { type Actor, type Piece, type Place, type Row, type Troupe, block, isActor, isCrowd } from './blocking.js';
import { plain, room, sea, space } from './elsewhere.js';
import { Flat, type Loose, printAll } from './flats.js';
import { GABLE, House, OVER, TOWER, UNDER } from './house.js';
import { field, hills, town } from './land.js';
import { type Air, LIGHTS, type Light, type Mood, air } from './light.js';
import { type Scenery, Sky, strings } from './scenery.js';

export type Data = Extract<Chapter, { readonly kind: 'stage' }>;

const SETS = { plain, hills, field, town, sea, room, space } as const;
type Backdrop = keyof typeof SETS;
export const SIZES = { small: 0.5, normal: 1, big: 1.6, huge: 2.4 } as const;
export const ROWS = ['back', 'middle', 'front'] as const;
/** Where nobody would put a coat on. */
const INDOORS: readonly Backdrop[] = ['plain', 'room', 'sea', 'space', 'field'];

/** Seconds to change from one scene to the next. */
const CHANGE = 2.2;
const HIGH = 600 + OVER + UNDER;
const HOP = 0.55;

/** The scenes with the backdrop and the light filled in. What is left out stays as it was in the scene before. */
export const told = (data: Data): readonly { readonly page: Data['pages'][number]; readonly backdrop: Backdrop; readonly light: Light }[] => {
  let [backdrop, light]: [Backdrop, Light] = ['plain', 'day'];
  return data.pages.map((page) => {
    [backdrop, light] = [page.backdrop ?? backdrop, page.light ?? light];
    return { page, backdrop, light };
  });
};

const troupe = (page: Data['pages'][number], flat: (thing: Thing, flip: boolean) => Flat): Troupe => ({
  pieces: ROWS.flatMap((name, row) => (page[name] ?? []).map((p): Piece => ({
    flat: flat(p.thing, p.flip ?? false), row, size: SIZES[p.size ?? 'normal'], n: p.n ?? 1, moves: p.moves ?? 'still', says: p.says,
  }))),
  actors: (['person', 'donkey'] as const).flatMap((name): readonly Actor[] => {
    const part = page[name];
    return part ? [{ name, where: part.where ?? (name === 'person' ? 'left' : 'right'), does: part.does ?? 'stand', says: part.says }] : [];
  }),
});

/** Neighbouring scenes with the same scenery share it. */
interface Run {
  readonly set: Scenery;
  readonly from: number;
  readonly to: number;
}

/** A box by its middle, in scene units. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Something that can be touched. */
interface Hit extends Box {
  readonly key: string;
  /** The figure itself and where it stands, if it is only one. */
  readonly card: { readonly flat: Flat; readonly x: number; readonly y: number; readonly s: number; readonly r: number } | null;
}

const within = (x: number, y: number) => (b: Box): boolean => Math.abs(b.x - x) < b.w / 2 && Math.abs(b.y - y) < b.h / 2;
const touches = (x: number, y: number, miss: number) => ({ card }: Hit): boolean => {
  if (!card) return true;
  const [dx, dy, cos, sin] = [(x - card.x) / card.s, (y - card.y) / card.s, Math.cos(card.r), Math.sin(card.r)];
  return card.flat.under(dx * cos + dy * sin, dy * cos - dx * sin, miss);
};

export const open = (data: Data, env: Env) => (stage: Stage): ReturnType<Layer['open']> => {
  const { atlas, sound, still } = stage;
  const flats = new Map<string, Flat>();
  const known = (thing: Thing, flip: boolean): Flat => {
    const key = JSON.stringify([thing, flip]);
    const flat = flats.get(key) ?? new Flat(thing, flip);
    flats.set(key, flat);
    return flat;
  };
  let heaven: Sky | undefined;
  const sky = (): Sky => (heaven ??= new Sky(atlas));
  const built = new Map<Backdrop, Scenery>();
  const scenery = (backdrop: Backdrop): Scenery => {
    const set = built.get(backdrop) ?? SETS[backdrop](atlas, sky);
    built.set(backdrop, set);
    return set;
  };
  const scenes = told(data).map(({ page, backdrop, light }) => ({ backdrop, light, set: scenery(backdrop), troupe: troupe(page, known) }));
  const runs = scenes.reduce<readonly Run[]>((before, { set }, i) => {
    const last = before.at(-1);
    return last?.set === set ? [...before.slice(0, -1), { ...last, to: i }] : [...before, { set, from: i, to: i }];
  }, []);
  const house = new House(atlas);
  /** How wide the name of the piece is at 54 units. */
  const named = stage.write(data.name, 0, 0, 54, { a: 0 });
  const pool = cut(atlas, [disc(120, 26, 0.01, 4, 0.24)], 200);
  let somebody: Person | undefined;
  let donkey: Donkey | undefined;
  const cast = { person: () => (somebody ??= new Person(atlas, env.person)), donkey: () => (donkey ??= new Donkey(atlas)) };
  if (scenes.some((s) => s.troupe.actors.some((a) => a.name === 'person'))) cast.person();
  if (scenes.some((s) => s.troupe.actors.some((a) => a.name === 'donkey'))) cast.donkey();

  // ---------------------------------------------------------------- Whatever changes
  let made = '';
  let wide = 640;
  let places: readonly (readonly Place[])[] = [];
  let curtain = still ? 1 : 0;
  let started = false;
  let clock = 0;
  let lean = 0;
  /** How far the change to each scene has got. */
  const cue = scenes.map(() => 0);
  let mood: Mood = { day: 0, evening: 0, night: 0, [scenes[0]?.light ?? 'day']: 1 };
  /** How often somebody has turned the light on since the scene began. */
  let turned = 0;
  let current = 0;
  let trick = 0;
  let talk: { readonly key: string; readonly text: string } | null = null;
  /** When something was last touched, and how far it has been pushed along. */
  const touched = new Map<string, number>();
  const shifted = new Map<string, number>();
  let hits: Hit[] = [];
  /** The lamp, and whatever there is to be found. Everybody on the stage is in front of these. */
  let behind: readonly (Box & { readonly act: () => void })[] = [];
  let dragged: { readonly key: string; readonly from: number; readonly was: number; far: number } | null = null;
  let turnOf = 0;
  // Made first, so that everything on the stage lies over them.
  for (const id of ['lamp', 'find']) stage.spot(id, '', 0, 0, 0, 0, () => undefined);
  const { button, tap, dispose } = handles(stage);
  /** Reused for every card, every frame. */
  const look: Loose = {};

  /** The room there is for the house. Its front stands out towards the eye and ends up further from the middle than it is, so in a large window it would run into the edge. */
  const plot = (): Rect => {
    const { art: { x, y, w, h }, view } = stage;
    const s = 1 - (GABLE * view.k) / FOCAL;
    return { x: x * s, y: y * s, w: w * s, h: h * s };
  };

  /** Where the house stands and how large it is. Its board is made higher where the page's own buttons would cover the stage. */
  const fit = (): { readonly k: number; readonly cx: number; readonly cy: number; readonly under: number; readonly roof: boolean } => {
    const { safe, tall, hh, view, edge: margin, bit } = stage;
    const art = plot();
    const cx = art.x + art.w / 2;
    const across = art.w / (wide + TOWER * 2 + 24);
    const top = tall ? Math.max(art.y, safe.y - 24) : art.y;
    const foot = art.y + art.h;
    const edge = tall ? foot : hh - (margin + bit * 1.22 + 20) / view.k;
    const k = Math.min((foot - top) / HIGH, across, (edge - top) / (600 + OVER));
    // Under very many words there is no room for a roof as well, so that goes out at the top of the window.
    if (tall && k < across * 0.55) {
      const larger = Math.min(across, (foot + hh) / (570 + UNDER));
      return { k: larger, cx, cy: foot - UNDER * larger, under: UNDER, roof: false };
    }
    const cy = Math.min((top + foot) / 2 + (HIGH / 2 - UNDER) * k, edge);
    return { k, cx, cy, under: clamp((foot - cy) / k - 4, UNDER, cy === edge ? 240 : UNDER), roof: true };
  };

  const arrange = (): void => {
    wide = 560;
    wide = clamp(plot().w / fit().k - TOWER * 2 - 24, 500, 1000);
    places = scenes.map((s) => block(s.troupe, wide, s.set.trick.at({ wide })));
  };
  arrange();
  const cards = [...flats.values()];
  for (const flat of cards) {
    const heights = places.flat().map(({ who, h }) => (isActor(who) ? 0 : isCrowd(who) ? Math.max(0, ...who.filter((c) => c.piece.flat === flat).map((c) => c.s * flat.h)) : who.flat === flat ? h : 0));
    flat.pixels = Math.max(...heights) * stage.view.k * stage.dpr;
  }
  printAll(stage, cards);

  const speaks = ({ who }: Place): readonly string[] => (isCrowd(who) ? [...new Set(who.flatMap((c) => c.piece.says ?? []))] : who.says ? [who.says] : []);
  const say = (key: string, lines: readonly string[]): void => {
    if (talk?.key === key && lines.length < 2) {
      talk = null;
      return;
    }
    const text = lines[turnOf++ % Math.max(1, lines.length)];
    talk = text ? { key, text } : null;
  };
  /** Something was touched: it hops, and says what it has to say. */
  const poke = (key: string): void => {
    if (dragged && dragged.far > 5) return;
    const [i = 0, j = 0] = key.split('-').map(Number);
    const place = places[i]?.[j];
    if (!place) return;
    touched.set(key, clock);
    say(key, speaks(place));
    sound.hit(isCrowd(place.who) ? 'flutter' : isActor(place.who) && place.who.name === 'donkey' ? 'bray' : 'tap');
  };

  /** What a finger points at. The box of the thing in front can lie over something that is in plain view behind it. */
  const under = (x: number, y: number): { readonly front: Hit | undefined; readonly meant: Hit | undefined; readonly found: (typeof behind)[number] | undefined } => {
    const near = hits.filter(within(x, y));
    const meant = near.findLast(touches(x, y, 0)) ?? near.findLast(touches(x, y, 8));
    return { front: near.at(-1), meant, found: meant ? undefined : behind.findLast(within(x, y)) };
  };

  const shine = (): void => {
    turned++;
    sound.hit('click');
  };
  const search = (): void => {
    const set = scenes[current]?.set;
    if (trick || !set) return;
    trick = 0.001;
    sound.hit(set.trick.sound);
  };

  /** 1 right after a touch, hopping down to 0. */
  const hop = (key: string, late = 0): number => {
    const u = (clock - (touched.get(key) ?? -9) - late) / HOP;
    return u <= 0 || u >= 2 ? 0 : Math.abs(Math.sin(u * Math.PI)) * (u < 1 ? 1 : 0.35);
  };

  const draw = (paper: Paper, a: Air, i: number, j: number, place: Place, count: number): void => {
    const key = `${i}-${j}`;
    const { who, row, side, w, h, s } = place;
    const shared = runs.some((r) => r.from < i && r.to >= i);
    const from = (shared ? 0.3 : 0.52) + (0.18 * j) / count;
    const come = i === 0 && !started ? 1 : settle(span(cue[i] ?? 0, from, from + 0.3));
    const go = leave(span(cue[i + 1] ?? 0, (0.12 * j) / count, 0.26 + (0.12 * j) / count));
    if (come <= 0 || go >= 1) return;
    const off = 1 - come + go;
    const floats = !isActor(who) && !isCrowd(who) && who.moves === 'float';
    const along = place.pushes ? shifted.get(`${i}-${places[i]?.findIndex((p) => p.who === place.pushes)}`) ?? 0 : 0;
    const x = place.x + (shifted.get(key) ?? 0) + along + (floats ? 0 : off * side * (wide / 2 - side * place.x + w / 2 + 40)) + a.lean * -(row * 3 - 1);
    const y = place.y - (floats ? off * 680 : 0);
    const z = [17, 27, 38][row] ?? 20;
    const on = [6, 14, 26][row] ?? 0;
    const up = hop(key) * 26;
    look.z = z + up * 0.3;
    look.on = on;
    look.mirror = false;
    look.seed = j;
    let card: { readonly flat: Flat; readonly y: number; readonly r: number } | null = null;
    if (isActor(who)) {
      const going = off > 0.02 && !still;
      perform(paper, cast, who, { x, y: y - up, size: s, flip: going ? (go > 0 ? side < 0 : side > 0) : place.flip, going, z, on, coat: !INDOORS.includes(scenes[i]?.backdrop ?? 'plain') }, a.t + j);
    } else if (isCrowd(who)) {
      paper.push(x, y);
      paper.rect(0, 5, w * 0.96, 9, { c: a.tone('straw', 0.2), z: 3, on: 0, seed: j });
      who.forEach((c, n) => {
        const wave = hop(key, ((c.x + w / 2) / w) * 0.7) * 24;
        // Somebody is always fidgeting.
        const fidget = hash(Math.floor(a.t * 1.6) + n * 13, 3) > 0.965 ? 5 : 0;
        const beat = a.t * 3.1 + n * 1.7;
        const { moves } = c.piece;
        look.mirror = c.mirror;
        look.seed = n % 53;
        look.z = z + wave * 0.3;
        c.piece.flat.put(paper, c.x, c.y - wave - fidget - (moves === 'hop' ? Math.max(0, Math.sin(beat)) * 11 : 0), c.s, c.r + (moves === 'sway' ? Math.sin(beat * 0.5) * 0.07 : 0), look);
      });
      paper.pop();
    } else {
      const { moves, flat } = who;
      const beat = a.t * 3.1 + j * 2.3;
      if (floats) {
        const { string } = place;
        const dy = wobble(a.t * 0.8, string?.no ?? j) * 7;
        const sits = y + dy - up;
        const r = wobble(a.t * 0.6, j + 3) * 0.04;
        if (!string) strings(paper, a, x, sits - h * 0.86, Math.min(w * 0.3, 60), z - 2);
        else if (string.down !== null) strings(paper, a, x, string.down + y - place.y + dy, 0, z - 2);
        card = { flat, y: sits, r };
      } else {
        paper.rect(x, y + 4, w * 0.62, 8, { c: a.tone('straw', 0.2), z: 3, on: 0, seed: j });
        card = { flat, y: y - up - (moves === 'hop' ? Math.max(0, Math.sin(beat)) * 15 : 0), r: moves === 'sway' ? Math.sin(beat * 0.45) * 0.06 : 0 };
      }
      flat.put(paper, x, card.y, s, card.r, look);
    }
    if (i !== current || off > 0.05) return;
    const [mx, my, flatly] = paper.where(x, y - h / 2);
    // Whatever stands higher over the table is nearer to the eye, which sees it further out and a little larger.
    const near = FOCAL / (FOCAL - look.z * stage.view.k);
    const k = flatly * near;
    const hit = { key, x: mx * near, y: my * near, w: w * k, h: h * k, card: card && { ...card, x: mx * near, y: paper.where(x, card.y)[1] * near, s: s * k } };
    hits.push(hit);
    const lines = speaks(place);
    if (lines.length) button(`t${key}`, lines.join(' '), hit.x, hit.y, hit.w, hit.h, () => poke(key));
    if (talk?.key === key) stage.slip(talk.text, hit.x, hit.y - hit.h / 2 - 4, { width: 270, side: 'above' });
  };

  const sign = (x: number, y: number, room: number): number => {
    const size = Math.min(54, (54 * room) / Math.max(1, named));
    return stage.write(data.name, x, y + size * 0.3, size, { c: INK.straw, z: 53, on: 50 }, { align: 'middle' });
  };

  const change = (now: number): void => {
    current = now;
    turned = 0;
    trick = 0;
    talk = null;
    dragged = null;
    shifted.clear();
    touched.clear();
  };

  return {
    frame: (f: Frame) => {
      const { paper, width, height } = stage;
      const now = Math.max(0, f.beat);
      const size = `${width}x${height}`;
      if (size !== made) {
        if (made) arrange();
        made = size;
      }
      if (f.beat >= 0 && !started) {
        started = true;
        // Whoever comes in late does not get to see all the scenes before.
        cue.forEach((_, i) => { cue[i] = i < now || still ? Number(i <= now) : i === now ? 0.3 : 0; });
        current = now;
      }
      if (now !== current) change(now);
      if (!still) clock += f.dt;
      if (started) curtain = still ? 1 : clamp(curtain + f.dt / 1.5);
      if (started) cue.forEach((c, i) => { cue[i] = still ? Number(i <= now) : clamp(c + (i <= now ? f.dt : -f.dt) / CHANGE); });
      const { pointer } = f;
      const { k, cx, cy, under, roof } = fit();
      lean = still ? 0 : follow(lean, pointer.here ? clamp((pointer.x - cx) / ((wide / 2) * k), -1, 1) : Math.sin(clock * 0.24) * 0.6, 3, f.dt);
      const light = LIGHTS[(LIGHTS.indexOf(scenes[now]?.light ?? 'day') + turned) % LIGHTS.length];
      mood = { day: 0, evening: 0, night: 0, ...Object.fromEntries(LIGHTS.map((l) => [l, still ? Number(l === light) : follow(mood[l], l === light ? 1 : 0, 2.6, f.dt)])) };
      const twos = Math.floor(clock * 12) / 12;
      const set = scenes[now]?.set;
      if (trick) trick = trick >= 1 ? 0 : clamp(trick + f.dt / (set?.trick.lasts ?? 1));
      const quiet = air(wide, twos, lean, mood, 0);
      const busy = air(wide, twos, lean, mood, trick);
      const seen = runs.flatMap(({ set: s, from, to }) => {
        const e = from === 0 ? 1 : cue[from] ?? 0;
        const x = cue[to + 1] ?? 0;
        return e > 0 && x < 1 ? [{ s, a: s === set ? busy : quiet, e, x }] : [];
      });
      hits = [];
      behind = [];

      paper.push(cx, cy, 0, k);
      house.back(paper, wide, under);
      paper.clip(-wide / 2, -604, wide, 604);
      for (const { s, a, e } of seen) {
        const drop = 1 - smooth(e, 0.22, 0.58);
        if (drop >= 1) continue;
        paper.push(0, -drop * 660);
        s.back(paper, a);
        paper.pop();
      }
      const rise = (e: number, x: number): number => (1 - settle(span(e, 0.42, 0.72)) + leave(span(x, 0.08, 0.4))) * 260;
      const each = (part: (s: Scenery, a: Air, gone: number) => void): void => {
        for (const { s, a, e, x } of seen) {
          const gone = e >= 1 && x <= 0 ? 0 : rise(e, x);
          if (gone < 259) part(s, a, gone);
        }
      };
      const strip = (what: 'between' | 'near') => (s: Scenery, a: Air, gone: number): void => {
        paper.push(0, gone);
        s[what]?.(paper, a);
        paper.pop();
      };
      const wings = (pair: 0 | 1) => (s: Scenery, a: Air, gone: number): void => {
        for (const side of [-1, 1] as const) {
          paper.push(side * gone, 0);
          s.wing(paper, a, pair, side);
          paper.pop();
        }
      };
      const row = (want: (p: Place) => boolean): void => places.forEach((all, i) => all.forEach((p, j) => { if (want(p)) draw(paper, quiet, i, j, p, all.length); }));
      const floating = ({ who }: Place): boolean => !isActor(who) && !isCrowd(who) && who.moves === 'float';
      const stands = (r: Row) => (p: Place): boolean => p.row === r && !floating(p);
      row(stands(0));
      each(strip('between'));
      each(wings(0));
      each(wings(1));
      row(floating);
      row(stands(1));
      each(strip('near'));
      row(stands(2));
      const empty = !places[now]?.length;
      if (empty) {
        // Nobody else was asked, so somebody else is taking the bow.
        paper.put(pool, 0, -84, { c: mix3(INK.white, INK.straw, 0.35), a: 0.55, z: 4, shade: 0 });
        stage.goose(6, -84, 178, { flip: lean > 0, z: 28, on: 14 });
      }
      each((s, a, gone) => {
        paper.push(0, -gone);
        s.border(paper, a);
        paper.pop();
      });
      paper.clip();
      const dark = Math.max(mood.night, mood.evening * 0.8);
      house.front(paper, { wide, under, sign, curtain, dark, t: twos }, (where, x, y) => {
        if (empty || where !== (['left', roof ? 'roof' : 'right', 'prompter', 'right'] as const)[now % 4]) return;
        const up = settle(span(cue[now] ?? 0, 0.55, 0.9));
        if (where === 'roof') stage.goose(x, y + (1 - up) * 90, 96, { flip: lean > -0.3, z: 56, on: 50 });
        else if (where === 'prompter') stage.goose(x + 8, y + 22 + (1 - up) * 60, 92, { pose: 'peek', flip: lean > 0, z: 61, on: 50 });
        else stage.goose(x + (where === 'left' ? -4 : 4), y + 26 + (1 - up) * 80, 92, { pose: 'peek', flip: where === 'left', z: 50, on: 46 });
      });
      if (set && curtain >= 1 && (cue[now] ?? 0) >= 1) {
        const { r, ...lamp } = set.lamp(quiet);
        behind = [
          { id: 'lamp', label: env.say.stageLight, at: { ...lamp, w: r * 2, h: r * 2 }, act: shine },
          { id: 'find', label: env.say.stageLook, at: set.trick.at(quiet), act: search },
        ].map(({ id, label, at, act }) => {
          const [x, y] = paper.where(at.x, at.y);
          const [w, h] = [at.w * k, at.h * k];
          stage.spot(id, label, x, y, w, h, act);
          return { x, y, w, h, act };
        });
      }
      paper.pop();
      if (dragged && !pointer.down) dragged = null;
      if (dragged) {
        const { key, from, was } = dragged;
        dragged.far = Math.max(dragged.far, Math.abs(pointer.x - from) * stage.view.k);
        const [i = 0, j = 0] = key.split('-').map(Number);
        const x = places[i]?.[j]?.x ?? 0;
        shifted.set(key, clamp(x + was + (pointer.x - from) / k, -wide / 2 + 50, wide / 2 - 50) - x);
      }
    },
    grab: (x, y) => {
      const { front, meant, found } = under(x, y);
      const hit = meant ?? (found ? undefined : front);
      if (!hit) return false;
      dragged = { key: hit.key, from: x, was: shifted.get(hit.key) ?? 0, far: 0 };
      return true;
    },
    tap: (x, y) => {
      const { front, meant, found } = under(x, y);
      if (meant) poke(meant.key);
      else if (found) found.act();
      else if (tap()) return true;
      else if (front) poke(front.key);
      else if (talk) talk = null;
      else return false;
      return true;
    },
    dispose,
  };
};
