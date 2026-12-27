import { clamp } from './math.js';
import type { Tune } from './tunes.js';

type Noise = 'tear' | 'drop' | 'tap' | 'stamp' | 'click' | 'flutter' | 'wrong';
type Voice = 'honk' | 'crow' | 'baa' | 'bray';
type Kind = Noise | Voice | 'bell';
const isVoice = (kind: Exclude<Kind, 'bell'>): kind is Voice => kind in VOICES;

/** Filtered noise: centre frequency, sharpness, seconds, level. */
const NOISES: Record<Noise, readonly [number, number, number, number]> = {
  tear: [2600, 0.7, 0.5, 0.5],
  drop: [170, 1.2, 0.22, 1.3],
  tap: [900, 1.4, 0.07, 0.35],
  stamp: [240, 0.9, 0.16, 1.1],
  click: [2400, 5, 0.035, 0.3],
  flutter: [3300, 0.8, 0.28, 0.14],
  wrong: [130, 3, 0.3, 1.1],
};

/** Animals: the pitch as (seconds, hertz), two resonances, and how fast the throat trembles. */
const VOICES: Record<Voice, { readonly pitch: readonly (readonly [number, number])[]; readonly throat: readonly [number, number]; readonly tremble: number }> = {
  honk: { pitch: [[0, 300], [0.05, 460], [0.16, 430], [0.24, 290]], throat: [900, 1900], tremble: 0 },
  crow: { pitch: [[0, 420], [0.12, 640], [0.2, 500], [0.34, 900], [0.85, 760], [1.1, 430]], throat: [1300, 2700], tremble: 0 },
  baa: { pitch: [[0, 310], [0.1, 345], [0.7, 300]], throat: [820, 1700], tremble: 13 },
  bray: { pitch: [[0, 620], [0.28, 780], [0.34, 260], [0.7, 210], [0.78, 560], [1, 640], [1.06, 240], [1.4, 170]], throat: [700, 1500], tremble: 21 },
};

export class Sound {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private room: ConvolverNode | null = null;
  private noise: AudioBuffer | null = null;
  private tear: { readonly gain: GainNode; readonly band: BiquadFilterNode } | null = null;
  private wanted = false;
  private playing = false;
  private index = 0;
  private beat = 0;
  private due = 0;
  private slow = 1;
  private onNote: ((pitch: number) => void) | null = null;
  private last = false;

  constructor(private readonly tune: Tune) {
    this.restart();
  }

  /** Seconds for one quarter note. */
  private get quarter(): number {
    return 60 / this.tune.tempo;
  }

  get on(): boolean {
    return this.wanted;
  }

  /** Is the tune playing, and can anybody hear it? */
  get going(): boolean {
    return this.playing && this.wanted;
  }

