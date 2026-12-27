import { type GL, Program, SCREEN_VERTEX, drawScreen } from './gl.js';
import { INK } from './ink.js';
import { type RGB, clamp, follow, glide, hash, leave, lerp, mix3, smooth } from './math.js';
import { FOCAL, PAPER_GLSL } from './paper.js';

/** One sheet of wrapping paper across the whole window, and the tear that opens it. */

const ROWS = 64;
const COLUMNS = 72;
const NICK = 0.085;

const FOLD_GLSL = `
uniform float uPath[${ROWS + 1}];
uniform vec2 uSize;
uniform float uFront, uAngle, uCurl, uAway;
float pathAt(float y) {
  float f = clamp(y / uSize.y, 0., 1.) * ${ROWS}.;
  int i = int(min(floor(f), ${ROWS - 1}.));
  return mix(uPath[i], uPath[i + 1], f - float(i));
}
vec2 apex() { float y = uFront * uSize.y; return vec2(pathAt(y), y); }
vec2 awayBy(float side) { return vec2(side * (uSize.x * .62 + 260.) * uAway, uSize.y * .1 * uAway); }
`;

const VERTEX = `
layout(location=0) in vec2 aGrid;
uniform float uSide;
${FOLD_GLSL}
out vec2 vFlat;
out float vGap;
out vec4 vFold; // s, r, R, cos of the bend
out float vLit;
void main() {
  float m = 60.;
  float y = mix(-m, uSize.y + m, aGrid.y);
  float path = pathAt(y);
  float outer = uSide < 0. ? -m : uSize.x + m;
  float x = mix(outer, path - uSide * 26., aGrid.x);
  vec2 p = vec2(x, y);
  vFlat = p;
  vGap = uSide * (x - path);
  vec2 f = apex();
  vec2 along = vec2(uSide * sin(uAngle), -cos(uAngle));
  vec2 n = vec2(-uSide * cos(uAngle), -sin(uAngle));
  float s = dot(p - f, n);
  float r = dot(p - f, along);
  float R = max(r, 0.) * tan(uAngle) / uCurl + 3.;
  float bend = max(s, 0.) / R * smoothstep(0., 46., r);
  bend = min(bend, 5.2);
  float z = 0.;
  if (bend > 0.) {
    p = f + along * r + n * R * sin(bend);
    z = R * (1. - cos(bend));
  }
  vec3 normal = vec3(-sin(bend) * n, cos(bend));
  vec3 light = normalize(vec3(-.42, -.62, 1.));
  float face = normal.z < 0. ? -1. : 1.;
  vLit = clamp(.42 + .58 * dot(normal * face, light) / light.z, .3, 1.2);
  vFold = vec4(s, r, R, normal.z);
  float turn = uSide * uAway * .5;
  vec2 c = vec2(uSide < 0. ? 0. : uSize.x, uSize.y * .9);
  p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (p - c) + c + awayBy(uSide);
  z += uAway * 260.;
  float persp = ${FOCAL}. / (${FOCAL}. - min(z, 900.));
  p = uSize * .5 + (p - uSize * .5) * persp;
  gl_Position = vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., -z / 2000., 1.);
}`;

