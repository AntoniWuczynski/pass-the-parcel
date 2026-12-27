import { type GL, Program } from '../../gl.js';
import { type RGB, TAU } from '../../math.js';
import { PAPER_GLSL } from '../../paper.js';
import type { Stage } from '../../types.js';

/** The column as a solid thing: a folded paper roof and plinth, a round body, and sheets that can be peeled off it. */

/** Where it stands, in scene units. `top` and `foot` are the ends of the round body. */
export interface Pillar {
  readonly x: number;
  readonly top: number;
  readonly foot: number;
  readonly r: number;
}

/** Radius and height from the top of the body, both in radii, listed from top to bottom. */
export type Outline3D = readonly (readonly [radius: number, height: number])[];

const [ACROSS, DOWN] = [36, 8] as const;
const RINGS = 14;
/** How far off the eye is, and how far behind the table the axis lies, in radii. */
const FAR = 6.4;
const DEEP = 0.6;

const SEEN = `
uniform vec3 uView;  // offset and unit of the page
uniform vec2 uScreen;
uniform vec3 uEye;
uniform vec3 uAxis;  // x and z of the axis, radius
uniform vec3 uDance; // sway, hop, foot
vec4 seen(vec3 p) {
  float w = (uEye.z - p.z) / uEye.z;
  vec2 at = uEye.xy + (p.xy - uEye.xy) / w;
  at += vec2(uDance.x * (uDance.z - at.y), -uDance.y);
  vec2 page = (uView.xy + at * uView.z) / uScreen * 2. - 1.;
  return vec4(page.x * w, -page.y * w, 0., w);
}
vec2 corner() {
  int c = gl_VertexID % 6;
  return vec2(c == 1 || c == 2 || c == 4 ? 1. : 0., c == 2 || c == 4 || c == 5 ? 1. : 0.);
}`;

const LIT = `
float litBy(vec3 n) {
  vec3 light = normalize(vec3(-.42, -.62, 1.));
  return clamp(mix(.62, 1., dot(n, light) / light.z), .46, 1.14);
}`;

const TURNED_VERTEX = `
uniform float uOutline[${RINGS * 2}];
uniform int uSides;
uniform float uSpin;
out vec2 vAt;
flat out float vLit, vSide;
${SEEN}${LIT}
void main() {
  vec2 q = corner();
  int side = (gl_VertexID / 6) % uSides;
  int ring = gl_VertexID / 6 / uSides * 2;
  vec2 a = vec2(uOutline[ring], uOutline[ring + 1]), b = vec2(uOutline[ring + 2], uOutline[ring + 3]);
  float wide = ${TAU} / float(uSides);
  float middle = (float(side) + .5) * wide + uSpin;
  vec2 fall = b - a, m = (a + b) * .5;
  vec3 n = normalize(vec3(sin(middle) * fall.y, -fall.x, cos(middle) * fall.y));
  vec3 eye = uEye - vec3(uAxis.x + sin(middle) * m.x, m.y, uAxis.y + cos(middle) * m.x);
  float angle = (float(side) + q.x) * wide + uSpin;
  vec2 p = mix(a, b, q.y);
  vLit = litBy(n);
  vSide = float(side);
  vAt = q;
  gl_Position = dot(n, eye) <= 0. ? vec4(2., 2., 2., 1.) : seen(vec3(uAxis.x + sin(angle) * p.x, p.y, uAxis.y + cos(angle) * p.x));
}`;

const TURNED_FRAGMENT = `
in vec2 vAt;
flat in float vLit, vSide;
uniform vec3 uInk, uInk2;
uniform float uTeeth;
uniform vec2 uPixels;
out vec4 frag;
${PAPER_GLSL}
void main() {
  float x = abs(vAt.x - .5) * 2.;
  float a = 1.;
  if (uTeeth > 0.) {
    float soft = fwidth(vAt.y) + .001;
    a = smoothstep(-soft, soft, 1. - x * .62 - max(x - .5, 0.) * .5 - vAt.y);
    a *= smoothstep(-soft, soft, x * .9 + abs(vAt.y - .46) - .2);
  }
  vec3 c = grained(mix(uInk, uInk2, mod(vSide, 2.)), vAt * uPixels + vSide * 71.) * vLit;
  float fold = smoothstep(.95, 1., x) * (1. - uTeeth);
  c += fold * (vAt.x < .5 ? .07 : -.05);
  frag = vec4(c, 1.) * a;
}`;

