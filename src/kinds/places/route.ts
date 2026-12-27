import type { Chapter } from '../../content.js';
import { cut, disc } from '../../cut.js';
import { INK } from '../../ink.js';
import { metrics, wide } from '../../lettering.js';
import { type Point, TAU, clamp, hash, leave, lerp, settle, smooth, span, wobble } from '../../math.js';
import type { Bounds } from '../../sdf.js';
import { type Room, type Turn, paneOf } from '../../turning.js';
import type { Frame, Rect, Stage } from '../../types.js';
import { World, latitude, reach, south, seaIn } from './map.js';
import { type Name, nearest, settleNames } from './names.js';
import { type Picture, SHEETS } from './picture.js';
import { type Pose, covered, nosed } from './plane.js';
import { type Sea, water } from './sea.js';

type Stop = Extract<Extract<Chapter, { readonly kind: 'places' }>['pages'][number], { readonly view: 'route' }>['stops'][number];

/** Somewhere on the map. The same town twice is one place. */
interface Place {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly visits: number[];
}

/** The least ground a map shows across, in kilometres, so that there is something to recognise. */
const LEAST = 360;
/** Stitches this far apart. */
const STITCH = 17;
/** Sheets of sea on the map. */
const WAVES = 7;
const crest = (sheet: Rect, i: number): number => sheet.y + 40 + (i * sheet.h) / WAVES;
/** The white edge of the map. */
const FRAME = 24;

const gather = (stops: readonly Stop[]): { readonly places: readonly Place[]; readonly order: readonly number[] } => {
  const places: Place[] = [];
  let lon = stops[0]?.lon ?? 0;
  const order = stops.map((stop, i) => {
    // The short way round, even if that is across the date line.
    lon += ((((stop.lon - lon) % 360) + 540) % 360) - 180;
    const y = south(stop.lat);
    let at = places.findIndex((p) => p.name.toLowerCase() === stop.name.toLowerCase() && Math.hypot(p.x - lon, p.y - y) < 0.3);
    if (at < 0) at = places.push({ name: stop.name, x: lon, y, visits: [] }) - 1;
    places[at]?.visits.push(i);
    return at;
  });
  return { places, order };
};

/** The whole way as one line of points, and how far along it each stop lies. */
interface Way {
  readonly points: readonly Point[];
  readonly along: readonly number[];
  readonly stops: readonly number[];
}

const wander = (at: readonly Point[]): Way => {
  const points: Point[] = [at[0] ?? [0, 0]];
  const ends: number[] = [0];
  const longest = Math.max(...at.slice(1).map(([x, y], i) => Math.hypot(x - (at[i]?.[0] ?? x), y - (at[i]?.[1] ?? y))));
  const flown = new Map<string, number>();
  let looped = false;
  const ring = (cx: number, cy: number, r: number, from: number, way: number): void => {
    for (let i = 1; i <= 20; i++) points.push([cx + Math.cos(from + (way * TAU * i) / 20) * r, cy + Math.sin(from + (way * TAU * i) / 20) * r]);
  };
  for (let i = 1; i < at.length; i++) {
    const [ax, ay] = at[i - 1] ?? [0, 0];
    const [bx, by] = at[i] ?? [0, 0];
    const length = Math.hypot(bx - ax, by - ay);
    if (length < 26) {
      // Nowhere to go, so once round the town.
      const a = -TAU / 8 - i * 0.9;
      ring(ax + Math.cos(a) * 44, ay + Math.sin(a) * 44, 44, a + Math.PI, 1);
    }
    const key = [ax, ay, bx, by].map(Math.round).join();
    const times = flown.get(key) ?? 0;
    flown.set(key, times + 1);
    const bow = clamp(length * 0.17, 0, 110) * (1 + times * 0.6);
    const [nx, ny] = length ? [(by - ay) / length, (ax - bx) / length] : [0, 0];
    const steps = Math.max(2, Math.round(length / 12));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const lift = 4 * t * (1 - t) * bow;
      const p: Point = [lerp(ax, bx, t) + nx * lift, lerp(ay, by, t) + ny * lift];
      points.push(p);
      if (!looped && length === longest && length > 330 && t >= 0.5) {
        looped = true;
        const r = clamp(length * 0.075, 26, 46);
        ring(p[0] - nx * r, p[1] - ny * r, r, Math.atan2(ny, nx), 1);
      }
    }
    ends.push(points.length - 1);
  }
  const along: number[] = [0];
  points.forEach(([x, y], i) => {
    const [px, py] = points[i - 1] ?? [x, y];
    if (i) along.push((along[i - 1] ?? 0) + Math.hypot(x - px, y - py));
  });
  return { points, along, stops: ends.map((i) => along[i] ?? 0) };
};

