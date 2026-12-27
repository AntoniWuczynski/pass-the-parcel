import { Sound } from './audio.js';
import type { Env } from './env.js';
import { type GL, Picture, Program, SCREEN_VERTEX, drawScreen } from './gl.js';
import { makeGrain } from './grain.js';
import { HEX, INK } from './ink.js';
import { type RGB, clamp, follow, glide, lerp, settle, smooth, upright } from './math.js';
import { Paper } from './paper.js';
import { Props } from './props.js';
import { type Camera, type Parcel, Room, topScale, zoomToCover } from './room.js';
import { Atlas } from './sdf.js';
import { Sheet } from './sheet.js';
import { StageView } from './stage.js';
import { Glyphs, Words } from './text.js';
import { TUNES } from './tunes.js';
import type { Beat, Layer, Pointer, Scene } from './types.js';
import { Ui } from './ui.js';
import { Wraps } from './wraps.js';
import { Cover } from './cover.js';

type Mode = 'cover' | 'flight' | 'wrapped' | 'open' | 'floor';

/** The finished chapter as a picture on the parcel, in floor units at the parcel scale it was taken. */
interface Photo {
  readonly w: number;
  readonly h: number;
  readonly ground: RGB;
  readonly scale: number;
}

interface Flight {
  t: number;
  readonly length: number;
  readonly run: (t: number) => void;
  readonly done: () => void;
}

const SEEN = 'seen';
const GEESE = 'geese';
/** Seconds of dancing for one boogie. */
const DANCE = 11;

const VEIL = `
in vec2 vUv;
uniform sampler2D uPicture;
uniform float uAlpha;
out vec4 frag;
void main() { frag = vec4(texture(uPicture, vec2(vUv.x, 1. - vUv.y)).rgb, 1.) * uAlpha; }`;

/** Runs the show: parcel, paper, tear, chapter, and back to the parcel, one size smaller. */
export class Director {
  private mode: Mode = 'cover';
  private index = 0;
  private beat = -1;
  private scene: Scene | null = null;
  private sceneAtlas: Atlas | null = null;
  private on: number[] = [];
  private t = 0;
  private bt = 0;
  private clock = 0;
  private flights: Flight[] = [];
  private hurry = 1;
  private cam: Camera = { x: 0, y: 0, zoom: 1 };
  private parcel = { layer: 0, x: 0, lift: 0, turn: 0, spin: 0, scale: 1 };
  private photo: Photo | null = null;
  private landed = 1;
  private hover = -1;
  private readonly lifts: number[];
  private seen = 0;
  private veil = 0;
  private wrapTile = 520;
  private dance = 0;
  /** Small jobs done a few milliseconds at a time while the reader is busy looking at paper. */
  private readonly chores: (() => void)[] = [];
  private readonly geese: Set<string>;
  /** How much is left of the parcel after each layer. However few there are, the last one is small. */
  private readonly shrink: number;

  private readonly grain: WebGLTexture;
  private readonly paper: Paper;
  private readonly glyphAtlas: Atlas;
  private readonly room: Room;
  private readonly sheet: Sheet;
  private readonly picture: Picture;
  private readonly wraps: Wraps;
  private readonly words: Words;
  private readonly cover: Cover;
  private readonly veilProgram: Program;
  private readonly empty: WebGLVertexArrayObject;
  private readonly stage: StageView;
  private readonly props = new Props();
  readonly sound: Sound;
  readonly ui: Ui;

