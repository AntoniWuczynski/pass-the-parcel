export type RGB = readonly [number, number, number];
export type Point = readonly [number, number];
type Rng = () => number;

export const TAU = Math.PI * 2;

export const clamp = (x: number, lo = 0, hi = 1): number => (x < lo ? lo : x > hi ? hi : x);
/** When the words go under the picture instead of beside it. The style sheet hears of it through the class `tall`. */
export const upright = (width: number, height: number): boolean => height > width * 0.78;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const span = (x: number, a: number, b: number): number => clamp((x - a) / (b - a));
export const smooth = (x: number, a = 0, b = 1): number => {
  const t = span(x, a, b);
  return t * t * (3 - 2 * t);
};

/** Paper lands fast and settles for a long time. Nothing here bounces. */
export const settle = (t: number): number => 1 - (1 - clamp(t)) ** 4;
export const leave = (t: number): number => clamp(t) ** 3;
export const glide = (t: number): number => {
  const x = clamp(t);
  return x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2;
};

/** Frame-rate independent approach towards a target. */
export const follow = (from: number, to: number, rate: number, dt: number): number => lerp(from, to, 1 - Math.exp(-rate * dt));

export const mix3 = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export const rng = (seed: number): Rng => {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** One stable random number for an index, for things that must look the same on every visit. */
export const hash = (n: number, salt = 0): number => {
  const s = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const wobble = (t: number, seed = 0): number => Math.sin(t * 0.71 + seed * 3.1) * 0.6 + Math.sin(t * 1.93 + seed * 7.7) * 0.4;

export const hex = (h: string): RGB => {
  const n = Number.parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
