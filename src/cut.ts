import { TAU, type Point, lerp, rng } from './math.js';
import { scissors } from './scissors.js';
import type { Atlas, Bounds, Shape } from './sdf.js';

/** Scissors. Every outline here is a run of straight cuts, never a true curve. */
export type Outline = readonly Point[];

export const boundsOf = (outlines: readonly Outline[]): Bounds => {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const outline of outlines)
    for (const [x, y] of outline) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

/** How much paper an outline takes, whatever has been cut out of it. */
export const areaOf = (o: Outline): number =>
  Math.abs(o.reduce((sum, [x, y], i) => {
    const [nx, ny] = o[(i + 1) % o.length] ?? [x, y];
    return sum + x * ny - nx * y;
  }, 0)) / 2;

export const toPath = (outlines: readonly Outline[]): Path2D => {
  const path = new Path2D();
  for (const outline of outlines) {
    outline.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
  }
  return path;
};

/** One sheet of paper, holes included: overlapping outlines cancel out. */
export const cut = (atlas: Atlas, outlines: readonly Outline[], res?: number): Shape => atlas.cut(toPath(outlines), boundsOf(outlines), res);

/** Several outlines cut as one sheet: where they overlap they join up. `out` is snipped from the middle afterwards. */
export const together = (atlas: Atlas, outlines: readonly Outline[], res: number, out?: Outline): Shape =>
  atlas.draw((c) => {
    for (const o of outlines) c.fill(toPath([o]));
    if (!out) return;
    c.globalCompositeOperation = 'destination-out';
    c.fill(toPath([out]));
    c.globalCompositeOperation = 'source-over';
  }, boundsOf(outlines), res);

/** Several sheets joined up, each with its own holes. `edge` is how much further the new one reaches than they do. */
export const joined = (atlas: Atlas, sheets: readonly (readonly Outline[])[], res: number, edge = 0): Shape => {
  const { x, y, w, h } = boundsOf(sheets.flat());
  return atlas.draw((c) => {
    [c.lineJoin, c.lineWidth] = ['round', edge * 2];
    for (const path of sheets.map(toPath)) {
      c.fill(path, 'evenodd');
      if (edge) c.stroke(path);
    }
  }, { x: x - edge, y: y - edge, w: w + edge * 2, h: h + edge * 2 }, res);
};

export const nudge = (points: Outline, by: number, seed = 1): Outline => {
  const r = rng(seed);
  return points.map(([x, y]) => [x + (r() - 0.5) * 2 * by, y + (r() - 0.5) * 2 * by]);
};

export const move = (points: Outline, dx: number, dy: number, scale = 1, turn = 0): Outline => {
  const c = Math.cos(turn) * scale;
  const s = Math.sin(turn) * scale;
  return points.map(([x, y]) => [x * c - y * s + dx, x * s + y * c + dy]);
};

/** A strip that follows a bent line, with its own width at each point. */
export const strip = (line: readonly (readonly [x: number, y: number, w: number])[]): Outline => {
  const left: Point[] = [];
  const right: Point[] = [];
  line.forEach(([x, y, w], i) => {
    const [ax, ay] = line[Math.max(0, i - 1)] ?? [x, y];
    const [bx, by] = line[Math.min(line.length - 1, i + 1)] ?? [x, y];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const [nx, ny] = [(-(by - ay) / l) * w * 0.5, ((bx - ax) / l) * w * 0.5];
    left.push([x + nx, y + ny]);
    right.unshift([x - nx, y - ny]);
  });
  return [...left, ...right];
};

export const mirror = (points: Outline): Outline => points.map(([x, y]) => [-x, y]);

export const box = (w: number, h: number, by = 0, seed = 1): Outline =>
  nudge([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], by, seed);

export const disc = (r: number, sides = 11, by = 0.05, seed = 1, squash = 1): Outline => {
  const random = rng(seed);
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + (random() - 0.5) * 0.5) / sides) * TAU;
    const k = r * (1 + (random() - 0.5) * 2 * by);
    return [Math.cos(a) * k, Math.sin(a) * k * squash] as const;
  });
};

export const star = (points: number, outer: number, inner: number, by = 0.04, seed = 1): Outline => {
  const random = rng(seed);
  return Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * TAU - TAU / 4;
    const k = (i % 2 ? inner : outer) * (1 + (random() - 0.5) * 2 * by);
    return [Math.cos(a) * k, Math.sin(a) * k] as const;
  });
};

/** A strip whose lower edge is a row of points or scallops. */
export const fringe = (w: number, h: number, teeth: number, depth: number, round = false): Outline => {
  const out: Point[] = [[-w / 2, -h / 2], [w / 2, -h / 2]];
  const step = w / teeth;
  for (let i = teeth; i > 0; i--) {
    const x = -w / 2 + i * step;
    if (round) out.push([x, h / 2 - depth], [x - step * 0.12, h / 2 - depth * 0.35], [x - step * 0.35, h / 2], [x - step * 0.65, h / 2], [x - step * 0.88, h / 2 - depth * 0.35]);
    else out.push([x, h / 2 - depth], [x - step / 2, h / 2]);
  }
  out.push([-w / 2, h / 2 - depth]);
  return out;
};

/** Follows a drawn curve (SVG path data) with straight cuts of roughly `step` units. Each M starts a new outline. */
export const along = (d: string, step = 12, by = 0, seed = 1): Outline[] =>
  d
    .split(/(?=M)/)
    .filter((part) => part.trim())
    .map((part, index) => {
      // Measured along much finer cuts. A path element would measure all of itself again for every single point.
      const [fine = []] = scissors(part, step / 8);
      let length = 0;
      const edges = fine.map((from, i) => {
        const to = fine[i + 1] ?? fine[0] ?? from;
        const edge = { from, to, at: length, long: Math.hypot(to[0] - from[0], to[1] - from[1]) };
        length += edge.long;
        return edge;
      });
      const n = Math.max(3, Math.round(length / step));
      const points = Array.from({ length: n }, (_, i): Point => {
        const far = (i / n) * length;
        const edge = edges.findLast((e) => e.at <= far);
        const t = edge?.long ? (far - edge.at) / edge.long : 0;
        return edge ? [lerp(edge.from[0], edge.to[0], t), lerp(edge.from[1], edge.to[1], t)] : [0, 0];
      });
      return nudge(points, by, seed + index);
    });

/** Straight pieces kept exactly: "x,y x,y x,y". */
export const pts = (list: string, by = 0, seed = 1): Outline =>
  nudge(
    list.trim().split(/\s+/).map((pair) => {
      const [x = 0, y = 0] = pair.split(',').map(Number);
      return [x, y] as const;
    }),
    by,
    seed,
  );