const SHEET_VERTEX = `
uniform vec4 uAt;    // angle, height, tilt, how far it stands off
uniform vec2 uSize;
uniform vec4 uGoal;  // x, y, scale, how far it has come
uniform vec2 uSlide; // where its shadow falls
out vec2 vUv;
out vec3 vNormal;
out float vFacing;
${SEEN}
void main() {
  int quad = gl_VertexID / 6;
  vUv = (vec2(float(quad % ${ACROSS}), float(quad / ${ACROSS})) + corner()) / vec2(${ACROSS}., ${DOWN}.);
  float free = uGoal.w;
  float tilt = uAt.z * (1. - free);
  vec2 l = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * (vUv - .5) * uSize + uSlide;
  float r = uAxis.z / max(1. - free, .002);
  float bend = l.x / r;
  vec3 p = vec3(sin(bend) * r, l.y, (cos(bend) - 1.) * r) * mix(1., uGoal.z, free);
  float turn = uAt.x * (1. - free);
  p.xz = vec2(p.x * cos(turn) + p.z * sin(turn), p.z * cos(turn) - p.x * sin(turn));
  float reach = uAxis.z + uAt.w;
  p += mix(vec3(uAxis.x + sin(uAt.x) * reach, uAt.y, uAxis.y + cos(uAt.x) * reach), vec3(uGoal.xy, 0.), free);
  p.z += sin(free * ${Math.PI}) * uAxis.z * .6;
  vNormal = vec3(sin(turn + bend), 0., cos(turn + bend));
  vFacing = dot(vNormal, uEye - p);
  gl_Position = seen(p);
}`;

const SHEET_FRAGMENT = `
in vec2 vUv;
in vec3 vNormal;
in float vFacing;
uniform sampler2D uPrint;
uniform vec2 uPixels;
uniform vec2 uScroll; // only for the wall: where the visible part of its picture starts, and how much of it that is
uniform float uShade; // above 0 only the shadow is drawn, this soft
uniform vec2 uUnder;  // the shadow of the eaves: how far down, how dark
out vec4 frag;
${PAPER_GLSL}${LIT}
float solid(vec2 uv) {
  vec2 on = step(vec2(0.), uv) * step(uv, vec2(1.));
  return textureLod(uPrint, uv, 0.).a * on.x * on.y;
}
void main() {
  if (vFacing <= 0.) discard;
  if (uShade > 0.) {
    float s = 0.;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.399;
      s += solid(vUv + vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / 12.) * uShade / uPixels);
    }
    frag = vec4(vec3(.07, .03, .15), 1.) * s * .04;
    return;
  }
  bool wall = uScroll.y > 0.;
  vec2 uv = wall ? vec2(uScroll.x + vUv.x * uScroll.y, vUv.y) : vUv;
  vec4 t = texture(uPrint, uv);
  if (t.a < .01) discard;
  vec2 px = uv * uPixels;
  float bumps = texture(uGrain, px / 700.).a - texture(uGrain, (px + vec2(1.8, 2.4)) / 700.).a;
  vec3 c = grained(t.rgb / t.a, px) * (litBy(normalize(vNormal)) - clamp(bumps * .9, -.06, .06));
  if (!wall) {
    vec2 by = vec2(1.1, 1.5) / uPixels;
    c += max(t.a - solid(vUv - by), 0.) * .2;
    c *= 1. - max(t.a - solid(vUv + by), 0.) * .3;
  }
  c *= 1. - uUnder.y * (1. - smoothstep(uUnder.x * .55, uUnder.x, vUv.y));
  frag = vec4(c * t.a, t.a);
}`;

export interface SheetPlace {
  readonly angle: number;
  readonly y: number;
  readonly tilt: number;
  readonly w: number;
  readonly h: number;
  /** How far it stands off the column. */
  readonly off: number;
  /** 0 pasted on the column, 1 flat at the goal. */
  readonly free: number;
  readonly goal: readonly [x: number, y: number, scale: number];
}

export class Column {
  private readonly turned: Program;
  private readonly sheet: Program;
  private readonly empty: WebGLVertexArrayObject;
  private readonly outline = new Float32Array(RINGS * 2);
  private at: Pillar = { x: 0, top: -1, foot: 1, r: 1 };