  constructor(private readonly gl: GL, private readonly canvas: HTMLCanvasElement, root: HTMLElement, private readonly layers: readonly Layer[], private readonly env: Env, private readonly still: boolean) {
    const { say, memory } = env;
    this.sound = new Sound(TUNES[env.tune ?? 'auld-lang-syne']);
    this.shrink = clamp(0.15 ** (1 / Math.max(1, layers.length - 1)), 0.74, 0.865);
    const blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.grain = makeGrain(gl);
    this.paper = new Paper(gl, this.grain, blank);
    this.glyphAtlas = new Atlas(gl, 3);
    this.room = new Room(gl, this.grain, blank);
    this.sheet = new Sheet(gl, this.grain);
    this.picture = new Picture(gl);
    this.wraps = new Wraps(gl, this.glyphAtlas, layers);
    this.veilProgram = new Program(gl, SCREEN_VERTEX, VEIL);
    this.empty = gl.createVertexArray();
    this.lifts = layers.map(() => 0);

    const text = document.createElement('main');
    text.className = 'text';
    root.append(this.props.node, text);
    this.words = new Words(text, new Glyphs(this.glyphAtlas), say, still, (beat) => this.ui.open(beat));
    this.ui = new Ui(root, env, {
      next: () => this.next(),
      back: () => this.back(),
      floor: () => this.toFloor(),
      sound: () => this.toggleSound(),
    });
    this.stage = new StageView(gl, this.paper, this.glyphAtlas, this.sound, this.props, say, still, () => this.next(), () => this.honked(), () => this.boogie());
    this.seen = clamp(Number(memory.recall(SEEN)) || 0, 0, layers.length);
    this.cover = new Cover(gl, env, root, this.wraps, this.props, this.sound, still, this.seen, (loud) => this.start(loud), () => this.resume());
    this.geese = new Set(memory.recall(GEESE).split(' ').filter((id) => layers.some((l) => l.id === id)));
    this.stage.geese = this.geese.size;
  }

  private get layer(): Layer {
    const layer = this.layers[this.index];
    if (!layer) throw new Error(`No layer ${this.index}`);
    return layer;
  }

  private size(index: number): Parcel {
    const { width: w, height: h } = this.stage;
    const aspect = clamp(w / h, 0.7, 1.45);
    // In a square window the year needs some of the room.
    const most = upright(w, h) ? lerp(0.54, 0.44, smooth(w / h, 0.76, 1.12)) : 0.54;
    const tall = Math.min(h * most, (w * 0.72) / aspect);
    const k = this.shrink ** index;
    return { w: tall * aspect * k, h: tall * k, d: Math.min(tall, tall * aspect) * 0.34 * k };
  }

  /** Where the camera rests when the parcel lies on the floor. */
  private get rest(): Camera {
    return { x: 0, y: 0, zoom: 1 };
  }

  private covering(index: number): { readonly zoom: number; readonly tile: number } {
    const size = this.size(index);
    const zoom = zoomToCover(size, this.stage.width, this.stage.height);
    return { zoom, tile: this.wrapTile / (zoom * topScale(size, zoom)) };
  }

  // ---------------------------------------------------------------- going places

  start(loud: boolean): void {
    if (this.mode !== 'cover') return;
    this.sound.turn(loud);
    this.ui.sound(loud);
    this.cover.leave();
    this.sound.play();
    this.sound.hit('flutter');
    const from = this.cam;
    const size = this.size(0);
    this.fly(4.8, (t) => {
      const e = glide(t * 3.4);
      this.cam = { x: lerp(from.x, 0, e), y: lerp(from.y, 0, e), zoom: lerp(from.zoom, 0.92, e) };
      this.parcel = { ...this.parcel, ...this.cover.film(t, size) };
      this.sound.windDown(smooth(t, 0.7, 1) * 1.3);
    }, () => {
      this.sound.stop();
      this.pushIn(0, 1.1);
    });
  }

  /** Back for a second visit: straight to the torn paper on the floor, with whatever is still wrapped in the middle. */
  private resume(): void {
    if (this.mode !== 'cover') return;
    this.cover.leave(true);
    this.index = Math.min(this.seen, this.layers.length - 1);
    this.pile(this.cam.zoom);
  }

