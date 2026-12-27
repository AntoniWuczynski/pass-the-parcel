import type { GL } from './gl.js';

export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A cut-out stored as a distance field, so one small picture gives a sharp edge, a lit rim and a soft shadow at any size. */
export interface Shape {
  readonly layer: number;
  readonly uv: readonly [number, number, number, number];
  /** The quad to draw, padding included, in the shape's own units. */
  readonly quad: Bounds;
  /** Padding around the cut-out, in the shape's own units. */
  readonly pad: number;
  readonly texelsPerUnit: number;
}

const PAGE = 2048;
const FAR = 1e20;

/** This and the two after it follow tiny-sdf by Mapbox (licences/tiny-sdf.txt). */
const transform1d = (grid: Float64Array, offset: number, stride: number, n: number, f: Float64Array, v: Uint16Array, z: Float64Array): void => {
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  f[0] = grid[offset] ?? 0;
  for (let q = 1, k = 0, s = 0; q < n; q++) {
    f[q] = grid[offset + q * stride] ?? 0;
    const q2 = q * q;
    do {
      const r = v[k] ?? 0;
      s = ((f[q] ?? 0) - (f[r] ?? 0) + q2 - r * r) / (q - r) / 2;
    } while (s <= (z[k] ?? 0) && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  for (let q = 0, k = 0; q < n; q++) {
    while ((z[k + 1] ?? FAR) < q) k++;
    const r = v[k] ?? 0;
    grid[offset + q * stride] = (f[r] ?? 0) + (q - r) * (q - r);
  }
};

const transform2d = (grid: Float64Array, w: number, h: number): void => {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const v = new Uint16Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) transform1d(grid, x, w, h, f, v, z);
  for (let y = 0; y < h; y++) transform1d(grid, y * w, 1, w, f, v, z);
};

/** Signed distance in texels, positive inside, from an antialiased coverage picture (Felzenszwalb and Huttenlocher). */
const distanceField = (pixels: Uint8ClampedArray, w: number, h: number): Float32Array => {
  const outer = new Float64Array(w * h);
  const inner = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = (pixels[i * 4 + 3] ?? 0) / 255;
    if (a === 1) inner[i] = FAR;
    else if (a === 0) outer[i] = FAR;
    else {
      const d = 0.5 - a;
      outer[i] = d > 0 ? d * d : 0;
      inner[i] = d < 0 ? d * d : 0;
    }
  }
  transform2d(outer, w, h);
  transform2d(inner, w, h);
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = Math.sqrt(inner[i] ?? 0) - Math.sqrt(outer[i] ?? 0);
  return out;
};

const scratch = document.createElement('canvas');
const pen = scratch.getContext('2d', { willReadFrequently: true });

export class Atlas {
  readonly texture: WebGLTexture;
  private x = 0;
  private y = 0;
  private row = 0;
  private layer = 0;

  constructor(private readonly gl: GL, private readonly layers: number) {
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R16F, PAGE, PAGE, layers);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const) gl.texParameteri(gl.TEXTURE_2D_ARRAY, key, value);
  }

  get fill(): string {
    return (this.layer + this.y / PAGE).toFixed(2);
  }

  /** `res` is the longest side in texels, before padding. */
  cut(path: Path2D, bounds: Bounds, res = 160): Shape {
    return this.draw((c) => c.fill(path, 'evenodd'), bounds, res);
  }

  draw(paint: (c: CanvasRenderingContext2D) => void, bounds: Bounds, res = 160): Shape {
    if (!pen) throw new Error('No 2D canvas');
    const k = res / Math.max(bounds.w, bounds.h);
    const pad = Math.max(12, Math.round(res * 0.2));
    const w = Math.ceil(bounds.w * k) + pad * 2;
    const h = Math.ceil(bounds.h * k) + pad * 2;
    if (scratch.width < w || scratch.height < h) {
      scratch.width = Math.max(scratch.width, w);
      scratch.height = Math.max(scratch.height, h);
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, w, h);
    pen.setTransform(k, 0, 0, k, pad - bounds.x * k, pad - bounds.y * k);
    pen.fillStyle = '#000';
    paint(pen);
    const field = distanceField(pen.getImageData(0, 0, w, h).data, w, h);

    if (this.x + w > PAGE) {
      this.x = 0;
      this.y += this.row;
      this.row = 0;
    }
    if (this.y + h > PAGE) {
      this.layer++;
      this.x = this.y = this.row = 0;
    }
    if (this.layer >= this.layers) throw new Error(`Shape atlas is full (${this.layers} pages)`);
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, this.x, this.y, this.layer, w, h, 1, gl.RED, gl.FLOAT, field);
    const shape: Shape = {
      layer: this.layer,
      // One texel in from the edge, so a neighbour never bleeds through the filter.
      uv: [(this.x + 1) / PAGE, (this.y + 1) / PAGE, (w - 2) / PAGE, (h - 2) / PAGE],
      quad: { x: bounds.x - (pad - 1) / k, y: bounds.y - (pad - 1) / k, w: (w - 2) / k, h: (h - 2) / k },
      pad: (pad - 1) / k,
      texelsPerUnit: k,
    };
    this.x += w;
    this.row = Math.max(this.row, h);
    return shape;
  }

  dispose(): void {
    this.gl.deleteTexture(this.texture);
  }
}