  constructor(private readonly gl: GL, private readonly stage: Stage) {
    this.turned = new Program(gl, TURNED_VERTEX, TURNED_FRAGMENT);
    this.sheet = new Program(gl, SHEET_VERTEX, SHEET_FRAGMENT);
    this.empty = gl.createVertexArray();
  }

  /** Call after some paper has been laid and before any part of the column. */
  begin(at: Pillar): void {
    const { gl, stage: { paper } } = this;
    this.at = at;
    paper.flush();
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.empty);
  }

  /** The paper engine has just drawn, so its grain is still lying on texture unit 1. */
  private ready(program: Program): Program {
    const { stage: { view, width, height, paper: { boogie } }, at: { x, foot, r } } = this;
    const dance = boogie[0] * Math.sin(boogie[1]);
    return program
      .use()
      .i('uGrain', 1)
      .f('uView', view.x, view.y, view.k)
      .f('uScreen', width, height)
      .f('uEye', x, this.eye, FAR * r)
      .f('uAxis', x, -DEEP * r, r)
      .f('uDance', dance * 0.12, (Math.abs(dance) * 16) / view.k, foot);
  }

  private get eye(): number {
    const { top, foot } = this.at;
    return top + (foot - top) * 0.62;
  }

  /** Where a point on the axis is seen. */
  seen(y: number): number {
    return this.eye + (y - this.eye) / (1 + DEEP / FAR);
  }

  /** Something folded from `sides` strips of two papers. With `teeth` each strip ends in a point with a hole in it. */
  turn(outline: Outline3D, sides: number, spin: number, ink: RGB, ink2: RGB, teeth = false): void {
    const { gl, at: { top, r }, stage: { view } } = this;
    outline.forEach(([radius, height], i) => {
      this.outline[i * 2] = radius * r;
      this.outline[i * 2 + 1] = top + height * r;
    });
    const px = r * view.k;
    this.ready(this.turned).floats('uOutline', this.outline).i('uSides', sides).f('uSpin', spin).rgb('uInk', ink).rgb('uInk2', ink2).f('uTeeth', teeth ? 1 : 0).f('uPixels', (px * TAU) / sides, px * 0.25);
    gl.drawArrays(gl.TRIANGLES, 0, (outline.length - 1) * sides * 6);
  }

  /** The round body. `length` is how much of the picture's run goes once round, in radians. */
  wall(picture: WebGLTexture, spin: number, length: number): void {
    const { top, foot, r } = this.at;
    const seen = Math.PI * 1.04;
    this.paste(picture, { angle: 0, y: (top + foot) / 2, tilt: 0, w: seen * r, h: foot - top, off: 0, free: 0, goal: [0, 0, 1] }, 0, [(-seen / 2 - spin) / length, seen / length], length * r);
  }

  poster(picture: WebGLTexture, place: SheetPlace): void {
    this.paste(picture, place, 3 + place.off * 0.5);
    this.paste(picture, place, 0);
  }

  private paste(picture: WebGLTexture, { angle, y, tilt, w, h, off, free, goal }: SheetPlace, shade: number, scroll: readonly [number, number] = [0, 0], length = w): void {
    const { gl, stage: { view }, at: { top, r } } = this;
    const grown = view.k * (1 + (goal[2] - 1) * free);
    const slide = shade > 0 ? 2.4 + off * 0.3 : 0;
    this.ready(this.sheet)
      .texture('uPrint', 0, picture)
      .f('uAt', angle, y, tilt, shade > 0 ? 0 : off)
      .f('uSize', w, h)
      .f('uGoal', goal[0], goal[1], goal[2], free)
      .f('uSlide', slide * 0.55, slide)
      .f('uPixels', length * grown, h * grown)
      .f('uScroll', scroll[0], scroll[1])
      .f('uShade', shade * view.k)
      .f('uUnder', Math.max(0.001, (top + r * 0.3 - (y - h / 2)) / h), free > 0 || y - h / 2 > top + r * 0.3 ? 0 : 0.34);
    gl.drawArrays(gl.TRIANGLES, 0, ACROSS * DOWN * 6);
  }

  end(): void {
    this.gl.bindVertexArray(null);
  }

  dispose(): void {
    this.gl.deleteVertexArray(this.empty);
    this.turned.dispose();
    this.sheet.dispose();
  }
}
