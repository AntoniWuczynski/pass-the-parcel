import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { views } from '../../layer.js';
import { clamp, lerp, mix3, settle, smooth } from '../../math.js';
import type { Frame, Scene, Stage } from '../../types.js';
import { Belt } from './belt.js';
import { Building, HIGH, LOW, RIGHT, SILL, SPIRE, SUNK, TOWER, type TheatreState, WIDE } from './building.js';
import { CLIP, Company, type Moment } from './company.js';
import { Counter } from './counter.js';
import { EXIT, MOODS, Machine, type Theatre, type View } from './machine.js';
import { Papers } from './papers.js';
import { STAGE } from './parts.js';
import { Scenery } from './scenery.js';
import { Typist } from './typist.js';

/** Seconds before somebody tells the reader what to do. */
const PATIENCE = 7;
/** So many times the donkey shakes its head at whoever only wants to turn the page. Then it gives in. */
const STUBBORN = 2;
/** CSS pixels to a unit of the theatre. Any less, and the phrase on the belt is hard to read. */
const LEGIBLE = 0.45;
/** CSS pixels a long label takes. */
const LABEL = 215;

interface At {
  readonly x: number;
  readonly y: number;
  readonly k: number;
  readonly low: number;
}

/** The theatre stands on the lower edge of the space there is and keeps its star clear of the buttons. Where it would get too small it lets its spires down. */
const placed = ({ art, safe, hw, view, tall, edge, bit }: Stage): At => {
  const buttons = hw - (edge + bit * 3 + 32) / view.k;
  const top = (buttons > 60 ? art.y : safe.y) + 6;
  const foot = safe.y + safe.h - (tall ? 40 : 10);
  const broad = (tall ? hw * 2 + 36 : art.w) / WIDE;
  const wanted = Math.min(broad, LEGIBLE / view.k);
  const low = clamp(Math.max((HIGH - (foot - top) / wanted) / (HIGH - LOW), tall ? (SPIRE - (foot - safe.y) / wanted) / SUNK : 0));
  const large = Math.min(broad, (foot - top) / lerp(HIGH, LOW, low));
  const [peak, side] = [lerp(RIGHT.high[0], RIGHT.low[0], low), lerp(RIGHT.high[1], RIGHT.low[1], low)];
  // In a tall window the star may stand between the label and the buttons. The towers stay below them, unless all of it fits in between.
  if (tall) return { x: 0, y: foot, k: Math.min(large, Math.max((foot - safe.y) / Math.max(SPIRE - low * SUNK, RIGHT.low[0]), (hw - (edge + LABEL) / view.k) / side)), low };
  // On a phone held sideways the right tower would run into the buttons. It either ducks a little or the theatre moves over.
  const middle = art.x + art.w / 2;
  const under = (foot - safe.y + 4 / view.k) / peak;
  const ducks = under < large && under > large * 0.88;
  const k = ducks ? under : large;
  return { x: ducks || under >= k ? middle : Math.max(art.x + (WIDE / 2) * k, Math.min(middle, buttons - side * k)), y: foot, k, low };
};

