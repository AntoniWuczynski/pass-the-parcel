import { type GL, Program, SCREEN_VERTEX, drawScreen } from './gl.js';
import type { RGB } from './math.js';
import { FOCAL, PAPER_GLSL } from './paper.js';

/** The floor on Christmas morning, and the parcel on it. Units are floor units: at zoom 1 one unit is one CSS pixel. */

export interface Camera {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export interface Parcel {
  readonly w: number;
  readonly h: number;
  readonly d: number;
}

const FLOOR = `
in vec2 vUv;
uniform vec2 uSize, uCam;
uniform float uZoom, uTime, uDay, uPlank;
uniform vec3 uFloor;
out vec4 frag;
${PAPER_GLSL}
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 p = (vUv - .5) * uSize / uZoom + uCam;
  vec2 q = mat2(.7071, .7071, -.7071, .7071) * p / uPlank;
  const float N = 5.;
  vec2 cell = floor(q), f = fract(q);
  float t = mod(cell.x - cell.y, 2. * N);
  bool flat_ = t < N;
  vec2 id = flat_ ? vec2(cell.x - t, cell.y) : vec2(cell.x, cell.y - (2. * N - 1. - t)) + .5;
  vec2 uv = flat_ ? vec2(t + f.x, f.y) : vec2(2. * N - 1. - t + f.y, f.x);
  float tone = h21(id);
  vec3 c = uFloor * (flat_ ? 1.05 : .94) * (.9 + tone * .2);
  float streak = texture(uGrain, vec2(uv.x * .035 + tone, uv.y * .22 + tone * 3.)).b;
  c *= .95 + streak * .12;
  vec2 e = min(uv, vec2(N, 1.) - uv);
  float w = 1.3 / (uPlank * uZoom);
  float seam = 1. - smoothstep(.012, .012 + w, min(e.x, e.y));
  c *= 1. - seam * .5;
  c += (1. - smoothstep(.02, .05 + w, e.y)) * (1. - seam) * .018;
  // Window light: two panes by three, sliding across the floor through the day, with the shadows of snow in it.
  float day = uDay;
  vec2 o = p - vec2(mix(-330., 420., day), mix(-60., -190., day));
  vec2 s = vec2(o.x + o.y * mix(.62, -.35, day), o.y);
  vec2 g = s / vec2(300., 420.);
  float soft = mix(.035, .09, day);
  vec2 pane = abs(fract(g * vec2(1., 1.5) + vec2(.5, .25)) - .5);
  float bars = smoothstep(.06 - soft * .5, .06 + soft * .5, .5 - pane.x) * smoothstep(.05 - soft * .5, .05 + soft * .5, .5 - pane.y);
  float inside = smoothstep(1. + soft, 1. - soft, abs(g.x)) * smoothstep(1. + soft, 1. - soft, abs(g.y));
  float light = bars * inside;
  float snow = 0.;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 sp = s / (46. + k * 26.) + vec2(sin(uTime * .3 + k * 2.) * .5 + k * 3.7, -uTime * (.34 - k * .07));
    vec2 sc = floor(sp);
    vec2 sf = fract(sp) - .5 - (vec2(h21(sc + k * 7.), h21(sc + 31. + k)) - .5) * .6;
    snow += smoothstep(.17, .02, length(sf)) * step(.5, h21(sc + 5.)) * (.8 - k * .2);
  }
  light *= 1. - min(snow, 1.) * .3;
  vec3 sun = mix(vec3(1.12, 1.06, .98), vec3(1.2, .72, .52), smoothstep(.45, .95, day)) * (1. - smoothstep(.86, 1., day));
  vec3 room = mix(vec3(.62, .69, .86), vec3(.42, .4, .66), smoothstep(.4, 1., day));
  c = c * room + c * sun * light * .95;
  // Fairy lights, once it gets dark.
  float dusk = smoothstep(.72, 1., day);
  if (dusk > 0.) {
    vec3 glow = vec3(0.);
    for (int i = 0; i < 9; i++) {
      float k = float(i);
      vec2 at = vec2((fract(k * .381966) - .5) * 1900., -520. + fract(k * .7548) * 1000.);
      float tw = .75 + .25 * sin(uTime * (.6 + fract(k * .31)) + k * 2.);
      vec3 hue = k == 0. || k == 5. ? vec3(1., .2, .3) : k == 1. || k == 6. ? vec3(1., .68, .15) : k == 2. || k == 7. ? vec3(.2, .8, .5) : k == 3. ? vec3(.3, .5, 1.) : vec3(1., .5, .7);
      glow += hue * tw * exp(-dot(p - at, p - at) / 52000.);
    }
    c += c * glow * dusk * 2.1;
  }
  vec2 v = (vUv - .5) * vec2(1., .9);
  c *= 1. - dot(v, v) * .75;
  c = grained(c, p * uZoom);
  frag = vec4(c, 1.);
}`;

const BOX_VERTEX = `
layout(location=0) in vec3 aCorner; // -1..1
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aFace;
uniform vec3 uHalf, uAt;
uniform vec2 uSize, uCam;
uniform float uZoom, uTurn, uSpin;
out vec2 vFace;
out vec2 vPaper;
flat out vec3 vSide;
out float vLit;
out float vHeight;
void main() {
  vec3 p = aCorner * uHalf;
  vec3 n = aNormal;
  float c = cos(uTurn), s = sin(uTurn);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  float cz = cos(uSpin), sz = sin(uSpin);
  p.xy = mat2(cz, sz, -sz, cz) * p.xy;
  n.xy = mat2(cz, sz, -sz, cz) * n.xy;
  p += uAt;
  vFace = aFace;
  vSide = aNormal;
  vec2 across = abs(aNormal.z) > .5 ? uHalf.xy : abs(aNormal.x) > .5 ? uHalf.zy : uHalf.xz;
  vPaper = aFace * across;
  vHeight = p.z;
  vec3 light = normalize(vec3(-.42, -.62, 1.));
  vLit = .5 + .5 * max(dot(n, light), 0.) / light.z;
  vec2 q = (p.xy - uCam) * uZoom;
  float z = p.z * uZoom;
  float persp = ${FOCAL}. / max(${FOCAL}. - z, 80.);
  q *= persp;
  gl_Position = vec4(q.x / uSize.x * 2., -q.y / uSize.y * 2., clamp(-z / 6000., -1., 1.), 1.);
}`;

const BOX_FRAGMENT = `
in vec2 vFace;
in vec2 vPaper;
flat in vec3 vSide;
in float vLit;
in float vHeight;
uniform sampler2D uTop, uBottom, uPicture;
uniform float uTileTop, uTileBottom, uGrainScale, uPictureOn, uDim;
uniform vec2 uPictureSize;
uniform vec3 uPictureGround;
uniform vec4 uRibbon; // colour, half its width (0 for none)
uniform vec3 uTie; // how far right it lies, where it is cut, how far the ends have sprung back
out vec4 frag;
${PAPER_GLSL}
void main() {
  vec3 c;
  bool top = vSide.z > .5;
  bool bottom = vSide.z < -.5;
  if (bottom && uPictureOn > .5) {
    vec2 uv = vPaper / uPictureSize + .5;
    vec2 e = smoothstep(vec2(-.001), vec2(.001), uv) * smoothstep(vec2(1.001), vec2(.999), uv);
    c = mix(uPictureGround, texture(uPicture, vec2(uv.x, 1. - uv.y)).rgb, e.x * e.y);
  } else {
    vec2 at = vPaper / (bottom ? uTileBottom : uTileTop) + .5;
    c = texture(uTop, at).rgb;
    if (!top) c *= .93;
    float g = texture(uGrain, vPaper * uGrainScale / 760.).a;
    float gx = texture(uGrain, vPaper * uGrainScale / 760. + vec2(.003, .004)).a;
    c *= 1. + (g - gx) * .9;
    if (uRibbon.w > 0.) {
      float r = abs(vPaper.x - uTie.x);
      float w = uRibbon.w;
      float there = abs(vSide.x) > .5 || (top && abs(vPaper.y - uTie.y) < uTie.z) ? 0. : 1.;
      float band = (1. - smoothstep(w, w + fwidth(vPaper.x), r)) * there;
      c *= 1. - (1. - smoothstep(w, w * 1.5, r)) * there * .28;
      c = mix(c, uRibbon.rgb * (.94 + .1 * step(.5, fract(vPaper.x / w * 2.5))), band);
    }
  }
  vec2 e = 1. - abs(vFace);
  float fold = min(e.x, e.y);
  c *= .93 + .07 * smoothstep(0., .02, fold);
  c = grained(c, vPaper * uGrainScale);
  c *= vLit * uDim;
  if (abs(vSide.z) < .5) c *= mix(.7, 1., smoothstep(0., 60., vHeight));
  frag = vec4(c, 1.);
}`;

const cube = (): Float32Array => {
  const out: number[] = [];
  const faces: readonly (readonly [readonly number[], readonly number[], readonly number[]])[] = [
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [1, 0, 0], [0, -1, 0]],
    [[1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  ];
  for (const [n, u, v] of faces)
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]] as const)
      out.push(...[0, 1, 2].map((i) => (n[i] ?? 0) + (u[i] ?? 0) * a + (v[i] ?? 0) * b), ...n, a, b);
  return new Float32Array(out);
};

