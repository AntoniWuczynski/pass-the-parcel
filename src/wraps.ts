import { type GL, textureFrom } from './gl.js';
import { HEX } from './ink.js';
import { hash, upright } from './math.js';
import type { Look, Paper } from './paper.js';
import { type Outline, cut } from './cut.js';
import type { Atlas, Shape } from './sdf.js';
import type { Layer } from './types.js';
import { printWrapping } from './wrap.js';

/** Torn corners of paper. Drawn once, reused for every layer. */
const TORN: readonly Outline[] = [
  [[-96, -52], [-61, -70], [-22, -61], [9, -78], [48, -66], [92, -71], [97, -30], [84, 2], [95, 31], [71, 58], [38, 49], [12, 67], [-29, 55], [-63, 71], [-92, 48], [-82, 12]],
  [[-88, -61], [-40, -52], [-3, -71], [44, -60], [81, -77], [90, -21], [71, 14], [83, 57], [33, 66], [-5, 52], [-37, 73], [-79, 61], [-95, 22], [-77, -14]],
  [[-99, -30], [-70, -63], [-31, -50], [2, -66], [51, -51], [99, -58], [86, -9], [93, 41], [52, 62], [22, 47], [-18, 63], [-61, 44], [-90, 52]],
];

interface Slot {
  readonly x: number;
  readonly y: number;
}

/** Where each layer's paper ends up: far places first, because the parcel starts large. */
const slots = (tall: boolean): Slot[] => {
  const [columns, rows] = tall ? [3, 5] : [5, 3];
  const all: Slot[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const x = (i - (columns - 1) / 2) / ((columns - 1) / 2);
      const y = (j - (rows - 1) / 2) / ((rows - 1) / 2);
      if (x || y) all.push({ x, y });
    }
  const order = [0, 11, 5, 13, 2, 8, 9, 4, 7, 1, 12, 6, 10, 3];
  return order.map((o) => all[o] ?? { x: 0, y: 0 });
};

export class Wraps {
  private readonly large = new Map<number, WebGLTexture>();
  private readonly small = new Map<number, WebGLTexture>();
  private readonly shapes: Shape[];

  constructor(private readonly gl: GL, atlas: Atlas, private readonly layers: readonly Layer[]) {
    this.shapes = TORN.map((outline) => cut(atlas, [outline], 190));
  }

  /** The full sheet. Only the two in use are kept. */
  sheet(index: number): WebGLTexture {
    const known = this.large.get(index);
    if (known) return known;
    for (const [key, texture] of this.large)
      if (Math.abs(key - index) > 1) {
        this.gl.deleteTexture(texture);
        this.large.delete(key);
      }
    const layer = this.layers[index];
    if (!layer) throw new Error(`No layer ${index}`);
    const texture = printWrapping(this.gl, layer.wrapping);
    this.large.set(index, texture);
    return texture;
  }

  /** A small print of a layer's paper, for its scraps on the floor. */
  scrap(index: number): WebGLTexture {
    let texture = this.small.get(index);
    if (!texture) {
      const layer = this.layers[index];
      if (!layer) throw new Error(`No layer ${index}`);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 512;
      const c = canvas.getContext('2d');
      if (!c) throw new Error('No 2D canvas');
      c.fillStyle = HEX[layer.wrapping.face];
      c.fillRect(0, 0, 512, 512);
      c.scale(0.5, 0.5);
      layer.wrapping.paint(c, 1024);
      texture = textureFrom(this.gl, canvas, { repeat: true, mipmap: true });
      this.small.set(index, texture);
    }
    return texture;
  }

  /** Four papers for the figures of the year, as far apart in the parcel as they can be. */
  get four(): readonly number[] {
    return [0, 1, 2, 3].map((i) => Math.round((i * (this.layers.length - 1)) / 3));
  }

  /** Middle of a layer's main scrap, in floor units. Its label keeps clear of the buttons above and of the hint below. */
  place(index: number, width: number, height: number): Slot {
    const tall = upright(width, height);
    const slot = slots(tall)[index % 14] ?? { x: 0, y: 0 };
    const jx = (hash(index, 3) - 0.5) * 0.12;
    const jy = (hash(index, 5) - 0.5) * 0.1;
    const high = Math.min(height * (tall ? 0.4 : 0.34), height / 1.8 - 118 - Math.min(width, height) * 0.04);
    return { x: (slot.x + jx) * width * (tall ? 0.33 : 0.4), y: (slot.y + jy) * high };
  }

  /** `landed` runs 0 to 1 while the pieces come down. `lift` raises the one under the pointer. */
  draw(paper: Paper, index: number, width: number, height: number, landed: number, lift: number): void {
    const at = this.place(index, width, height);
    const unit = Math.max(Math.min(width, height) / 900, 0.56);
    const print = this.scrap(index);
    for (let i = 2; i >= 0; i--) {
      const shape = this.shapes[(index + i) % this.shapes.length];
      if (!shape) continue;
      const h = (salt: number): number => hash(index * 3 + i, salt) - 0.5;
      const fall = (1 - landed) ** 2;
      const s = (i === 0 ? 1.12 : 0.34 + 0.22 * hash(index * 7 + i)) * unit;
      const spread = i === 0 ? 0 : 1;
      const look: Look = {
        print,
        repeat: 190 / (s / unit),
        c2: [0.95, 0.96, 0.98],
        r: h(1) * (i === 0 ? 0.7 : 6) + fall * h(2) * 5,
        rx: fall * h(3) * 4,
        ry: fall * h(4) * 4,
        z: 2 + i + fall * 520 + (i === 0 ? lift * 34 : 0),
        s,
        seed: index + i,
      };
      paper.put(shape, at.x + spread * h(6) * 300 * unit + fall * at.x * 0.8, at.y + spread * h(7) * 210 * unit + fall * at.y * 0.8, look);
    }
  }
}
