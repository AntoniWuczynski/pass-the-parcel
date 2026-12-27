import type { RGB } from './math.js';

export type GL = WebGL2RenderingContext;

export const createGL = (canvas: HTMLCanvasElement): GL | null =>
  canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' });

const compile = (gl: GL, type: number, source: string): WebGLShader => {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('The graphics context was lost');
  gl.shaderSource(shader, `#version 300 es\nprecision highp float;\nprecision highp sampler2DArray;\n${source}`);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`${gl.getShaderInfoLog(shader) ?? 'Shader failed'}\n${source}`);
  return shader;
};

export class Program {
  private readonly id: WebGLProgram;
  private readonly slots = new Map<string, WebGLUniformLocation | null>();

  constructor(private readonly gl: GL, vertex: string, fragment: string) {
    this.id = gl.createProgram();
    for (const shader of [compile(gl, gl.VERTEX_SHADER, vertex), compile(gl, gl.FRAGMENT_SHADER, fragment)]) {
      gl.attachShader(this.id, shader);
      // It goes when the program goes.
      gl.deleteShader(shader);
    }
    gl.linkProgram(this.id);
    if (!gl.getProgramParameter(this.id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.id) ?? 'Program failed to link');
  }

  dispose(): void {
    this.gl.deleteProgram(this.id);
  }

  use(): this {
    this.gl.useProgram(this.id);
    return this;
  }

  private at(name: string): WebGLUniformLocation | null {
    let slot = this.slots.get(name);
    if (slot === undefined) {
      slot = this.gl.getUniformLocation(this.id, name);
      this.slots.set(name, slot);
    }
    return slot;
  }

  f(name: string, x: number, y?: number, z?: number, w?: number): this {
    const { gl } = this;
    const at = this.at(name);
    if (w !== undefined) gl.uniform4f(at, x, y ?? 0, z ?? 0, w);
    else if (z !== undefined) gl.uniform3f(at, x, y ?? 0, z);
    else if (y !== undefined) gl.uniform2f(at, x, y);
    else gl.uniform1f(at, x);
    return this;
  }

  rgb(name: string, c: RGB): this {
    return this.f(name, c[0], c[1], c[2]);
  }

  i(name: string, x: number): this {
    this.gl.uniform1i(this.at(name), x);
    return this;
  }

  floats(name: string, values: Float32Array): this {
    this.gl.uniform1fv(this.at(name), values);
    return this;
  }

  texture(name: string, unit: number, texture: WebGLTexture, target: number = this.gl.TEXTURE_2D): this {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(target, texture);
    return this.i(name, unit);
  }
}

interface TextureOptions {
  readonly repeat?: boolean;
  readonly mipmap?: boolean;
}

const configure = (gl: GL, { repeat = false, mipmap = false }: TextureOptions): void => {
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
};

export const textureFrom = (gl: GL, source: HTMLCanvasElement | OffscreenCanvas, options: TextureOptions = {}): WebGLTexture => {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  configure(gl, options);
  return texture;
};

export const textureBytes = (gl: GL, size: number, data: Uint8Array, options: TextureOptions = {}): WebGLTexture => {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  configure(gl, options);
  return texture;
};

/** An off-screen picture, resized on demand. The finished chapter is photographed into one before the camera pulls back. */
export class Picture {
  readonly texture: WebGLTexture;
  private readonly frame: WebGLFramebuffer;
  private width = 0;
  private height = 0;

  constructor(private readonly gl: GL) {
    this.texture = gl.createTexture();
    this.frame = gl.createFramebuffer();
  }

  bind(width: number, height: number): void {
    const { gl } = this;
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      configure(gl, {});
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.viewport(0, 0, width, height);
  }
}

/** Fullscreen triangle: vUv runs 0..1 with y down, like the page. */
export const SCREEN_VERTEX = `
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = vec2(p.x, 1. - p.y);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

export const drawScreen = (gl: GL, empty: WebGLVertexArrayObject): void => {
  gl.bindVertexArray(empty);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};