  /** Opens a layer at once, for links and reloads. */
  jump(index: number, beat: number): void {
    this.cover.leave(true);
    this.ui.say('');
    this.ui.labels.replaceChildren();
    this.flights = [];
    this.index = clamp(index, 0, this.layers.length - 1);
    this.openScene();
    this.torn();
    this.sheet.clear();
    const to = clamp(beat, 0, this.layer.beats.length - 1);
    this.on = this.on.map((_, i) => (i < to ? 1 : 0));
    this.showBeat(to);
    const at = this.layer.beats[this.beat];
    if (at) this.stage.aim(this.words.box, at, true);
  }

  next(): void {
    if (this.ui.reading) return;
    if (this.mode === 'cover') this.start(this.sound.on);
    else if (this.mode === 'flight') this.hurry = 5;
    else if (this.mode === 'wrapped') this.sheet.rip();
    else if (this.mode === 'floor') this.fromFloor(this.index);
    else if (this.scene?.hold?.()) return;
    else if (this.beat < this.layer.beats.length - 1) this.showBeat(this.beat + 1);
    else if (this.index < this.layers.length - 1) this.turnOver();
    else this.toFloor();
  }

  back(): void {
    if (this.ui.reading) return;
    if (this.mode === 'open' && this.beat > 0) this.showBeat(this.beat - 1);
    else if ((this.mode === 'open' || this.mode === 'wrapped') && this.index > 0) {
      this.photograph();
      this.closeScene();
      const to = this.index - 1;
      this.jump(to, (this.layers[to]?.beats.length ?? 1) - 1);
    }
  }

  toggleSound(): void {
    this.sound.turn(!this.sound.on);
    this.ui.sound(this.sound.on);
    this.sound.hit('click');
  }

