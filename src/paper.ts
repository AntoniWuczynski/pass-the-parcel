import { type GL, Program } from './gl.js';
import { PATTERNS, type PatternName } from './ink.js';
import type { RGB } from './math.js';
import type { Atlas, Shape } from './sdf.js';

const PATTERN = Object.fromEntries(PATTERNS.map((name, i) => [name, i])) as Record<PatternName, number>;

export interface Look {
  /** Colour of the face. */
  readonly c?: RGB;
  /** Second colour: pattern ink on the face, and the whole of the back. */
  readonly c2?: RGB;
  readonly pattern?: PatternName;
  /** Size of one pattern repeat, in the shape's own units. */
  readonly repeat?: number;
  /** A tiling picture printed on the face instead of a pattern. */
  readonly print?: WebGLTexture;
  /** Height above whatever it lies on. Decides the shadow. */
  readonly z?: number;
  /** Height of the thing it lies on. */
  readonly on?: number;
  readonly r?: number;
  readonly rx?: number;
  readonly ry?: number;
  /** Left becomes right, and the face stays the face. */
  readonly mirror?: boolean;
  readonly s?: number;
  readonly a?: number;
  /** Shadow strength, 1 by default. */
  readonly shade?: number;
  /** Keeps the grain of this piece different from its neighbours. */
  readonly seed?: number;
}

export interface RectLook extends Look {
  /** How far each corner may be off square, in units. */
  readonly off?: number;
}

const VERTEX = `
layout(location=0) in vec4 a0; // x y z scale
layout(location=1) in vec4 a1; // rx ry rz kind
layout(location=2) in vec4 a2; // uv rect, or w h off seed
layout(location=3) in vec4 a3; // quad in shape units
layout(location=4) in vec4 a4; // face colour, alpha
layout(location=5) in vec4 a5; // second colour, pattern
layout(location=6) in vec4 a6; // layer, texels per unit, repeat or pad, seed
uniform vec4 uView;  // offset, unit, turn
uniform vec2 uScreen;
uniform vec2 uEye;
uniform float uFocal;
uniform vec2 uBoogie; // how much, how far into the dance
out vec2 vLocal;
out vec2 vUv;
flat out vec4 vRect, vInk, vInk2, vMeta;
flat out float vKind;
flat out vec4 vLight; // tilt shade, facing, height px, unit px
void main() {
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 local = a3.xy + q * a3.zw;
  vLocal = local;
  bool mirror = a1.y > 90.;
  if (mirror) local.x = -local.x;
  vUv = a2.xy + q * a2.zw;
  float ry = mirror ? a1.y - 100. : a1.y;
  float cx = cos(a1.x), sx = sin(a1.x), cy = cos(ry), sy = sin(ry);
  float dance = uBoogie.x * sin(uBoogie.y + a0.x * .011 + a0.y * .007);
  float turn = a1.z + uView.w + dance * .2;
  float cz = cos(turn), sz = sin(turn);
  vec3 p = vec3(local * a0.w, 0.);
  p = vec3(p.x, p.y * cx, p.y * sx);
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  p.xy = mat2(cz, sz, -sz, cz) * p.xy;
  vec3 n = vec3(0., -sx, cx);
  n = vec3(n.z * sy, n.y, n.z * cy);
  n.xy = mat2(cz, sz, -sz, cz) * n.xy;
  float facing = n.z < 0. ? -1. : 1.;
  float cv = cos(uView.w), sv = sin(uView.w);
  vec2 at = mat2(cv, sv, -sv, cv) * a0.xy;
  float k = uView.z;
  bool shadow = a1.w == 1. || a1.w == 3.;
  float h = a0.z * k;
  vec3 w = vec3(uView.xy + (at + p.xy) * k, shadow ? a5.x * k : h + p.z * k);
  w.y -= abs(dance) * 16.;
  if (shadow) w.xy += vec2(.42, .8) * h + vec2(.6, 1.1);
  float persp = uFocal / max(uFocal - w.z, 60.);
  w.xy = uEye + (w.xy - uEye) * persp;
  gl_Position = vec4(w.x / uScreen.x * 2. - 1., 1. - w.y / uScreen.y * 2., 0., 1.);
  vec3 light = normalize(vec3(-.42, -.62, 1.));
  float lit = dot(n * facing, light) / light.z;
  vLight = vec4(clamp(mix(.62, 1., lit), .5, 1.16), facing, h, k * a0.w * persp);
  vRect = a2; vInk = a4; vInk2 = a5; vMeta = a6; vKind = a1.w;
}`;