/** The point a way along the line. */
const pointAt = ({ points, along }: Way, s: number): Point => {
  const i = Math.max(1, along.findIndex((d) => d >= s));
  const [ax, ay] = points[i - 1] ?? [0, 0];
  const [bx, by] = points[i] ?? [ax, ay];
  const [from = 0, to = 0] = [along[i - 1], along[i]];
  const t = to > from ? clamp((s - from) / (to - from)) : 1;
  return [lerp(ax, bx, t), lerp(ay, by, t)];
};

/** The plane with its nose at a point of the way. */
const lying = (way: Way, at: number, back: boolean, size: number): Pose => {
  const end = way.stops.at(-1) ?? 0;
  const on = back ? -1 : 1;
  const [x, y] = pointAt(way, at);
  const [ax, ay] = pointAt(way, clamp(at - 34 * on, 0, end));
  const [bx, by] = pointAt(way, clamp(at + 12 * on, 0, end));
  const long = Math.hypot(bx - ax, by - ay) || 1;
  const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
  // Straight up or down it would be seen from in front, and that is only a line.
  return nosed({ x, y, r: Math.asin(clamp(uy, -0.95, 0.95)) * 0.7, face: clamp(Math.abs(ux) * 2.2, 0.55, 1) * (ux < 0 ? -1 : 1), size });
};

/** What a slip keeps clear of whatever it belongs to, in pixels. */
const GAP = 16;

/** How large a slip gets, with the gap. The style sheet sets it in the same letters. */
const slipOf = (text: string, width: number, { view, width: across, height }: Stage): { readonly wide: number; readonly high: number } => {
  const em = clamp(11 + height * 0.0068, 17, 23);
  const w = Math.min((width / 17) * em, across - 28);
  const lines = text.split('\n').map((line) => (line ? Math.ceil((1.08 * metrics(line, `${em}px Poltawski`).width) / (w - 36)) : 0.36));
  return { wide: (w + GAP) / view.k, high: (lines.reduce((a, b) => a + b) * em * 1.4 + 26 + GAP) / view.k };
};

interface Chart {
  readonly key: string;
  /** The sheet of paper, and which of its edges can be seen. */
  readonly sheet: Rect;
  readonly edges: { readonly left: boolean; readonly right: boolean; readonly top: boolean; readonly bottom: boolean };
  /** Units for one degree of the map, and where its (0, 0) is. */
  readonly k: number;
  readonly ox: number;
  readonly oy: number;
  readonly pins: readonly Point[];
  readonly way: Way;
  readonly stitches: readonly (readonly [x: number, y: number, turn: number])[];
  readonly size: number;
  readonly names: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly from: Point }[];
  /** She swims behind the wave after this one, or walks about on dry land. */
  readonly goose: { readonly x: number; readonly y: number; readonly size: number; readonly wave: number };
  readonly plane: number;
  /** The middle of the small map in the corner, and how large it is. */
  readonly corner: { readonly x: number; readonly y: number; readonly size: number } | null;
  /** Pins that would stand in the sea get something to stand on. */
  readonly islets: readonly boolean[];
  readonly world: World;
}