  private photograph(scale = 1): void {
    this.veil = 1;
    const { gl, stage } = this;
    const { zoom } = this.covering(this.index);
    const shown = zoom * topScale(this.size(this.index), zoom);
    // It must not be in the picture that it is made from.
    this.photo = null;
    this.picture.bind(this.canvas.width, this.canvas.height);
    if (this.mode === 'open' || this.mode === 'wrapped') {
      this.drawScene(0);
      if (this.mode === 'wrapped') this.drawPaper();
      this.drawWords(0, NOWHERE);
    } else this.drawRoom();
    this.paper.flush();
    this.photo = { w: stage.width / shown, h: stage.height / shown, ground: INK[this.layer.ground], scale };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  private openScene(): void {
    this.closeScene();
    const { layer } = this;
    this.sceneAtlas = new Atlas(this.gl, 4);
    this.stage.use(this.sceneAtlas);
    const first = layer.beats[0];
    if (first) this.stage.aim(this.words.measure(first), first, true);
    this.scene = layer.open(this.stage);
    this.on = layer.beats.map(() => 0);
    this.t = 0;
    this.beat = -1;
    document.documentElement.style.setProperty('--ground', HEX[layer.ground]);
  }

  private closeScene(): void {
    this.scene?.dispose?.();
    this.scene = null;
    this.sceneAtlas?.dispose();
    this.sceneAtlas = null;
    this.stage.close();
    this.paper.forget();
    this.words.clear();
  }

  private showBeat(beat: number): void {
    const b = this.layer.beats[beat];
    if (!b) return;
    if (this.still && this.beat >= 0) this.photograph();
    this.beat = beat;
    this.bt = 0;
    this.words.show(b, this.layer.ground);
    this.stage.aim(this.words.box, b);
    this.scene?.beat?.(beat);
    this.ui.where(this.layer, beat);
    if (beat > 0) this.sound.hit('flutter');
    if (this.still) this.on = this.on.map((_, i) => (i <= beat ? 1 : 0));
    history.replaceState(null, '', `#${this.layer.id}${beat ? `-${beat + 1}` : ''}`);
  }

  private fly(length: number, run: (t: number) => void, done: () => void = () => undefined): void {
    this.mode = 'flight';
    this.flights.push({ t: 0, length: this.still ? 0.01 : length, run, done });
  }

  /** The camera drops to the parcel until its paper is all there is. */
  private pushIn(index: number, seconds: number): void {
    const from = this.cam;
    const { zoom } = this.covering(index);
    this.parcel = { layer: index, x: 0, turn: 0, spin: 0, lift: 0, scale: 1 };
    this.photo = null;
    this.words.clear();
    this.ui.where(null, 0);
    this.fly(seconds, (t) => {
      const e = glide(t);
      // Zoom multiplies, so it moves along its logarithm. Panning finishes first or the parcel swims.
      this.cam = { x: lerp(from.x, 0, settle(t * 1.2)), y: lerp(from.y, 0, settle(t * 1.2)), zoom: from.zoom * (zoom / from.zoom) ** e };
      this.sound.windDown(smooth(t, 0.55, 1) * 1.4);
    }, () => this.wrapped(index));
  }

  private wrapped(index: number): void {
    if (this.still) this.photograph();
    this.index = index;
    this.mode = 'wrapped';
    this.sound.stop();
    this.sheet.lay(this.stage.width, this.stage.height, index + 1);
    this.openScene();
    const { wrapping } = this.layer;
    this.words.show({ title: wrapping.tag, size: 's', at: 'low-left', tall: 'bottom', card: 'white', ink: wrapping.tagInk ?? 'aubergine' }, wrapping.face);
    this.ui.where(null, 0);
    this.ui.say(index === 0 ? this.env.say.tearFirst : this.env.say.tear);
    for (const beat of this.layer.beats) this.chores.push(...this.words.ahead(beat));
  }

  private torn(): void {
    this.mode = 'open';
    this.remember();
  }

  private remember(): void {
    this.seen = Math.max(this.seen, this.index + 1);
    this.env.memory.keep(SEEN, String(this.seen));
  }

  private honked(): void {
    this.geese.add(this.layer.id);
    this.stage.geese = this.geese.size;
    this.env.memory.keep(GEESE, [...this.geese].join(' '));
  }

  /** Everything made of paper dances for a while, to the tune played far too fast. */
  boogie(): void {
    if (this.still) return;
    this.dance = DANCE;
    this.sound.play();
  }

  /** Chapter over: back to the floor, the parcel turns, and there is less of it. */
  private turnOver(): void {
    this.photograph(1 / this.shrink);
    this.words.drop();
    this.veil = 0;
    const was = this.index;
    const to = was + 1;
    const { zoom } = this.covering(was);
    this.closeScene();
    this.ui.where(null, 0);
    this.words.clear();
    this.sound.play();
    this.landed = 0;
    this.index = to;
    this.wraps.sheet(to);
    this.parcel = { layer: to, x: 0, lift: 0, turn: Math.PI, spin: 0, scale: 1 / this.shrink };
    this.cam = { x: 0, y: 0, zoom };
    const { rest } = this;
    this.fly(1.25, (t) => {
      const e = glide(t);
      this.cam = { x: lerp(0, rest.x, e), y: lerp(0, rest.y, e), zoom: zoom * (rest.zoom / zoom) ** e };
      this.landed = settle(smooth(t, 0.25, 1) * 0.9);
    });
    let thump = false;
    this.fly(1.15, (t) => {
      const jump = Math.sin(Math.PI * smooth(t, 0.02, 0.86));
      this.landed = Math.max(this.landed, settle(0.9 + t));
      this.parcel = { ...this.parcel, lift: jump * this.size(to).h * 0.85, turn: Math.PI * (1 - glide(clamp(t / 0.86))), spin: Math.sin(Math.PI * t) * 0.16, scale: lerp(1 / this.shrink, 1, smooth(t, 0.2, 0.8)) };
      if (t > 0.86 && !thump) {
        thump = true;
        this.sound.hit('drop');
      }
    }, () => {
      this.parcel = { layer: to, x: 0, lift: 0, turn: 0, spin: 0, scale: 1 };
      this.photo = null;
    });
    this.fly(0.35, () => undefined, () => this.pushIn(to, 1.15));
  }

  toFloor(): void {
    if (this.ui.reading || this.mode === 'floor' || this.mode === 'cover' || this.mode === 'flight') return;
    const { index } = this;
    this.photograph();
    this.words.drop();
    this.veil = 0;
    this.closeScene();
    this.ui.where(null, 0);
    this.ui.say('');
    this.landed = 1;
    const { zoom } = this.covering(index);
    this.pile(zoom, Math.PI);
  }

  /** The camera climbs until all the torn paper is in the picture, and every piece can be picked up. */
  private pile(zoom: number, turn = 0): void {
    const from = this.cam;
    this.parcel = { layer: this.index, x: 0, lift: 0, turn, spin: 0, scale: 1 };
    this.fly(1.2, (t) => {
      const e = glide(t);
      this.cam = { x: lerp(from.x, 0, e), y: lerp(from.y, 0, e), zoom: zoom * (0.9 / zoom) ** e };
    }, () => {
      this.mode = 'floor';
      this.label();
    });
  }

  private label(): void {
    const { labels } = this.ui;
    const { width, height } = this.stage;
    const button = (className: string, index: number): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = className;
      b.addEventListener('click', () => this.fromFloor(index));
      labels.append(b);
      return b;
    };
    labels.replaceChildren();
    const parcel = button('lying', this.index);
    const { w, h } = this.size(this.index);
    parcel.setAttribute('aria-label', this.index < this.seen ? this.layer.name : this.layer.wrapping.tag);
    parcel.style.width = `${w}px`;
    parcel.style.height = `${h}px`;
    this.layers.slice(0, this.seen).forEach((layer, i) => {
      const at = this.wraps.place(i, width, height);
      const b = button('pick', i);
      b.textContent = layer.name;
      b.style.top = `${height / 2 + at.y * 0.9}px`;
      const over = (on: boolean) => () => { this.hover = on ? i : -1; };
      b.addEventListener('pointerenter', over(true));
      b.addEventListener('pointerleave', over(false));
      b.addEventListener('focus', over(true));
      b.addEventListener('blur', over(false));
      // A very long word gets smaller letters, or it would lie on its neighbours.
      const room = width * (upright(width, height) ? 0.3 : 0.17);
      if (b.offsetWidth > room) b.style.fontSize = `${Math.max(11, (parseFloat(getComputedStyle(b).fontSize) * room) / b.offsetWidth)}px`;
      const half = b.offsetWidth / 2 + 8;
      b.style.left = `${clamp(width / 2 + at.x * 0.9, half, width - half)}px`;
    });
    this.ui.say(this.env.say.pick, true);
  }