/** Grain and pattern are shared with the wrapping sheets and the parcel. */
export const PAPER_GLSL = `
uniform sampler2D uGrain;
vec3 grained(vec3 c, vec2 px) {
  vec3 g = texture(uGrain, px / 512.).rgb;
  float b = texture(uGrain, px / 1700. + .37).b;
  float light = (g.r - .5) * .075 + (g.g - .5) * .16 + (b - .5) * .13;
  return c * (1. + light) + light * .035;
}
float ink(vec2 p, float kind) {
  vec2 f = fract(p) - .5;
  vec2 i = floor(p);
  float aa = max(fwidth(p.x), fwidth(p.y)) * .8 + 1e-5;
  if (kind < 1.5) { float s = abs(fract(p.x + p.y) - .5); return smoothstep(.25 - aa, .25 + aa, s); }
  if (kind < 2.5) { vec2 h = fract(sin(i * mat2(127.1, 311.7, 269.5, 183.3)) * 43758.5) - .5; vec2 d = abs(f - h * .12); float r = max(max(d.x, d.y), (d.x + d.y) * .72); return 1. - smoothstep(.24 - aa, .24 + aa, r); }
  if (kind < 3.5) { vec2 s = smoothstep(-aa, aa, abs(f) - .25); return (s.x + s.y) * .5; }
  if (kind < 4.5) return 1. - smoothstep(.05, .05 + aa, abs(f.y));
  if (kind < 5.5) return 1. - smoothstep(.04, .04 + aa, min(abs(f.x), abs(f.y)));
  if (kind < 6.5) { float s = abs(fract(p.y + abs(f.x) * .9) - .5); return smoothstep(.25 - aa, .25 + aa, s); }
  if (kind < 7.5) { float o = mod(i.y, 2.) * .5; vec2 g = vec2(fract(p.x + o) - .5, fract(p.y)); float r = length(vec2(g.x, g.y * .9)); return smoothstep(.44 - aa, .44, r) * (1. - smoothstep(.5, .5 + aa, r)); }
  if (kind < 8.5) { float s = texture(uGrain, vec2(p.x * .02, p.y * .35)).b; return smoothstep(.02 + aa, 0., abs(fract(s * 6. + p.y * .15) - .5) - .06); }
  if (kind < 9.5) { mat2 r = mat2(.8, .6, -.6, .8); vec2 g = fract(r * p) - .5; return 1. - smoothstep(.3 - aa, .3 + aa, length(g)); }
  float o = mod(i.y, 2.) * .5; vec2 g = abs(vec2(fract(p.x * .5 + o) - .5, f.y)); return smoothstep(.46 - aa, .46, g.x) + smoothstep(.43 - aa, .43, g.y);
}`;