const NONE: RGB = [0, 0, 0];

export interface BoxLook {
  readonly wrap: WebGLTexture;
  /** Floor units per pattern tile. */
  readonly tile: number;
  /** The finished chapter, shown on the underside, which starts the turn face up. */
  readonly picture: { readonly texture: WebGLTexture; readonly w: number; readonly h: number; readonly ground: RGB } | null;
  /** Tied across the short way: how far off the middle, where it is cut, and how far the ends have sprung back. Floor units. */
  readonly ribbon: { readonly c: RGB; readonly x: number; readonly cut: number; readonly gap: number } | null;
  readonly x: number;
  readonly y: number;
  readonly lift: number;
  readonly turn: number;
  readonly spin: number;
  readonly grainScale: number;
}

export class Room {
  private readonly floor: Program;
  private readonly box: Program;
  private readonly cube: WebGLVertexArrayObject;
  private readonly empty: WebGLVertexArrayObject;

  constructor(private readonly gl: GL, private readonly grain: WebGLTexture, private readonly blank: WebGLTexture) {
    this.floor = new Program(gl, SCREEN_VERTEX, FLOOR);
    this.box = new Program(gl, BOX_VERTEX, BOX_FRAGMENT);
    this.empty = gl.createVertexArray();
    this.cube = gl.createVertexArray();
    gl.bindVertexArray(this.cube);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, cube(), gl.STATIC_DRAW);
    for (const [i, n, at] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]] as const) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, at);
    }
    gl.bindVertexArray(null);
  }

  drawFloor(cam: Camera, width: number, height: number, time: number, day: number, colour: RGB): void {
    const { gl } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.floor.use().f('uSize', width, height).f('uCam', cam.x, cam.y).f('uZoom', cam.zoom).f('uTime', time).f('uDay', day).f('uPlank', 46).rgb('uFloor', colour).texture('uGrain', 1, this.grain);
    drawScreen(gl, this.empty);
  }

  drawBox(cam: Camera, width: number, height: number, size: Parcel, look: BoxLook): void {
    const { gl } = this;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    const p = look.picture;
    this.box
      .use()
      .f('uHalf', size.w / 2, size.h / 2, size.d / 2)
      .f('uAt', look.x, look.y, look.lift + size.d / 2)
      .f('uSize', width, height)
      .f('uCam', cam.x, cam.y)
      .f('uZoom', cam.zoom)
      .f('uTurn', look.turn)
      .f('uSpin', look.spin)
      .f('uTileTop', look.tile)
      .f('uTileBottom', look.tile)
      .f('uGrainScale', look.grainScale)
      .f('uPictureOn', p ? 1 : 0)
      .f('uPictureSize', p?.w ?? 1, p?.h ?? 1)
      .rgb('uPictureGround', p?.ground ?? [0, 0, 0])
      .f('uDim', 1)
      .f('uRibbon', ...(look.ribbon?.c ?? NONE), look.ribbon ? Math.min(size.w, size.h) * 0.042 : 0)
      .f('uTie', look.ribbon?.x ?? 0, look.ribbon?.cut ?? 0, look.ribbon?.gap ?? 0)
      .texture('uTop', 0, look.wrap)
      .texture('uGrain', 1, this.grain)
      .texture('uPicture', 2, p?.texture ?? this.blank);
    gl.bindVertexArray(this.cube);
    gl.drawArrays(gl.TRIANGLES, 0, 36);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  }
}

/** The zoom at which a length on the parcel's top face takes up so many pixels, allowing for its height. */
export const zoomFor = (size: Parcel, length: number, pixels: number): number => (pixels * FOCAL) / (length * FOCAL + size.d * pixels);

/** The zoom at which the parcel's top face covers a window of this size. */
export const zoomToCover = (size: Parcel, width: number, height: number, margin = 1.05): number => Math.max(zoomFor(size, size.w, width * margin), zoomFor(size, size.h, height * margin));

/** How much bigger the top face looks than the floor it stands on. */
export const topScale = (size: Parcel, zoom: number): number => FOCAL / (FOCAL - size.d * zoom);
