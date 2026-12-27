import { type GL, textureBytes } from './gl.js';
import { TAU, rng } from './math.js';

/** Tileable value noise, a few octaves deep. */
const clouds = (size: number, cells: number, octaves: number, seed: number): Float32Array => {
  const out = new Float32Array(size * size);
  let amplitude = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const random = rng(seed + o * 17);
    const lattice = Float32Array.from({ length: n * n }, random);
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const at = (i: number, j: number): number => lattice[(j % n) * n + (i % n)] ?? 0;
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
        const low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
        out[y * size + x] = (out[y * size + x] ?? 0) + (top + (low - top) * sy) * amplitude;
      }
    }
    total += amplitude;
    amplitude *= 0.5;
  }
  return out.map((v) => v / total);
};

/** Long soft fibres pressed into the sheet, wrapped at the edges so the picture tiles. */
const fibres = (size: number, count: number, seed: number): Uint8ClampedArray => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return new Uint8ClampedArray(size * size * 4);
  c.fillStyle = '#808080';
  c.fillRect(0, 0, size, size);
  const random = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = random() * size;
    const y = random() * size;
    const a = random() * TAU;
    const l = 5 + random() * 22;
    const bend = (random() - 0.5) * 16;
    c.strokeStyle = random() > 0.45 ? 'rgba(255,255,255,.34)' : 'rgba(0,0,0,.26)';
    c.lineWidth = 0.5 + random() * 0.8;
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        c.beginPath();
        c.moveTo(x + ox, y + oy);
        c.quadraticCurveTo(x + ox + (Math.cos(a) * l) / 2 + Math.sin(a) * bend, y + oy + (Math.sin(a) * l) / 2 - Math.cos(a) * bend, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
        c.stroke();
      }
  }
  return c.getImageData(0, 0, size, size).data;
};

/** Creases of paper that has been round a box: distance to the nearest fold of a tiled Voronoi pattern. */
const creases = (size: number, cells: number, seed: number): Float32Array => {
  const random = rng(seed);
  const points = Array.from({ length: cells * cells }, (_, i) => [((i % cells) + random()) / cells, (Math.floor(i / cells) + random()) / cells, random()] as const);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const cx = Math.floor(u * cells);
      const cy = Math.floor(v * cells);
      let first = 9;
      let second = 9;
      let tone = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const p = points[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)];
          if (!p) continue;
          const dx = p[0] + Math.floor((cx + i) / cells) - u;
          const dy = p[1] + Math.floor((cy + j) / cells) - v;
          const d = Math.hypot(dx, dy) * cells;
          if (d < first) {
            second = first;
            first = d;
            tone = p[2];
          } else if (d < second) second = d;
        }
      out[y * size + x] = Math.min(1, (second - first) * 1.6) * 0.3 + tone * 0.5 * Math.min(1, (second - first) * 1.1);
    }
  return out;
};

const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

/** R speckle, G fibres, B cloud, A crease height. */
export const makeGrain = (gl: GL): WebGLTexture => {
  const size = 512;
  const speckle = rng(3);
  const cloud = clouds(size, 4, 5, 11);
  const fibre = fibres(size, 1500, 5);
  const crease = creases(size, 4, 23);
  const data = new Uint8Array(size * size * 4);
  let last = 0.5;
  for (let i = 0; i < size * size; i++) {
    last = last * 0.35 + speckle() * 0.65;
    data[i * 4] = byte(last * 255);
    data[i * 4 + 1] = fibre[i * 4] ?? 128;
    data[i * 4 + 2] = byte((cloud[i] ?? 0.5) * 255);
    data[i * 4 + 3] = byte((crease[i] ?? 0.5) * 255);
  }
  return textureBytes(gl, size, data, { repeat: true, mipmap: true });
};