const FRAGMENT = `
in vec2 vLocal;
in vec2 vUv;
flat in vec4 vRect, vInk, vInk2, vMeta;
flat in float vKind;
flat in vec4 vLight;
uniform sampler2DArray uShapes;
uniform sampler2D uPrint;
uniform float uDpr;
out vec4 frag;
${PAPER_GLSL}
float corner(float n) { return fract(sin(n * 91.7 + vRect.w * 17.3) * 43758.5453) - .5; }
float edge(vec2 p, vec2 a, vec2 b) { vec2 e = normalize(b - a); return dot(p - a, vec2(-e.y, e.x)); }
void main() {
  if (vKind > 3.5) {
    float q = clamp(1. - length(vLocal) / vRect.x, 0., 1.);
    float g = q * q * (3. - 2. * q) * vInk.a;
    g = max(g + (texture(uGrain, gl_FragCoord.xy / 512.).g - .5) * .03 * step(.001, g), 0.);
    frag = vec4(vInk.rgb * g, g * vRect.y);
    return;
  }
  float d;
  if (vKind > 1.5) {
    vec2 h = vRect.xy * .5;
    float o = vRect.z * 2.;
    vec2 a = vec2(-h.x, -h.y) + o * vec2(corner(1.), corner(2.));
    vec2 b = vec2(h.x, -h.y) + o * vec2(corner(3.), corner(4.));
    vec2 c = h + o * vec2(corner(5.), corner(6.));
    vec2 e = vec2(-h.x, h.y) + o * vec2(corner(7.), corner(8.));
    d = min(min(edge(vLocal, a, b), edge(vLocal, b, c)), min(edge(vLocal, c, e), edge(vLocal, e, a)));
  } else d = texture(uShapes, vec3(clamp(vUv, vRect.xy, vRect.xy + vRect.zw), vMeta.x)).r / vMeta.y;
  if (vKind == 1. || vKind == 3.) {
    float blur = 1.2 + vLight.z * .42;
    float s = smoothstep(-blur, blur, d * vLight.w - blur * .12);
    float a = s * s * mix(.44, .15, clamp(vLight.z / 130., 0., 1.)) * vInk.a;
    frag = vec4(vec3(.07, .03, .15) * a, a);
    return;
  }
  vec2 g = vec2(dFdx(d), -dFdy(d));
  float slope = max(length(g), 1e-6);
  float px = d / slope;
  float a = clamp(px + .5, 0., 1.);
  if (a <= 0.) discard;
  vec3 c = vInk.rgb;
  float pattern = vInk2.a;
  bool back = vLight.y < 0.;
  if (back) c = vInk2.rgb;
  else if (pattern > 49.) {
    vec4 t = texture(uPrint, vLocal / (pattern > 50.5 ? vMeta.zz : vMeta.yw) + .5);
    c = mix(c, t.rgb / max(t.a, 1e-3), t.a);
  } else if (pattern > 0.) c = mix(c, vInk2.rgb, clamp(ink(vLocal / vMeta.z, pattern), 0., 1.));
  c = grained(c, vLocal * vLight.w + vMeta.w * 173.);
  c *= vLight.x;
  vec2 dir = g / slope;
  float rim = 1. - smoothstep(0., 1.7 * uDpr, px);
  float facing = dot(dir, vec2(.56, .83));
  c += rim * max(facing, 0.) * .22;
  c *= 1. - rim * max(-facing, 0.) * .3;
  a *= vInk.a;
  frag = vec4(c * a, a);
}`;

const FLOATS = 28;
/** Where a shadow keeps the height of the surface it falls on. */
const UNDER = 20;
const FITTED = 50;
const TILED = 51;
const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [1, 1, 1];
const PLAIN: Look = {};

export interface View {
  /** Where scene (0, 0) sits on the page, in CSS pixels. */
  readonly x: number;
  readonly y: number;
  /** CSS pixels per scene unit. */
  readonly k: number;
  readonly turn: number;
}

interface Frame {
  readonly x: number;
  readonly y: number;
  readonly k: number;
  readonly turn: number;
}

/** Lays pieces of cut paper on top of each other, in order, with real shadows. */
export class Paper {
  private readonly program: Program;
  private readonly vao: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  private data = new Float32Array(FLOATS * 1024);
  private count = 0;
  private printing: WebGLTexture | null = null;
  private shapes: Atlas | null = null;
  private view: View = { x: 0, y: 0, k: 1, turn: 0 };
  private screen: readonly [number, number, number] = [1, 1, 1];
  private readonly stack: Frame[] = [];
  private frame: Frame = { x: 0, y: 0, k: 1, turn: 0 };
  private tinting = false;
  /** Fades everything put down while it is below 1. */
  opacity = 1;
  /** How much everything dances, and where it is in the dance. */
  boogie: readonly [number, number] = [0, 0];

  constructor(private readonly gl: GL, private readonly grain: WebGLTexture, private readonly blank: WebGLTexture) {
    this.program = new Program(gl, VERTEX, FRAGMENT);
    this.vao = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 7; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  }

  begin(atlas: Atlas, view: View, width: number, height: number, dpr: number): void {
    this.clip();
    this.shapes = atlas;
    this.view = view;
    this.screen = [width, height, dpr];
    this.stack.length = 0;
    this.frame = { x: 0, y: 0, k: 1, turn: 0 };
    this.opacity = 1;
    this.tinting = false;
  }