  /** Must first be called from a click. */
  turn(on: boolean): void {
    this.wanted = on;
    if (on && !this.context) this.build();
    if (this.context && this.master) {
      if (on) void this.context.resume();
      this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.context.currentTime, 0.05);
    }
  }

  private build(): void {
    const c = new AudioContext();
    this.context = c;
    this.master = c.createGain();
    this.master.gain.value = 0.8;
    const squash = c.createDynamicsCompressor();
    squash.threshold.value = -14;
    this.master.connect(squash).connect(c.destination);

    const length = c.sampleRate * 2;
    this.noise = c.createBuffer(1, length, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    const tail = c.createBuffer(2, c.sampleRate * 1.8, c.sampleRate);
    for (const channel of [0, 1]) {
      const d = tail.getChannelData(channel);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2;
    }
    this.room = c.createConvolver();
    this.room.buffer = tail;
    const wet = c.createGain();
    wet.gain.value = 0.22;
    this.room.connect(wet).connect(this.master);

    const source = c.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    const gain = c.createGain();
    gain.gain.value = 0;
    source.connect(band).connect(gain).connect(this.master);
    source.start();
    this.tear = { gain, band };
  }

  /** Called every frame: paper sounds louder and higher the faster it tears. */
  tearing(speed: number): void {
    if (!this.context || !this.tear) return;
    const v = clamp(speed / 1900);
    const now = this.context.currentTime;
    this.tear.gain.gain.setTargetAtTime(v * (0.28 + Math.random() * 0.4), now, 0.012);
    this.tear.band.frequency.setTargetAtTime(1300 + v * 3400 + Math.random() * 1500, now, 0.02);
  }

  /** One tine of the music box. */
  note(pitch: number, loud = 0.2, at = this.context?.currentTime ?? 0): void {
    const { context: c, master, room } = this;
    if (!c || !master || !room || !this.wanted) return;
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    const out = c.createGain();
    out.connect(master);
    out.connect(room);
    for (const [ratio, level, seconds] of [[1, 1, 2.1], [2.76, 0.3, 0.6], [5.4, 0.16, 0.22], [0.5, 0.12, 1.4]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = hz * ratio;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level * loud, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + seconds + 0.05);
    }
  }

  /** The tune carries on from wherever it was cut off. */
  play(listen: ((pitch: number) => void) | null = null): void {
    this.onNote = listen;
    this.slow = 1;
    this.last = false;
    if (this.playing) return;
    this.playing = true;
    this.due = (this.context?.currentTime ?? 0) + 0.08;
  }

  stop(): void {
    this.playing = false;
  }

  /** Plays to the end of the line, and that is that. */
  finish(): void {
    this.last = true;
  }

  /** One note at a time, for whoever is turning the handle. */
  pluck(): void {
    if (this.context && this.wanted) this.step(this.context.currentTime);
  }

  restart(): void {
    const { bar, pickup } = this.tune;
    this.index = 0;
    this.beat = pickup ? bar - pickup : 0;
  }

  /** Lets the spring run down while it plays. */
  windDown(amount: number): void {
    this.slow = 1 + amount;
  }

  update(): void {
    const c = this.context;
    if (!c || !this.playing || !this.wanted) return;
    if (this.due < c.currentTime - 0.5) this.due = c.currentTime + 0.05;
    while (this.playing && this.due < c.currentTime + 0.12) this.due += this.step(this.due) * this.quarter * this.slow;
  }

  /** Plays the next note of the tune and says how long it is. */
  private step(at: number): number {
    const { notes, bass, bar } = this.tune;
    const [pitch, length] = notes[this.index] ?? [0, 1];
    if (pitch) {
      this.note(pitch + 12, 0.2, at);
      this.onNote?.(pitch);
    } else if (this.last) this.playing = false;
    // A pickup leads into the first bar, so nothing goes under it.
    const n = this.beat / bar - (this.tune.pickup ? 1 : 0);
    if (n >= 0 && Math.abs(this.beat % bar) < 0.01) {
      const root = bass[Math.round(n) % bass.length] ?? 53;
      for (let i = 0; i < bar; i++) this.note(root + ([12, 19, 24, 19][i] ?? 12), i ? 0.05 : 0.09, at + i * this.quarter * this.slow);
    }
    this.beat += length;
    this.index = (this.index + 1) % notes.length;
    if (this.index === 0) this.restart();
    return length;
  }

  private voice(kind: Voice, loud: number): void {
    const { context: c, master, room } = this;
    if (!c || !master || !room) return;
    const { pitch, throat, tremble } = VOICES[kind];
    const now = c.currentTime;
    const end = pitch.at(-1)?.[0] ?? 0;
    const cord = c.createOscillator();
    cord.type = 'sawtooth';
    for (const [at, hz] of pitch) {
      if (at === 0) cord.frequency.setValueAtTime(hz, now);
      else cord.frequency.exponentialRampToValueAtTime(hz, now + at);
    }
    const out = c.createGain();
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(0.34 * loud, now + 0.025);
    out.gain.setValueAtTime(0.34 * loud, now + end * 0.75);
    out.gain.linearRampToValueAtTime(0, now + end);
    for (const hz of throat) {
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hz;
      f.Q.value = 4;
      cord.connect(f).connect(out);
    }
    if (tremble) {
      const shake = c.createOscillator();
      const depth = c.createGain();
      shake.frequency.value = tremble;
      depth.gain.value = 0.16 * loud;
      shake.connect(depth).connect(out.gain);
      shake.start(now);
      shake.stop(now + end);
    }
    out.connect(master);
    out.connect(room);
    cord.start(now);
    cord.stop(now + end + 0.02);
  }

  hit(kind: Kind, loud = 1): void {
    const { context: c, master, noise, room } = this;
    if (!c || !master || !noise || !room || !this.wanted) return;
    const now = c.currentTime;
    if (kind === 'bell') {
      for (const p of [88, 95, 100]) this.note(p, 0.12 * loud);
      return;
    }
    if (isVoice(kind)) {
      this.voice(kind, loud);
      return;
    }
    const [hz, q, length, level] = NOISES[kind];
    const s = c.createBufferSource();
    s.buffer = noise;
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(level * loud, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    s.connect(f).connect(g);
    g.connect(master);
    g.connect(room);
    s.start(now, Math.random());
    s.stop(now + length + 0.02);
  }
}