export const open = (data: Theatre, env: Env) => (stage: Stage): Scene => {
  const { atlas, paper, sound, still } = stage;
  const { page, begun, now } = views(data.pages);
  const order = data.pages.map((p): View => p.view);
  const first = order[0] ?? 'belt';
  const belt = new Belt(stage, data.phrase);
  const machine = new Machine(belt.pitch, still);
  const papers = new Papers(stage);
  const building = new Building(atlas, paper);
  const scenery = new Scenery(atlas, paper);
  const company = new Company(stage, env.person, data.phrase, machine, papers);
  const counter = data.n ? new Counter(stage, data.n, env.number) : undefined;
  const typist = new Typist(data.phrase);
  const hint = page('yourturn')?.hint ?? (typist.possible ? env.say.theatreType : env.say.theatreTap);

  let view: View = first;
  let refused = 0;
  let idle = 0;
  let free = false;
  let age = 0;

  const release = (): void => {
    if (machine.leaving >= 0 || free) return;
    sound.hit('bell');
    if (still) {
      free = true;
      stage.next();
    } else machine.leaving = 0;
  };

  const again = (): void => {
    machine.again();
    sound.hit(view === 'faster' ? 'flutter' : 'tap');
  };

  /** What can be done on each page, and where. */
  const touch = ({ x, y, k }: At, f: Frame): void => {
    const over = (id: string, label: string, cx: number, cy: number, w: number, h: number, act: () => void): boolean => stage.spot(id, label, x + cx * k, y + cy * k, w * k, h * k, act);
    if (view === 'belt' || view === 'faster') over('again', env.say.theatreAgain, -82, -330, 130, 170, again);
    if (view === 'dark') over('push', env.say.theatrePush, 14, -262, 420, 190, () => {
      machine.since.push = 0;
      sound.hit('drop');
      sound.hit('click');
    });
    if (view === 'asked' && f.bt > 0.6) over('lamp', env.say.theatreLamp, -TOWER + 60, SILL - 30, 190, 160, () => {
      machine.since.lamp = 0;
      sound.hit('tap');
    });
    if (view === 'yourturn' && machine.leaving < 0 && idle > PATIENCE) stage.slip(hint, x - 350 * k, stage.safe.y + stage.safe.h, { side: 'right', width: 240 });
  };

  return {
    beat: () => {
      refused = idle = typist.reached = 0;
      free = false;
      machine.leaving = -1;
    },
    hold: () => {
      if (free || machine.leaving >= 0 || age === 0 || view !== 'yourturn') return false;
      if (refused++ >= STUBBORN) {
        release();
        return !still;
      }
      machine.since.no = 0;
      idle = PATIENCE + 1;
      sound.hit('bray');
      return true;
    },
    key: (key) => {
      const waiting = view === 'yourturn' && machine.leaving < 0;
      // A space would turn the page in the middle of the phrase.
      if (key === ' ') return typist.reached > 0 && !typist.done && idle < 3;
      if (waiting && key === 'Backspace') {
        typist.back();
        return true;
      }
      if (!typist.key(key, !waiting)) return false;
      idle = 0;
      sound.hit('tap');
      if (!typist.done) return false;
      if (waiting) release();
      else stage.next();
      return true;
    },
    frame: (f) => {
      view = now(f) ?? first;
      age += f.dt;
      idle += f.dt;
      const at = placed(stage);
      const on = (i: number): number => f.on[i] ?? 0;
      const there = (v: View): number => {
        const i = order.indexOf(v);
        return i < 0 ? 0 : (i ? on(i) : 1) * (1 - on(i + 1));
      };
      const mix = (what: 'night' | 'window' | 'sign'): number => order.reduce((sum, v) => sum + there(v) * MOODS[v][what], 0);
      machine.advance(f, view, view === first, (stage.hw * 2 + 420) / at.k);
      const { leaving, rolled } = machine;
      const night = view === 'dark' && machine.stopped < 0 ? 0 : mix('night') * (first === 'dark' && view === 'dark' ? smooth(machine.stopped, 0, 1.1) : 1);
      const moment: Moment = { f, view, there, window: mix('window'), sign: mix('sign'), matched: leaving >= 0 ? 1 : typist.reached / typist.wanted };
      const wind = { blown: smooth(begun(f, 'faster'), 0, 0.4) * (1 - there('belt')), gust: machine.gust, fall: machine.fall, rolled };
      const state: TheatreState = {
        rise: on(0), low: at.low, dark: machine.gloom, left: moment.window, right: there('asked'), gauge: machine.gauge, bell: machine.bell, t: f.t,
        wind: still ? there('belt') * 0.3 + there('faster') : clamp(machine.speed / 300, 0, 1),
        roll: rolled / 35,
      };

      paper.rect(0, at.y - 8 * at.k + 600, stage.hw * 2 + 90, 1200, { c: mix3(INK.marigold, INK.poppy, 0.36), z: 2, off: 6, seed: 5 });
      paper.push(at.x + rolled * at.k, at.y, 0, at.k);
      building.behind(state);
      paper.clip(CLIP.x, CLIP.y, CLIP.w, CLIP.h);
      scenery.draw(machine.belt, night, begun(f, 'faster'), f.t);
      // Whoever leaves runs past the right tower and out of the theatre.
      if (leaving >= 0) paper.clip();
      else papers.loose(false, wind);
      company.puppets(moment);
      paper.clip(CLIP.x, CLIP.y, CLIP.w, CLIP.h);
      belt.draw(machine.belt, night, smooth(moment.sign), leaving >= 0 ? Number.POSITIVE_INFINITY : typist.reached);
      paper.clip();
      building.front(state);
      building.tower(1, state, () => {
        const up = settle(there('asked') * 2 - 1);
        paper.clip(-60, SILL - 200, 120, 204);
        if (up > 0) stage.goose(4, SILL + 18 + (1 - up) * 110, 128, { pose: 'peek', z: 10, on: 6 });
        paper.clip();
      });
      building.tower(-1, state, () => company.leaning(moment));
      building.plinth(counter, still ? 1 : clamp((f.t - 0.6) / 1.2));
      const { out, blow } = machine.trumpet(night);
      building.trumpet(out * smooth(on(0), 0.7, 1), blow);
      if (there('dark') > 0.5) stage.goose(TOWER - 20, STAGE.floor - 9, 104, { pose: 'sleep', z: 14, on: 11, a: smooth(there('dark'), 0.5, 0.8) });
      papers.loose(true, wind);
      if (view === 'belt' || view === 'faster') company.call();
      company.sign(moment, release);
      paper.pop();
      if (moment.window > 0 && leaving < 0) {
        const [lx, ly] = company.lantern;
        paper.glow(lx, ly, 235 * at.k, INK.marigold, 0.38 * smooth(moment.window, 0.4, 1));
      }
      touch(at, f);
      if (leaving > EXIT && !free) {
        free = true;
        queueMicrotask(() => stage.next());
      }
    },
  };
};