  private fromFloor(index: number): void {
    if (this.mode !== 'floor') return;
    this.ui.labels.replaceChildren();
    this.ui.say('');
    this.hover = -1;
    this.index = index;
    this.sound.play();
    this.pushIn(index, 1.2);
  }

  // ---------------------------------------------------------------- input

  /** Returns true if the chapter keeps the drag for itself. */
  press(p: Pointer): boolean {
    if (this.mode === 'cover') return this.cover.grab(p, this.cam, this.size(0));
    if (this.mode === 'wrapped') this.sheet.grab(p.px, p.py);
    return this.mode === 'open' && (this.scene?.grab?.(p.x, p.y) ?? false);
  }

  drag(p: Pointer): void {
    if (this.mode === 'wrapped') this.sheet.pull(p.px, p.py);
  }

  lift(): void {
    if (this.mode === 'cover') this.cover.release();
    if (this.mode === 'wrapped') this.sheet.release();
  }

  tap(p: Pointer): void {
    if (this.mode === 'cover') this.cover.tap(p, this.cam, this.size(0));
    if (this.mode === 'open' && this.scene?.tap?.(p.x, p.y)) return;
    if (this.mode === 'open' || this.mode === 'flight') this.next();
    else if (this.mode === 'wrapped') this.sheet.rip();
  }