export const route = (stage: Stage, sea: Sea, stops: readonly Stop[]): Picture => {
  const { atlas, paper, still } = stage;
  const { places, order } = gather(stops);
  /** One for each shape the window has had. */
  const worlds: World[] = [];
  const foot = cut(atlas, [disc(11, 10, 0.05, 3)], 44);
  const head = cut(atlas, [disc(8.5, 9, 0.05, 5)], 40);
  const islet = cut(atlas, [disc(30, 9, 0.12, 6, 0.8)], 70);

  const xs = places.map((p) => p.x);
  const ys = places.map((p) => p.y);
  const middle: Point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const [bw, bh] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];

  /** The least number of degrees across, wide enough to have some coast in it if there is any near. */
  const about = (side: number): Bounds => ({ x: middle[0] - side / 2, y: middle[1] - side / 2, w: side, h: side });
  /** The first size from `from` on that has enough sea in it to tell where it is. */
  const coastal = (from: number, most: number, enough: number): number | undefined => {
    for (let side = from; side < most; side *= 1.25) if (seaIn(about(side)) > enough) return side;
    return undefined;
  };
  const start = Math.max(bw, bh, LEAST / reach(middle[1]));
  const near = coastal(start * 1.6, start * 5, 0.12);
  const least = near ? near / 1.6 : start;
  /** Far from any sea, a small map in the corner says where in the world this is. */
  const inset = near ? null : new World(atlas, about(coastal(start * 5, 300, 0.4) ?? 300), 230);

  let chart: Chart | null = null;
  let nose = 0;
  let sewn = 0;
  let flown = false;
  let clock = 0;
  let trip: { readonly from: number; readonly length: number; t: number } | null = null;
  let chosen = -1;
  /** Once it has been everywhere, the stop where the plane is or where it is going, and whether that is the way back. */
  let goal = stops.length - 1;
  let back = false;
  const dropped = places.map(() => 0);

  const lay = ({ art, safe: clear }: Room, key: string): Chart => {
    const { hw, hh, tall, view } = stage;
    const rim = 32 / view.k;
    const edges = { left: art.x + hw > rim, right: hw - art.x - art.w > rim, top: art.y + hh > rim, bottom: hh - art.y - art.h > rim };
    const x0 = edges.left ? art.x - 2 : -hw - 90;
    const y0 = edges.top ? art.y - 2 : -hh - 90;
    const x1 = edges.right ? art.x + art.w + 2 : hw + 90;
    const y1 = edges.bottom ? art.y + art.h + 2 : hh + 90;
    const sheet = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    const inner = { x: Math.max(clear.x, edges.left ? x0 + FRAME + 8 : x0), y: Math.max(clear.y, edges.top ? y0 + FRAME + 8 : y0) };
    const safe = { ...inner, w: Math.min(clear.x + clear.w, edges.right ? x1 - FRAME - 8 : x1) - inner.x, h: Math.min(clear.y + clear.h, edges.bottom ? y1 - FRAME - 8 : y1) - inner.y };

    const mx = clamp(safe.w * 0.16, 50, 130);
    const my = clamp(safe.h * 0.15, 30, 96);
    const k = Math.min((safe.w - mx * 2) / Math.max(bw, least * Math.min(1, safe.w / safe.h)), (safe.h - my * 2) / Math.max(bh, least * Math.min(1, safe.h / safe.w)));
    const ox = safe.x + safe.w / 2 - middle[0] * k;
    const oy = safe.y + safe.h / 2 - middle[1] * k;
    const seen = { x: (sheet.x - ox) / k, y: (sheet.y - oy) / k, w: sheet.w / k, h: sheet.h / k };
    let world = worlds.find((w) => w.covers(seen)) ?? worlds[2];
    if (!world) {
      // There is room for three. The last one is large enough for any window.
      const spare = worlds.length < 2 ? 0.05 : 0.9;
      world = new World(atlas, { x: seen.x - seen.w * spare, y: seen.y - seen.h * spare, w: seen.w * (1 + spare * 2), h: seen.h * (1 + spare * 2) }, 640);
      worlds.push(world);
    }

    const pins = places.map((p): Point => [ox + p.x * k, oy + p.y * k]);
    const way = wander(order.map((at) => pins[at] ?? [0, 0]));
    const total = way.stops.at(-1) ?? 0;
    const stitches = Array.from({ length: Math.floor(total / STITCH) }, (_, i) => {
      const [x, y] = pointAt(way, (i + 0.5) * STITCH);
      const [ax, ay] = pointAt(way, i * STITCH);
      const [bx, by] = pointAt(way, (i + 1) * STITCH);
      return [x, y, Math.atan2(by - ay, bx - ax)] as const;
    });
    const plane = Math.max(88, Math.min((total - (way.stops.at(-2) ?? 0)) * 0.7, safe.h * 0.3, tall ? 118 : 165));
    const rest = covered(lying(way, total, false, plane));
    const side = clamp(Math.min(safe.w, safe.h) * 0.3, 110, 210);
    const corner = inset && [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i = 0, j = 0]) => {
      const [x, y] = [lerp(safe.x + side / 2 + 14, safe.x + safe.w - side / 2 - 14, i), lerp(safe.y + side / 2 + 14, safe.y + safe.h - side / 2 - 14, j)];
      return { x, y, size: side, far: Math.min(...[...pins, ...stitches].map(([ax = 0, ay = 0]) => Math.hypot(ax - x, ay - y))) };
    }).reduce((a, b) => (b.far > a.far ? b : a));
    const taken: readonly Rect[] = corner ? [rest, { x: corner.x - side / 2, y: corner.y - side / 2, w: side, h: side }] : [rest];

    const size = Math.max(tall ? 25 : 29, 14.6 / view.k);
    const strips = places.map(({ name }, i): Name => ({ x: pins[i]?.[0] ?? 0, y: pins[i]?.[1] ?? 0, w: wide(name) * size + size * 0.8, h: size * 1.34 }));
    const names = settleNames(strips, safe, taken, stitches.map(([x, y]): Point => [x, y])).map(({ x, y }, i) => {
      const strip = strips[i] ?? { x, y, w: 0, h: 0 };
      return { x, y, w: strip.w, h: strip.h, from: nearest(strip, { x, y }) };
    });

    /** How much room there is round a point. */
    const free = (x: number, y: number): number => Math.min(
      ...names.map((n) => Math.hypot(Math.max(0, Math.abs(n.x - x) - n.w / 2), Math.max(0, Math.abs(n.y - y) - n.h / 2))),
      ...pins.map(([ax, ay]) => Math.hypot(ax - x, ay - y) - 12),
      ...stitches.map(([ax, ay]) => Math.hypot(ax - x, ay - y)),
      ...taken.map((r) => Math.hypot(Math.max(0, r.x - x, x - r.x - r.w), Math.max(0, r.y - y, y - r.y - r.h))),
      x - safe.x, safe.x + safe.w - x, y - safe.y, safe.y + safe.h - y + 20,
    );
    let goose = { x: safe.x + 60, y: safe.y + safe.h - 10, size: 80, wave: -1 };
    let best = 0;
    for (let wave = 0; wave < WAVES - 1; wave++)
      for (let x = safe.x + 50; x < safe.x + safe.w - 40; x += 30) {
        const y = crest(sheet, wave + 1);
        const [lon, lat] = [(x - ox) / k, (y - 30 - oy) / k];
        const room = Math.min(110, free(x, y - 30));
        if (room <= best || y > safe.y + safe.h || world.dry(lon, lat)) continue;
        const clear = Math.min(room, world.coast(lon, lat) * k);
        const size = clamp(clear * 1.35, 60, 112);
        if (clear > best) [best, goose] = [clear, { x, y: y + size * 0.4 + 6, size, wave }];
      }
    if (best < 42)
      for (let x = safe.x + 50; x < safe.x + safe.w - 40; x += 30)
        for (let y = safe.y + 90; y < safe.y + safe.h; y += 30) {
          const room = free(x, y - 44);
          if (room > best && world.dry((x - ox) / k, (y - oy) / k)) [best, goose] = [room, { x, y, size: clamp(room * 1.5, 60, 104), wave: -1 }];
        }
    const islets = places.map(({ x, y }) => !world.dry(x, y) && world.coast(x, y) * k > 13);
    return { world, key, sheet, edges, k, ox, oy, pins, way, stitches, size, names, goose, plane, corner, islets };
  };

  /** The frame of a sea chart, with a dark piece for every other few degrees. */
  const frame = ({ sheet, edges, k, ox, oy }: Chart): void => {
    const step = [0.25, 0.5, 1, 2, 5, 10, 15, 30].find((s) => s * k > 34) ?? 60;
    const look = { c: INK.white, z: 9.5, on: 8 };
    const dark = { c: INK.night, z: 10, on: 9.5, shade: 0 };
    for (const side of ['left', 'right'] as const) {
      if (!edges[side]) continue;
      const x = side === 'left' ? sheet.x + 11 : sheet.x + sheet.w - 11;
      paper.rect(x, sheet.y + sheet.h / 2, FRAME, sheet.h, look);
      const top = latitude((sheet.y - oy) / k);
      const low = latitude((sheet.y + sheet.h - oy) / k);
      for (let i = Math.floor(low / step); i * step < top; i++) {
        if (i % 2) continue;
        const [a, b] = [oy + south((i + 1) * step) * k, oy + south(i * step) * k];
        if (b > sheet.y && a < sheet.y + sheet.h) paper.rect(x, (a + b) / 2, 9, b - a, dark);
      }
    }
    for (const side of ['top', 'bottom'] as const) {
      if (!edges[side]) continue;
      const y = side === 'top' ? sheet.y + 11 : sheet.y + sheet.h - 11;
      paper.rect(sheet.x + sheet.w / 2, y, sheet.w, FRAME, look);
      for (let i = Math.floor((sheet.x - ox) / k / step); ox + i * step * k < sheet.x + sheet.w; i++) if (i % 2 === 0) paper.rect(ox + (i + 0.5) * step * k, y, step * k, 9, dark);
    }
  };

  const locate = (c: Chart, a: number): void => {
    if (!inset || !c.corner) return;
    const { x, y, size } = c.corner;
    const { box } = inset;
    const k = size / box.w;
    paper.rect(x, y, size + 18, size + 18, { c: INK.white, z: 20, on: 14, off: 2, a });
    paper.rect(x, y, size, size, { c: water(0.5), z: 20.5, on: 20, a, shade: 0 });
    paper.clip(x - size / 2, y - size / 2, size, size);
    for (const { shape, ink } of inset.lands) paper.put(shape, x - (box.x + box.w / 2) * k, y - (box.y + box.h / 2) * k, { c: INK[ink], s: k, z: 23, on: 20.5, a });
    paper.clip();
    const [w, h] = [Math.max(16, (c.sheet.w / c.k) * k), Math.max(16, (c.sheet.h / c.k) * k)];
    const [mx, my] = [x + ((c.sheet.x + c.sheet.w / 2 - c.ox) / c.k - middle[0]) * k, y + ((c.sheet.y + c.sheet.h / 2 - c.oy) / c.k - middle[1]) * k];
    for (const side of [-1, 1]) {
      paper.rect(mx + (side * w) / 2, my, 4, h + 4, { c: INK.poppy, z: 26, on: 23, a });
      paper.rect(mx, my + (side * h) / 2, w + 4, 4, { c: INK.poppy, z: 26, on: 23, a });
    }
  };

  const board = (c: Chart, f: Frame, here: number, up: boolean): void => {
    const { sheet, k, ox, oy } = c;
    paper.rect(sheet.x + sheet.w / 2, sheet.y + sheet.h / 2, sheet.w, sheet.h, { c: water(0.35), z: 8 });
    paper.clip(sheet.x, sheet.y, sheet.w, sheet.h);
    for (let i = 0; i < WAVES; i++) {
      sea.draw(i, crest(sheet, i), f.t * 0.6, { c: water(0.4 + i * 0.085), z: 9 });
      if (up && i === c.goose.wave) stage.goose(c.goose.x, c.goose.y + wobble(f.t * 0.8, 3) * 3, c.goose.size, { z: 10, on: 8, flip: c.goose.x < sheet.x + sheet.w / 2 });
    }
    c.world.lands.forEach(({ shape, ink }, i) => {
      const e = still ? 1 : settle(span(here, 0.1 + i * 0.06, 0.62 + i * 0.05));
      paper.put(shape, ox, oy - (1 - e) * 60, { c: INK[ink], s: k, z: 14 + (1 - e) * 120, a: Math.min(1, e * 2) });
    });
    // It has been folded and unfolded.
    const across = Math.max(2, Math.round(sheet.w / 330));
    const down = Math.max(2, Math.round(sheet.h / 420));
    for (let i = 0; i < across; i++)
      for (let j = 0; j < down; j++)
        if ((i + j) % 2) paper.rect(sheet.x + ((i + 0.5) * sheet.w) / across, sheet.y + ((j + 0.5) * sheet.h) / down, sheet.w / across, sheet.h / down, { c: INK.night, a: 0.09, shade: 0, z: 14 });
    paper.clip();
    locate(c, still ? 1 : smooth(here, 0.6, 0.9));
    if (up && c.goose.wave < 0) stage.goose(c.goose.x, c.goose.y, c.goose.size, { z: 18, on: 14 });
    frame(c);
  };

  const fly = (c: Chart, f: Frame, up: boolean): void => {
    const total = c.way.stops.at(-1) ?? 0;
    if (still) flown = true;
    if (!flown && up && f.beat >= 0) {
      clock += f.dt;
      const legs = c.way.stops.slice(1).map((s, i) => clamp((s - (c.way.stops[i] ?? 0)) / 430, 0.55, 1.5));
      const whole = legs.reduce((a, b) => a + b, 0);
      const pace = Math.max(1, whole / 5.4);
      let t = (clock - 1) * pace;
      let at = 0;
      while (at < legs.length && t > (legs[at] ?? 0)) t -= legs[at++] ?? 0;
      const e = clamp(t / (legs[at] ?? 1));
      nose = at >= legs.length ? total : lerp(c.way.stops[at] ?? 0, c.way.stops[at + 1] ?? 0, e * 0.25 + smooth(e) * 0.75);
      if (at >= legs.length) flown = true;
    }
    if (flown) sewn = total;
    if (trip) {
      trip.t = still ? 1 : Math.min(1, trip.t + f.dt / trip.length);
      nose = lerp(trip.from, c.way.stops[goal] ?? total, smooth(trip.t));
      if (trip.t >= 1) trip = null;
    } else if (flown) nose = c.way.stops[goal] ?? total;
    sewn = Math.max(sewn, nose);
  };

  /** Off to the nearest time they were in this place, or on to the end of the way if this is the one that is open. */
  const choose = (c: Chart, at: number): void => {
    const far = (visit: number): number => (c.way.stops[visit] ?? 0) - nose;
    flown = true;
    chosen = chosen === at ? -1 : at;
    goal = (places[chosen]?.visits ?? [stops.length - 1]).reduce((a, b) => (Math.abs(far(b)) < Math.abs(far(a)) ? b : a));
    back = far(goal) < 0;
    trip = { from: nose, length: clamp(Math.abs(far(goal)) / 620, 0.35, 1.7), t: 0 };
    stage.sound.hit('flutter');
  };

  const told = (at: number): string =>
    (places[at]?.visits ?? []).flatMap((v) => {
      const { when, note } = stops[v] ?? {};
      return when || note ? [[when ? `*${when}*` : '', note ?? ''].filter(Boolean).join('\n')] : [];
    }).join('\n\n');

  /** The pin at this point, or -1. */
  const pinAt = (c: Chart, x: number, y: number): number => {
    let best = -1;
    let least = Math.max(16, 20 / stage.view.k);
    c.pins.forEach(([px, py], i) => {
      const far = Math.hypot(px - x, py - y);
      if (far < least && (dropped[i] ?? 0) > 0) [least, best] = [far, i];
    });
    return best;
  };

  /** A name on its strip of paper. */
  const label = (c: Chart, i: number, e: number, lift: number, a: number): void => {
    const strip = c.names[i];
    const place = places[i];
    if (!strip || !place) return;
    paper.push(strip.x, strip.y - (1 - e) * 30, (hash(i, 7) - 0.5) * 0.05);
    paper.rect(0, 0, strip.w, strip.h, { c: chosen === i ? INK.straw : INK.white, z: 26 + lift, on: 14, a, off: 1.6, seed: i + 2 });
    stage.write(place.name, 0, c.size * 0.34, c.size, { c: INK.night, z: 26.8 + lift, on: 26 + lift, a }, { align: 'middle', narrow: true });
    paper.pop();
  };

  /** The slip with what there is to say about the place that is open. */
  const tell = (c: Chart, open: string): void => {
    const strip = c.names[chosen];
    if (!open || !strip) return;
    const { safe, view } = stage;
    const plane = covered(lying(c.way, nose, back, c.plane));
    const [px, py] = c.pins[chosen] ?? [strip.x, strip.y];
    const sights: readonly Rect[] = [
      { x: strip.x - strip.w / 2, y: strip.y - strip.h / 2, w: strip.w, h: strip.h },
      { x: px - 14, y: py - 14, w: 28, h: 28 },
      { x: plane.x + plane.w / 2, y: plane.y, w: 0, h: plane.h },
    ];
    const gap = GAP / view.k;
    // A broader slip is a lower one.
    const sizes = [300, 400].map((width) => ({ width, ...slipOf(open, width, stage) }));
    // The name, the pin and half of the plane stay in sight. With too little room for that the plane is given up first, then the pin.
    for (const count of [3, 2, 1]) {
      const kept = sights.slice(0, count);
      const left = Math.min(...kept.map((s) => s.x));
      const right = Math.max(...kept.map((s) => s.x + s.w));
      const top = Math.min(...kept.map((s) => s.y));
      const bottom = Math.max(...kept.map((s) => s.y + s.h));
      for (const { width, wide: w, high: h } of sizes) {
        // White on the white edge of the map, half of the slip would seem to be missing.
        const rim = FRAME + 10 + w / 2;
        const x = clamp(strip.x, c.edges.left ? c.sheet.x + rim : strip.x, c.edges.right ? c.sheet.x + c.sheet.w - rim : strip.x);
        const level = clamp(py, safe.y + (h - gap) / 2, safe.y + safe.h - (h - gap) / 2);
        const best = ([
          { side: 'above', x, y: Math.max(top, safe.y + h), spare: top - safe.y - h },
          { side: 'below', x, y: Math.min(bottom, safe.y + safe.h - h), spare: safe.y + safe.h - bottom - h },
          { side: 'left', x: left, y: level, spare: Math.min(left - safe.x - w, safe.h - h) },
          { side: 'right', x: right, y: level, spare: Math.min(safe.x + safe.w - right - w, safe.h - h) },
        ] as const).reduce((one, other) => (other.spare > one.spare ? other : one));
        // Rather no gap than something covered.
        if (best.spare < -gap) continue;
        stage.slip(open, best.x, best.y, { width, side: best.side });
        return;
      }
    }
    // With no room beside the name either, it lies on top of it and says the name itself.
    const all = `${places[chosen]?.name ?? ''}\n${open}`;
    const { wide: w, high: h } = slipOf(all, 400, stage);
    stage.slip(all, safe.x + (safe.w - w) / 2, safe.y + h / 2, { width: 400, side: 'right' });
  };

  const mark = (c: Chart, f: Frame, up: boolean): void => {
    const under = up && f.pointer.here ? pinAt(c, f.pointer.x, f.pointer.y) : -1;
    c.stitches.forEach(([x, y, r], i) => {
      if ((i + 0.8) * STITCH < sewn) paper.rect(x, y, 9.5, 2.9, { c: INK.white, r: r + (hash(i, 3) - 0.5) * 0.16, z: 17, on: 14, off: 0.5, seed: i % 53 });
    });
    const seen = places.flatMap(({ name, visits }, i) => {
      const reached = i === 0 || sewn >= (c.way.stops[visits[0] ?? 0] ?? 0) - 6;
      const d = still ? 1 : clamp((dropped[i] ?? 0) + (reached ? f.dt / 0.5 : 0));
      dropped[i] = d;
      const strip = c.names[i];
      const [x, y] = c.pins[i] ?? [0, 0];
      const e = settle(d);
      return strip && (d > 0 || reached) ? [{ i, name, strip, x, y, e, a: Math.min(1, e * 2.5) }] : [];
    });
    for (const { i, strip, x, y, e, a } of seen) {
      if (c.islets[i]) paper.put(islet, x, y + 5, { c: INK.straw, z: 14, on: 9, a });
      const [lx, ly] = strip.from;
      const gap = Math.hypot(lx - x, ly - y);
      if (gap > 24) paper.rect((x + lx) / 2, (y + ly) / 2, gap, 2.6, { c: INK.white, r: Math.atan2(ly - y, lx - x), z: 20, on: 14, a, off: 0.4 });
      paper.put(foot, x, y, { c: INK.white, z: 18, on: 14, a });
      paper.put(head, x, y - (1 - e) * 40, { c: INK.poppy, z: 24 + (1 - e) * 80, on: 14, a });
    }
    // No line and no pin may lie on a name.
    for (const { i, name, strip, e, a } of seen) {
      const hot = (up && stage.spot(`stop${i}`, name, strip.x, strip.y, strip.w, strip.h, () => choose(c, i))) || under === i;
      if (chosen !== i) label(c, i, e, (hot ? 9 : 0) + (1 - e) * 90, a);
    }
    if (chosen >= 0 && up && !trip) tell(c, told(chosen));
  };

  const poseOf = (c: Chart, f: Frame): Pose => {
    const pose = lying(c.way, nose, back, c.plane);
    return trip || !flown || still ? pose : { ...pose, y: pose.y + wobble(f.t * 0.8) * 3 };
  };

  /** The map as it lies now. It is laid out again only when the space for it has stopped moving. */
  let steady = '';
  let pane = '';
  const current = (room: Room, up: boolean): Chart => {
    const key = [room.art, room.safe].flatMap((r) => [r.x, r.y, r.w, r.h].map(Math.round)).join();
    if (!chart || pane !== paneOf(stage) || (up && key !== chart.key && key === steady)) {
      pane = paneOf(stage);
      chart = lay(room, key);
      nose = Math.min(nose, chart.way.stops.at(-1) ?? 0);
    }
    steady = key;
    return chart;
  };

  return {
    sea: () => stage.hh + 130,
    draw: (after, f, { room, here, gone, up }: Turn) => {
      if (after === SHEETS && chart && chosen >= 0) {
        // The one that is being read lies on top of the plane.
        label(chart, chosen, 1, 48, 1);
      }
      if (after !== SHEETS - 1) return;
      const c = current(room, up);
      const away = leave(gone);
      if (away >= 1) return;
      fly(c, f, up);
      paper.push(c.edges.left || c.edges.right ? away * (c.sheet.w + 80) * (c.edges.left ? 1 : -1) : 0, c.edges.left || c.edges.right ? 0 : -away * (c.sheet.h + 80));
      board(c, f, here, up);
      mark(c, f, up);
      paper.pop();
    },
    plane: (f, { room, up }) => poseOf(current(room, up), f),
    left: () => {
      if (chart && chosen >= 0) choose(chart, chosen);
    },
    tap: (x, y) => {
      // A pin is as good as its name.
      const pin = chart ? pinAt(chart, x, y) : -1;
      const at = pin < 0 ? chosen : pin;
      if (!chart || at < 0) return false;
      choose(chart, at);
      return true;
    },
  };
};