  /** Everything until the matching pop is placed relative to this point, like a hand holding a puppet. */
  push(x: number, y: number, turn = 0, scale = 1): void {
    const f = this.frame;
    this.stack.push(f);
    const c = Math.cos(f.turn) * f.k;
    const s = Math.sin(f.turn) * f.k;
    this.frame = { x: f.x + x * c - y * s, y: f.y + x * s + y * c, k: f.k * scale, turn: f.turn + turn };
  }

  /** Where a point of the current push ends up in scene units, and how much bigger things are there. */
  where(x: number, y: number): readonly [x: number, y: number, scale: number] {
    const f = this.frame;
    const c = Math.cos(f.turn) * f.k;
    const s = Math.sin(f.turn) * f.k;
    return [f.x + x * c - y * s, f.y + x * s + y * c, f.k];
  }

  pop(): void {
    this.frame = this.stack.pop() ?? this.frame;
  }

  put(shape: Shape, x: number, y: number, look: Look = PLAIN): void {
    const { uv, quad } = shape;
    this.piece(x, y, look, 0, uv[0], uv[1], uv[2], uv[3], quad.x, quad.y, quad.w, quad.h, this.surface(look), shape.layer, shape.texelsPerUnit, look.repeat ?? 1, look.seed ?? 0);
  }

  rect(x: number, y: number, w: number, h: number, look: RectLook = PLAIN): void {
    const pad = 4 + Math.max(0, look.z ?? 0) * 0.8 + (look.off ?? 0) * 2;
    this.piece(x, y, look, 2, w, h, look.off ?? 0, look.seed ?? 1, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2, this.surface(look), 0, 1, look.repeat ?? 1, look.seed ?? 0);
  }

  /** A rectangle carrying a printed picture. */
  print(texture: WebGLTexture, x: number, y: number, w: number, h: number, look: RectLook = PLAIN): void {
    this.load(texture);
    const pad = 4 + Math.max(0, look.z ?? 0) * 0.8 + (look.off ?? 0) * 2;
    this.piece(x, y, look, 2, w, h, look.off ?? 0, look.seed ?? 1, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2, FITTED, 0, w, 0, h);
  }

  /** Only the shadow of a rectangle, for solid things drawn some other way. */
  shadow(x: number, y: number, w: number, h: number, look: RectLook): void {
    const f = this.frame;
    const z = look.z ?? 1;
    const pad = 4 + z;
    this.write(f.x + x, f.y + y, z, f.k, look, f.turn, 3, w, h, look.off ?? 0, 1, -w / 2 - pad, -h / 2 - pad, w + pad * 2, h + pad * 2, BLACK, look.shade ?? 1, BLACK, 0, 0, 1, 1, 0);
  }

  /** A soft pool of light. `solid` 0 adds light, 1 lays the colour on like mist. */
  glow(x: number, y: number, radius: number, c: RGB, a = 1, solid = 0): void {
    const f = this.frame;
    const cos = Math.cos(f.turn) * f.k;
    const sin = Math.sin(f.turn) * f.k;
    const alpha = a * this.opacity;
    if (alpha <= 0.002) return;
    this.write(f.x + x * cos - y * sin, f.y + x * sin + y * cos, 0, f.k, PLAIN, 0, 4, radius, solid, 0, 0, -radius, -radius, radius * 2, radius * 2, c, alpha, BLACK, 0, 0, 1, 1, 0);
  }

  /** Pieces laid down while this is on tint what is under them, like tissue. */
  multiply(on: boolean): void {
    this.flush();
    this.tinting = on;
  }