  wheel(amount: number): boolean {
    if (this.mode !== 'wrapped') return false;
    if (amount > 0) this.sheet.wheel(amount);
    return true;
  }

  /** Somebody has read the numbers on the label. */
  solved(): void {
    this.ui.say(this.env.secret?.found ?? '');
    this.sound.hit('bell');
    setTimeout(() => this.ui.say(''), 9000);
  }

  /** Lets the chapter have a key before the page does. */
  key(key: string): boolean {
    return this.mode === 'open' && (this.scene?.key?.(key) ?? false);
  }

  get fill(): string {
    return `${this.sceneAtlas?.fill ?? 0} ${this.glyphAtlas.fill}`;
  }

  get where(): { readonly mode: Mode; readonly layer: string; readonly beat: number } {
    return { mode: this.mode, layer: this.mode === 'cover' ? '' : this.layer.id, beat: this.beat };
  }

  // ---------------------------------------------------------------- every frame

  resize(width: number, height: number, dpr: number): void {
    document.documentElement.classList.toggle('tall', upright(width, height));
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.wrapTile = clamp(Math.min(width, height) * 0.62, 340, 620);
    this.stage.resize(width, height, dpr);
    this.sheet.resize(width, height);
    this.words.relayout();
    this.ui.trim();
    this.cover.resize(width, height);
    const beat: Beat | undefined = this.layers[this.index]?.beats[this.beat];
    if (this.mode === 'open' && beat) this.stage.aim(this.words.box, beat, true);
    if (this.mode === 'floor') this.label();
  }

  frame(dt: number, pointer: Pointer): void {
    this.clock += dt;
    this.sound.update();
    this.words.update(dt);
    this.advance(dt);
    this.stage.move(dt);
    this.dancing(dt);
    const until = performance.now() + 3;
    while (this.chores.length && performance.now() < until) this.chores.shift()?.();
    this.lifts.forEach((v, i) => { this.lifts[i] = follow(v, i === this.hover ? 1 : 0, 10, dt); });

    if (this.mode === 'cover') {
      const to = this.cover.view(pointer, this.size(0));
      const rate = this.clock < 0.1 ? 1e3 : 4;
      this.cam = { x: follow(this.cam.x, to.x, rate, dt), y: follow(this.cam.y, to.y, rate, dt), zoom: to.zoom };
    }
    if (this.mode === 'open' || this.mode === 'wrapped') {
      this.drawScene(dt, pointer);
      if (this.mode === 'wrapped' || !this.sheet.opened) this.drawSheet(dt);
    } else {
      this.drawRoom(dt, pointer);
    }
    this.drawWords(dt, pointer);
    this.drawVeil(dt);
  }

  private dancing(dt: number): void {
    if (this.dance <= 0) return;
    this.dance = Math.max(0, this.dance - dt);
    const on = smooth(this.dance, 0, 1) * smooth(DANCE - this.dance, 0, 0.6);
    this.paper.boogie = [on, this.clock * 9.6];
    this.sound.windDown(-0.52 * on);
    if (this.dance === 0 && (this.mode === 'open' || this.mode === 'wrapped')) this.sound.stop();
  }

  private drawWords(dt: number, pointer: Pointer): void {
    const { paper, stage } = this;
    paper.begin(this.glyphAtlas, { x: 0, y: 0, k: 1, turn: 0 }, stage.width, stage.height, stage.dpr);
    this.words.draw(paper, dt, pointer.px, pointer.py, pointer.here);
    paper.flush();
  }

  private advance(dt: number): void {
    const flight = this.flights[0];
    if (!flight) {
      this.hurry = 1;
      return;
    }
    flight.t = Math.min(1, flight.t + (dt * this.hurry) / flight.length);
    flight.run(flight.t);
    if (flight.t >= 1) {
      this.flights.shift();
      flight.done();
    }
  }