const FRAGMENT = `
in vec2 vFlat;
in float vGap;
in vec4 vFold;
in float vLit;
uniform sampler2D uWrap;
uniform vec3 uBack;
uniform vec2 uSize;
uniform float uTile, uSide, uFront, uSeed, uDpr;
out vec4 frag;
${PAPER_GLSL}
float rough(float y) {
  float a = texture(uGrain, vec2(y / 900., uSeed)).b - .5;
  float b = texture(uGrain, vec2(y / 210., uSeed + .31)).b - .5;
  float c = texture(uGrain, vec2(y / 300., uSeed + .7)).r - .5;
  return a * 46. + b * 17. + c * 3.5;
}
void main() {
  float above = uFront * uSize.y - vFlat.y;
  float torn = smoothstep(0., 30., above);
  float ragged = rough(vFlat.y) * uSide * smoothstep(0., 130., above);
  float gap = vGap + ragged;
  float aa = max(fwidth(gap), 1e-4);
  float alpha = above > 0. ? clamp(gap / aa + .5, 0., 1.) : 1.;
  if (alpha <= 0.) discard;
  vec2 at = (vFlat - uSize * .5) / uTile + .5;
  vec3 print = texture(uWrap, at).rgb;
  bool back = vFold.w < 0.;
  vec3 c;
  vec2 g = vFlat / 760.;
  float e = 5. / 760.;
  float height = texture(uGrain, g).a;
  float slope = (texture(uGrain, g + vec2(e, 0.)).a - height) * .5 + (texture(uGrain, g + vec2(0., e)).a - height) * .8;
  if (back) c = grained(mix(uBack, print, .07), vFlat);
  else {
    c = grained(print, vFlat);
    float n = texture(uGrain, vec2(vFlat.y / 160., uSeed + .11)).b;
    float width = uSide < 0. ? 1.5 + n * 7. : 6. + n * 22.;
    float core = (1. - smoothstep(width * .72, width, gap)) * smoothstep(0., 90., above);
    float hairs = texture(uGrain, vFlat / 190.).g;
    c = mix(c, vec3(.97, .97, .99) * (.84 + hairs * .22), core);
    c *= 1. - .16 * torn * smoothstep(width + 5., width, gap) * (1. - core);
    float r = max(vFold.y, 0.);
    float dark = exp(min(vFold.x, 0.) / (vFold.z * 1.25 + 5.)) * smoothstep(0., 60., r) * step(vFold.x, 0.);
    c *= 1. - dark * (uSide < 0. ? .26 : .5);
  }
  c *= 1. - slope * .85;
  c *= vLit;
  frag = vec4(c * alpha, alpha);
}`;

const SHADE_FRAGMENT = `
in vec2 vUv;
uniform vec3 uShade;
out vec4 frag;
${FOLD_GLSL}
float side(vec2 p, float s) {
  p -= awayBy(s);
  vec2 f = apex();
  vec2 along = vec2(s * sin(uAngle), -cos(uAngle));
  vec2 n = vec2(-s * cos(uAngle), -sin(uAngle));
  float r = dot(p - f, along);
  float R = max(r, 0.) * tan(uAngle) / uCurl + 3.;
  float d = max(dot(p - f, n) - R, 0.);
  return exp(-d / (16. + R * (s < 0. ? 1.5 : .7))) * (s < 0. ? .62 : .4) * smoothstep(-14., 6., r);
}
void main() {
  vec2 p = vUv * uSize;
  float a = 1. - (1. - side(p, -1.)) * (1. - side(p, 1.));
  a *= 1. - uAway;
  frag = vec4(uShade * a, a);
}`;

export class Sheet {
  private readonly program: Program;
  private readonly shade: Program;
  private readonly grid: WebGLVertexArrayObject;
  private readonly empty: WebGLVertexArrayObject;
  private readonly count: number;
  private readonly path = new Float32Array(ROWS + 1);
  private width = 1;
  private height = 1;
  private seed = 0;
  private front = 0;
  private target = NICK;
  private away = 0;
  private pulling = false;
  private travelled = 0;
  private last: readonly [number, number] | null = null;
  private idle = 0;
  /** Pixels torn per second, for the sound. */
  speed = 0;

  constructor(private readonly gl: GL, private readonly grain: WebGLTexture) {
    this.program = new Program(gl, VERTEX, FRAGMENT);
    this.shade = new Program(gl, SCREEN_VERTEX, SHADE_FRAGMENT);
    this.empty = gl.createVertexArray();
    this.grid = gl.createVertexArray();
    const points: number[] = [];
    const corner = (i: number, j: number): void => void points.push(i / COLUMNS, j / ROWS);
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLUMNS; i++) {
        corner(i, j); corner(i + 1, j); corner(i, j + 1);
        corner(i, j + 1); corner(i + 1, j); corner(i + 1, j + 1);
      }
    this.count = points.length / 2;
    gl.bindVertexArray(this.grid);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  /** Lays a fresh, whole sheet. */
  lay(width: number, height: number, seed: number): void {
    this.width = width;
    this.height = height;
    this.seed = seed;
    this.front = 0;
    this.target = NICK;
    this.away = 0;
    this.pulling = false;
    this.travelled = 0;
    this.last = null;
    this.idle = 0;
    const start = 0.5 + (hash(seed, 4) - 0.5) * 0.16;
    for (let i = 0; i <= ROWS; i++) {
      const y = i / ROWS;
      this.path[i] = width * (start + Math.sin(y * 5 + seed) * 0.022 + Math.sin(y * 13 + seed * 2.3) * 0.008);
    }
  }

