import { type Point, clamp, rng } from './math.js';

/** Turns SVG path data into straight cuts. Corners stay where they were drawn, curves become short snips. */

const COMMANDS: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const ARC = new RegExp(`((?:${NUMBER.source}[\\s,]*){3})([01])[\\s,]*([01])[\\s,]*(${NUMBER.source}[\\s,]*${NUMBER.source})`, 'g');

interface Step {
  readonly name: string;
  readonly own: boolean;
  readonly n: readonly number[];
}

const read = (d: string): Step[] => {
  const steps: Step[] = [];
  for (const [, letter = '', rest = ''] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*(?:[eE][-+]?\d+[^a-zA-Z]*)*)/g)) {
    const name = letter.toUpperCase();
    const size = COMMANDS[name];
    if (size === undefined) continue;
    const own = letter !== name;
    if (size === 0) {
      steps.push({ name, own, n: [] });
      continue;
    }
    // The two flags of an arc may be written without a space after them. One arc at a time, or the 10 of the next radius passes for two flags.
    const text = name === 'A' ? rest.replace(ARC, '$1 $2 $3 $4 ') : rest;
    const all = (text.match(NUMBER) ?? []).map(Number);
    for (let i = 0; i + size <= all.length; i += size) steps.push({ name: name === 'M' && i > 0 ? 'L' : name, own, n: all.slice(i, i + size) });
  }
  return steps;
};

const cubic = (a: Point, b: Point, c: Point, d: Point) => (t: number): Point => {
  const u = 1 - t;
  const [w0, w1, w2, w3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [w0 * a[0] + w1 * b[0] + w2 * c[0] + w3 * d[0], w0 * a[1] + w1 * b[1] + w2 * c[1] + w3 * d[1]];
};

/** An arc by its two ends, as SVG gives it, turned into a middle and two angles. */
const arc = (from: Point, to: Point, rx0: number, ry0: number, tilt: number, large: boolean, sweep: boolean): ((t: number) => Point) => {
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const [hx, hy] = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2];
  const [x, y] = [cos * hx + sin * hy, -sin * hx + cos * hy];
  const short = Math.max(1, Math.sqrt((x / rx0) ** 2 + (y / ry0) ** 2));
  const [rx, ry] = [rx0 * short, ry0 * short];
  const top = rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, top / (rx * rx * y * y + ry * ry * x * x || 1)));
  const [mx, my] = [(k * rx * y) / ry, (-k * ry * x) / rx];
  const [cx, cy] = [cos * mx - sin * my + (from[0] + to[0]) / 2, sin * mx + cos * my + (from[1] + to[1]) / 2];
  const start = Math.atan2((y - my) / ry, (x - mx) / rx);
  let turn = Math.atan2((-y - my) / ry, (-x - mx) / rx) - start;
  if (sweep && turn < 0) turn += Math.PI * 2;
  if (!sweep && turn > 0) turn -= Math.PI * 2;
  return (t) => {
    const a = start + turn * t;
    return [cx + rx * Math.cos(a) * cos - ry * Math.sin(a) * sin, cy + rx * Math.cos(a) * sin + ry * Math.sin(a) * cos];
  };
};

/** `snip` is the length of one straight cut along a curve. Left out, it follows the size of the drawing. Each M starts a new outline. */
export const scissors = (d: string, snip = 0, by = 0, seed = 1): Point[][] => {
  const outlines: Point[][] = [];
  let line: Point[] = [];
  let at: Point = [0, 0];
  let home: Point = [0, 0];
  /** The last handle, for the smooth commands. */
  let handle: Point | null = null;
  let last = '';
  const curves: { readonly line: Point[]; readonly index: number; readonly f: (t: number) => Point }[] = [];
  const bend = (f: (t: number) => Point): void => {
    curves.push({ line, index: line.length, f });
    line.push(f(1));
  };
  for (const { name, own, n } of read(d)) {
    const p = (i: number): Point => [(n[i] ?? 0) + (own ? at[0] : 0), (n[i + 1] ?? 0) + (own ? at[1] : 0)];
    const mirrored = (kinds: string): Point => (handle && kinds.includes(last) ? [2 * at[0] - handle[0], 2 * at[1] - handle[1]] : at);
    let next: Point = at;
    let held: Point | null = null;
    if (name === 'M') {
      next = p(0);
      line = [next];
      outlines.push(line);
      home = next;
    } else if (name === 'L') line.push(next = p(0));
    else if (name === 'H') line.push(next = [(n[0] ?? 0) + (own ? at[0] : 0), at[1]]);
    else if (name === 'V') line.push(next = [at[0], (n[0] ?? 0) + (own ? at[1] : 0)]);
    else if (name === 'C' || name === 'S') {
      const first = name === 'C' ? p(0) : mirrored('CS');
      held = p(name === 'C' ? 2 : 0);
      next = p(name === 'C' ? 4 : 2);
      bend(cubic(at, first, held, next));
    } else if (name === 'Q' || name === 'T') {
      held = name === 'Q' ? p(0) : mirrored('QT');
      next = p(name === 'Q' ? 2 : 0);
      const pull = (e: Point): Point => [e[0] + ((held?.[0] ?? 0) - e[0]) * (2 / 3), e[1] + ((held?.[1] ?? 0) - e[1]) * (2 / 3)];
      bend(cubic(at, pull(at), pull(next), next));
    } else if (name === 'A') {
      const [rx = 0, ry = 0, tilt = 0, large = 0, sweep = 0] = n;
      next = p(5);
      if (rx && ry) bend(arc(at, next, Math.abs(rx), Math.abs(ry), (tilt * Math.PI) / 180, large === 1, sweep === 1));
      else line.push(next);
    } else next = home;
    at = next;
    handle = held;
    last = name;
  }

  const every = outlines.flat();
  const reach = (axis: 0 | 1): number => Math.max(...every.map((p) => p[axis])) - Math.min(...every.map((p) => p[axis]));
  const step = snip || clamp(Math.max(reach(0), reach(1)) / 9, 2.5, 12);
  // From the back, so that the places noted earlier still hold.
  for (const { line: into, index, f } of curves.reverse()) {
    let length = 0;
    let before = f(0);
    for (let i = 1; i <= 16; i++) {
      const now = f(i / 16);
      length += Math.hypot(now[0] - before[0], now[1] - before[1]);
      before = now;
    }
    const many = Math.max(2, Math.round(length / step));
    into.splice(index, 0, ...Array.from({ length: many - 1 }, (_, i) => f((i + 1) / many)));
  }
  const random = rng(seed);
  const shake = (): number => (random() - 0.5) * 2 * by;
  return outlines.map((o) => {
    const [first, end] = [o[0], o.at(-1)];
    const shut = first && end && o.length > 1 && Math.hypot(first[0] - end[0], first[1] - end[1]) < 0.01;
    return (shut ? o.slice(0, -1) : o).map(([x, y]): Point => [x + shake(), y + shake()]);
  }).filter((o) => o.length > 2);
};