  private drawScene(dt: number, pointer: Pointer = NOWHERE): void {
    const { gl, layer, stage } = this;
    const [r, g, b] = INK[layer.ground];
    gl.clearColor(r, g, b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (this.beat >= 0) {
      this.t += dt;
      this.bt += dt;
    }
    this.on.forEach((v, i) => {
      const target = i <= this.beat ? 1 : 0;
      this.on[i] = v < target ? Math.min(target, v + dt / 1.1) : Math.max(target, v - dt / 0.7);
    });
    stage.begin();
    this.scene?.frame({ dt, t: this.still ? 0 : this.t, bt: this.still ? 9 : this.bt, beat: this.beat, on: this.on, pointer });
    this.paper.clip();
    this.props.settle();
    this.props.node.classList.toggle('off', this.mode !== 'open');
  }

  private drawSheet(dt: number): void {
    const { sheet } = this;
    sheet.update(this.still ? dt * 30 : dt);
    this.sound.tearing(sheet.speed);
    if (this.beat < 0 && sheet.lifted > 0.12) this.showBeat(0);
    if (sheet.started) this.ui.say('');
    if (sheet.opened) {
      this.sound.tearing(0);
      this.torn();
      return;
    }
    this.drawPaper();
  }

  private drawPaper(): void {
    this.sheet.drawShade(INK[this.layer.ground]);
    this.sheet.draw(this.wraps.sheet(this.index), INK[this.layer.wrapping.back], this.wrapTile, this.stage.dpr);
  }

  private drawRoom(dt = 0, pointer: Pointer = NOWHERE): void {
    const { cam, stage, parcel } = this;
    const { width, height, dpr } = stage;
    const day = this.index / (this.layers.length - 1);
    this.room.drawFloor(cam, width, height, this.still ? 0 : this.clock, day, INK.petrol);
    const view = { x: width / 2 - cam.x * cam.zoom, y: height / 2 - cam.y * cam.zoom, k: cam.zoom, turn: 0 };
    this.paper.begin(this.glyphAtlas, view, width, height, dpr);
    const lying = Math.max(this.seen, this.index);
    for (let i = 0; i < lying; i++) if (i !== this.index || this.mode === 'floor') this.wraps.draw(this.paper, i, width, height, i === this.index - 1 ? this.landed : 1, this.lifts[i] ?? 0);
    const base = this.size(parcel.layer);
    const size = { w: base.w * parcel.scale, h: base.h * parcel.scale, d: base.d * parcel.scale };
    this.cover.under(this.paper, dt, pointer, cam, size, view, dpr);
    const push = this.cover.pose;
    const pose = { x: parcel.x + push.x, y: push.y, spin: parcel.spin + push.spin, lift: parcel.lift + push.lift };
    this.paper.begin(this.glyphAtlas, view, width, height, dpr);
    this.paper.shadow(pose.x, pose.y, size.w, size.h, { z: size.d * 0.3 + pose.lift * 0.7, r: pose.spin, shade: 1.5 });
    this.paper.flush();
    const { zoom, tile } = this.covering(parcel.layer);
    const { photo } = this;
    const k = photo ? parcel.scale / photo.scale : 1;
    this.room.drawBox(cam, width, height, size, {
      wrap: this.wraps.sheet(parcel.layer),
      tile,
      picture: photo && { texture: this.picture.texture, w: photo.w * k, h: photo.h * k, ground: photo.ground },
      ribbon: this.cover.ribbon(size),
      ...pose,
      turn: parcel.turn,
      grainScale: zoom * topScale(base, zoom),
    });
    this.cover.onTop(this.paper, size, pose, view, dpr);
    this.props.settle();
  }

  private drawVeil(dt: number): void {
    if (this.veil <= 0) return;
    this.veil -= dt / 0.4;
    const { gl } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.veilProgram.use().f('uAlpha', clamp(this.veil)).texture('uPicture', 0, this.picture.texture);
    drawScreen(gl, this.empty);
  }
}

const NOWHERE: Pointer = { x: 0, y: 0, px: 0, py: 0, down: false, here: false, vx: 0, vy: 0 };