  /** Nothing covers the page. */
  clear(): void {
    this.away = 1;
  }

  resize(width: number, height: number): void {
    const k = width / this.width;
    for (let i = 0; i <= ROWS; i++) this.path[i] = (this.path[i] ?? 0) * k;
    this.width = width;
    this.height = height;
  }

  grab(x: number, y: number): void {
    this.last = [x, y];
  }

  /** The tear follows the hand: down the page mostly, but any pull counts. */
  pull(x: number, y: number): void {
    if (!this.last || this.pulling) return;
    this.travelled += Math.hypot(x - this.last[0], y - this.last[1]);
    this.last = [x, y];
    const reach = Math.max(NICK + (this.travelled / this.height) * 0.95, Math.min(y / this.height, NICK + (this.travelled / this.height) * 2.4));
    if (reach > this.target) {
      const from = this.front;
      this.target = Math.min(reach, 1.04);
      const at = clamp(x, this.width * 0.16, this.width * 0.84);
      for (let i = 0; i <= ROWS; i++) {
        const row = i / ROWS;
        if (row <= from) continue;
        const near = smooth(row, from, Math.max(from + 0.12, this.target));
        const old = this.path[i] ?? 0;
        this.path[i] = lerp(old, at + (hash(i, this.seed) - 0.5) * 8, near * 0.12);
      }
    }
    if (this.target > 0.62) this.pulling = true;
  }

  wheel(amount: number): void {
    if (this.pulling) return;
    this.target = Math.min(1.04, this.target + amount / (this.height * 1.4));
    if (this.target > 0.4) this.pulling = true;
  }

  release(): void {
    this.last = null;
    if (this.target > 0.3) this.pulling = true;
  }

  /** Tears the rest without help. */
  rip(): void {
    this.pulling = true;
  }

  get started(): boolean {
    return this.target > NICK + 0.02 || this.pulling;
  }

  /** 0 while the halves still hang, 1 once they are off the table. */
  get lifted(): number {
    return this.away;
  }

  get opened(): boolean {
    return this.away >= 1;
  }

  /** 0 whole, 1 torn from top to bottom. */
  get progress(): number {
    return clamp(this.front);
  }

  update(dt: number): void {
    const before = this.front;
    if (this.pulling) this.target = Math.min(1.08, this.target + dt * (0.9 + this.front * 1.6));
    this.idle += dt;
    const breath = this.started ? 0 : Math.sin(this.idle * 1.7) * 0.007;
    this.front = follow(this.front, this.target + breath, this.pulling ? 11 : 15, dt);
    if (this.front > 0.97 && this.pulling) this.away = Math.min(1, this.away + dt / 0.85);
    this.speed = dt > 0 ? (Math.abs(this.front - before) / dt) * this.height : 0;
  }

  private setFold(p: Program): void {
    const spread = Math.atan((0.66 * this.width * 0.5) / this.height);
    p.f('uSize', this.width, this.height)
      .f('uFront', this.front)
      .f('uAngle', lerp(0.09, spread, glide(this.front)) + leave(this.away) * 0.35)
      .f('uCurl', lerp(3.1, 4.1, this.front))
      .f('uAway', leave(this.away));
    p.floats('uPath', this.path);
  }

  /** Darkens the picture below, close to the lifted paper. Warm paper goes red in the shade, never brown. */
  drawShade([r, , b]: RGB): void {
    const { gl } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.setFold(this.shade.use());
    this.shade.rgb('uShade', mix3([0.05, 0.02, 0.12], INK.beetroot, smooth(r - b, 0.5, 0.95)));
    drawScreen(gl, this.empty);
  }

  draw(wrap: WebGLTexture, back: RGB, tile: number, dpr: number): void {
    const { gl, program } = this;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.setFold(program.use());
    program.rgb('uBack', back).f('uTile', tile).f('uSeed', hash(this.seed, 9)).f('uDpr', dpr).texture('uWrap', 0, wrap).texture('uGrain', 1, this.grain);
    gl.bindVertexArray(this.grid);
    for (const side of [-1, 1]) {
      program.f('uSide', side);
      gl.drawArrays(gl.TRIANGLES, 0, this.count);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  }
}
