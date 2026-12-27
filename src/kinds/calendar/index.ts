import { star } from '../../cut.js';
import type { Env } from '../../env.js';
import { HEX } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { glide, hash, smooth } from '../../math.js';
import type { Layer, Stage } from '../../types.js';
import { fillPoints, tiled } from '../../wrap.js';
import { type Calendar, Days } from './days.js';
import { Meadow } from './meadow.js';
import { type Area, H, Pad, TALL, W, WIDE } from './pad.js';
import { FOOT, Stamps, known } from './stamps.js';

const open = (data: Calendar, env: Env, days: Days) => (stage: Stage): ReturnType<Layer['open']> => {
  const { has, begun, now } = views(data.pages);
  const hangs = has('day') || has('pass');
  const pad = new Pad(stage, env, days);
  const visit = (d: number, label?: string): void => {
    pad.to(d);
    meadow.read(d, label);
  };
  const meadow = new Meadow(stage, env, days, visit);
  const stamps = has('stamps') ? new Stamps(stage, env) : null;
  let seen: ReturnType<typeof now> | null = null;
  let held: { readonly y: number; readonly d: number; readonly grass: boolean } | null = null;
  let area: Area = { x: 0, y: 0, s: 1 };
  /** The latest day anybody has got to. */
  let reached = days.start;

  const onPad = (x: number, y: number): boolean => Math.abs(x - area.x) < (W / 2) * area.s && Math.abs(y - area.y) < (H / 2) * area.s;

  return {
    frame: (f) => {
      const { art, safe, view } = stage;
      const up = f.beat < 0 ? undefined : now(f);
      if (up !== seen) {
        // Going forwards tears off the year. Coming back finds it as it was.
        if (up === 'pass') pad.run([...days.marks.map((m) => m.d).filter((d) => d > pad.today), days.last]);
        else if (up === 'stamps' && seen === null) pad.jump(days.last);
        else if (up !== 'stamps') pad.to(days.start);
        seen = up;
        held = null;
      }
      const year = begun(f, 'pass');
      const gone = glide(begun(f, 'stamps') * 1.15);
      const { pointer } = f;
      if (hangs && gone < 1) {
        if (!pointer.down) held = null;
        if (held?.grass) visit(meadow.nearest(pointer.x));
        else if (held) pad.to(Math.round(held.d + (held.y - pointer.y) / 16));
        if (up !== 'pass' || f.bt > 0.35) pad.turn(f.dt);
        reached = Math.max(reached, pad.today);

        const low = safe.y + safe.h - 6 - (meadow.height * glide(year));
        const x = art.x + art.w / 2;
        // Its shoulders stay under the buttons in the corner, or beside them.
        const free = Math.max((low + stage.hh - 84 / view.k) / 770, (stage.hw - 188 / view.k - x) / 264);
        const s = Math.max(0.12, Math.min(art.w / WIDE, (low - art.y) / TALL, free));
        area = { x, y: low - (H / 2 + 8) * s, s };
        const hide = smooth(year, 0, 0.4);
        pad.draw(f, area, gone, up === 'pass' || up === 'day', year > 0.5, () => {
          if (hide < 1 && gone < 1) stage.goose(-W * (0.36 - hide * 0.3), 118 + (stage.still ? 0 : 5 * Math.sin(f.t * 0.7)), 205, { pose: 'peek', z: 3, r: -0.62 * (1 - hide) });
        });
        const grown = year * (1 - smooth(gone, 0, 0.3));
        if (grown > 0.01) {
          // Before the goose, because whatever she has to say comes first.
          meadow.tell(f, pad.goal, up === 'pass');
          if (hide === 1) {
            const [x, y, size] = meadow.spot(pad.now);
            const step = pad.rests || stage.still ? 0 : Math.sin(f.t * 11) * 0.07;
            stage.goose(x, y + (1 - smooth(grown, 0.45, 0.95)) * 130, size, { flip: !pad.rests, z: 1.2, r: step });
          }
          meadow.draw(f, grown, pad.today, reached, up === 'pass');
        }
      }
      const on = begun(f, 'stamps');
      if (stamps && on > 0) stamps.draw(f, on, up === 'stamps');
    },
    grab: (x, y) => {
      if (seen !== 'pass') return false;
      const grass = meadow.under(x, y) !== undefined;
      if (!grass && !onPad(x, y)) return false;
      held = { y, d: pad.today, grass };
      return true;
    },
    tap: (x, y) => {
      if (seen === 'stamps') return stamps?.tap(x, y) ?? false;
      if (seen !== 'pass') return false;
      const d = meadow.under(x, y);
      if (d !== undefined) visit(d);
      // The last leaf brings the whole year back.
      else if (onPad(x, y)) pad.to(pad.today >= days.last ? days.start : pad.today + 1);
      else return false;
      return true;
    },
  };
};