  /** Nothing shows outside this rectangle until it is called again without one. */
  clip(x?: number, y = 0, w = 0, h = 0): void {
    this.flush();
    const { gl, view, frame: f } = this;
    if (x === undefined) {
      gl.disable(gl.SCISSOR_TEST);
      return;
    }
    const [, height, dpr] = this.screen;
    const left = (view.x + (f.x + x * f.k) * view.k) * dpr;
    const top = (view.y + (f.y + y * f.k) * view.k) * dpr;
    const wide = w * f.k * view.k * dpr;
    const high = h * f.k * view.k * dpr;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.round(left), Math.round(height * dpr - top - high), Math.max(0, Math.round(wide)), Math.max(0, Math.round(high)));
  }

  private surface(look: Look): number {
    if (!look.print) return look.pattern ? PATTERN[look.pattern] : 0;
    this.load(look.print);
    return TILED;
  }

  /** A chapter is about to delete its pictures, so don't hold on to one. */
  forget(): void {
    this.flush();
    this.printing = null;
  }

  private load(texture: WebGLTexture): void {
    if (this.printing === texture) return;
    this.flush();
    this.printing = texture;
  }

  private piece(x: number, y: number, look: Look, kind: number, r0: number, r1: number, r2: number, r3: number, qx: number, qy: number, qw: number, qh: number, pattern: number, m0: number, m1: number, m2: number, m3: number): void {
    const alpha = (look.a ?? 1) * this.opacity;
    if (alpha <= 0.002) return;
    const f = this.frame;
    const c = Math.cos(f.turn) * f.k;
    const s = Math.sin(f.turn) * f.k;
    const px = f.x + x * c - y * s;
    const py = f.y + x * s + y * c;
    const z = look.z ?? 1.5;
    const shade = (look.shade ?? 1) * alpha;
    const scale = (look.s ?? 1) * f.k;
    const face = look.c ?? WHITE;
    if (shade > 0) {
      this.write(px, py, z - (look.on ?? 0), scale, look, f.turn, kind + 1, r0, r1, r2, r3, qx, qy, qw, qh, BLACK, shade, BLACK, 0, m0, m1, m2, m3);
      this.data[(this.count - 1) * FLOATS + UNDER] = look.on ?? 0;
    }
    this.write(px, py, z, scale, look, f.turn, kind, r0, r1, r2, r3, qx, qy, qw, qh, face, alpha, look.c2 ?? face, pattern, m0, m1, m2, m3);
  }

  /** Thousands of these a frame, so it writes numbers straight into the buffer and allocates nothing. */
  private write(x: number, y: number, z: number, scale: number, look: Look, turn: number, kind: number, r0: number, r1: number, r2: number, r3: number, qx: number, qy: number, qw: number, qh: number, c: RGB, a: number, c2: RGB, pattern: number, m0: number, m1: number, m2: number, m3: number): void {
    if ((this.count + 1) * FLOATS > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const d = this.data;
    let i = this.count * FLOATS;
    d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = scale;
    d[i++] = look.rx ?? 0; d[i++] = (look.ry ?? 0) + (look.mirror ? 100 : 0); d[i++] = (look.r ?? 0) + turn; d[i++] = kind;
    d[i++] = r0; d[i++] = r1; d[i++] = r2; d[i++] = r3;
    d[i++] = qx; d[i++] = qy; d[i++] = qw; d[i++] = qh;
    d[i++] = c[0]; d[i++] = c[1]; d[i++] = c[2]; d[i++] = a;
    d[i++] = c2[0]; d[i++] = c2[1]; d[i++] = c2[2]; d[i++] = pattern;
    d[i++] = m0; d[i++] = m1; d[i++] = m2; d[i] = m3;
    this.count++;
  }

  flush(): void {
    if (!this.count || !this.shapes) {
      this.count = 0;
      return;
    }
    const { gl, view } = this;
    const [width, height, dpr] = this.screen;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(this.tinting ? gl.DST_COLOR : gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.program
      .use()
      .f('uView', view.x, view.y, view.k, view.turn)
      .f('uScreen', width, height)
      .f('uEye', width / 2, height / 2)
      .f('uFocal', FOCAL)
      .f('uDpr', dpr)
      .f('uBoogie', ...this.boogie)
      .texture('uShapes', 0, this.shapes.texture, gl.TEXTURE_2D_ARRAY)
      .texture('uGrain', 1, this.grain)
      .texture('uPrint', 2, this.printing ?? this.blank);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.bindVertexArray(null);
    this.count = 0;
  }
}

/** Distance from the eye to the table, in CSS pixels. Shared by paper, parcel and sheet so they agree. */
export const FOCAL = 1700;