export const calendar = (data: Calendar, env: Env): Omit<Layer, 'id'> => {
  const days = new Days(data, env);
  const { page, has } = views(data.pages);
  const { say } = env;
  const day = page('day');
  return layer(data, env, {
    day: { size: 'l', at: 'left', ink: 'straw', text: 'white' },
    pass: { size: 'xl', tallSize: 'l', at: 'left', share: 0.52, ink: 'straw', text: 'white' },
    stamps: { size: 'l', at: 'left', ink: 'straw', text: 'white', title: say.calendarTitle, body: say.calendarBody },
  }, {
    ground: 'aubergine',
    open: open(data, env, days),
    plain: [
      ...(day ? [[env.when(day.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), day.note ?? ''] as const] : []),
      ...days.marks.map((m) => [env.when(days.date(m.d)), m.label] as const),
      ...(has('stamps') ? known(env).map((k) => [k.text, k.says] as const) : []),
    ],
    wrapping: {
      face: 'poppy',
      back: 'snow',
      tagInk: 'beetroot',
      meaning: days.counts.length ? 'Every day has its square, and the big stars are the busy ones.' : 'Every day has its square, and every square is crossed off.',
      paint: (c, size) => paint(c, size, days),
    },
  });
};

/** A page of small squares, one for each day. A short calendar is printed several times over. */
const paint = (c: CanvasRenderingContext2D, size: number, days: Days): void => {
  const counted = days.counts.length > 0;
  const each = counted ? days.counts.length : days.last - days.start + 1;
  const long = Math.min(each, 400) + 1;
  const copies = Math.ceil(110 / long);
  const across = Math.ceil(Math.sqrt(long * copies * 1.06));
  const rows = Math.ceil((long * copies) / across);
  const [cell, down] = [size / across, size / rows];
  c.strokeStyle = HEX.beetroot;
  c.globalAlpha = 0.26;
  c.lineWidth = 2;
  c.beginPath();
  for (let i = 1; i <= across; i++) {
    c.moveTo(i * cell - 1, 0);
    c.lineTo(i * cell - 1, size);
  }
  for (let j = 1; j <= rows; j++) {
    c.moveTo(0, j * down - 1);
    c.lineTo(size, j * down - 1);
  }
  c.stroke();
  c.globalAlpha = 1;
  const unit = Math.min(cell, down) / 60;
  for (let i = 0; i < across * rows; i++) {
    const d = i % long;
    tiled(c, size, ((i % across) + 0.5) * cell, (Math.floor(i / across) + 0.5) * down, cell * 0.8, () => {
      c.scale(unit, unit);
      if (d === long - 1) {
        // Somebody has walked across the square after the last day.
        c.rotate(-0.4);
        c.fillStyle = HEX.marigold;
        fillPoints(c, FOOT);
        return;
      }
      c.rotate((hash(d, 2) - 0.5) * (counted ? 1.1 : 0.3));
      // Days off are pink here as well as in the grass.
      c.fillStyle = days.isOff(counted ? days.from + d : days.start + d) ? HEX.pink : HEX.white;
      if (counted) {
        const n = days.counts[d] ?? 0;
        const r = n ? 9 + Math.sqrt(n / days.most) * 23 : 0;
        if (r) fillPoints(c, star(5 + (d % 3), r, r * 0.45, 0.07, d + 1));
        return;
      }
      for (const turn of [0.75, -0.8]) {
        c.save();
        c.rotate(turn);
        c.fillRect(-19, -3, 38, 6);
        c.restore();
      }
    });
  }
};
