import type { Env } from '../../env.js';
import { HEX } from '../../ink.js';
import { layer } from '../../layer.js';
import { fitted, print, sized, wide } from '../../lettering.js';
import { long } from '../../lines.js';
import { hash } from '../../math.js';
import type { Beat, Layer, Wrapping } from '../../types.js';
import { tiled } from '../../wrap.js';
import type { Theatre } from './machine.js';
import { open } from './scene.js';
import { heard } from './typist.js';

/** Only a word or two may be as large as it gets. */
const look = (title: string): Beat => ({ title, size: long(title) <= 12 ? 'xl' : 'l', tallSize: 'l', at: 'left', ink: 'aubergine', text: 'aubergine' });

/** The smallest the phrase may be printed on the paper, in pixels of a sheet of 1024, and the largest. */
const LEAST = 27;
const MOST = 118;
/** From one row to the next, and from one phrase to the next, in ems. */
const LEAD = 1.22;
const GAP = 0.34;
const PLENTY = 45;
/** So few are set as large as they will go, over as many lines as it takes. */
const FEW = 14;

/** `count` phrases shared out among so many rows, few in one and plenty in the next, and at least one in each. */
const shared = (count: number, rows: number): readonly number[] => {
  const weights = Array.from({ length: rows }, (_, row) => [1, 0.55, 1.35, 0.8, 1.7][row % 5] ?? 1);
  const whole = weights.reduce((a, b) => a + b, 0);
  const spare = count - rows;
  let sum = 0;
  return weights.map((w) => {
    const before = Math.round((spare * sum) / whole);
    sum += w;
    return 1 + Math.round((spare * sum) / whole) - before;
  });
};
const full = (many: readonly number[], high: (m: number) => number): number => many.reduce((sum, m) => sum + high(m), 0);

/** Rows of fields, one for each phrase, and as many rows as let the letters be largest. */
const large = (c: CanvasRenderingContext2D, size: number, phrase: string, count: number): void => {
  const plans = Array.from({ length: count }, (_, i) => {
    const many = shared(count, i + 1);
    return { many, set: many.map((m) => fitted(phrase, (size / m) * 0.9, (size / many.length) * 0.92, size * 0.42, { rows: 4 })) };
  });
  const least = ({ set }: (typeof plans)[number]): number => Math.min(...set.map((s) => s.size));
  const { many, set } = plans.reduce((a, b) => (least(b) > least(a) ? b : a));
  let i = 0;
  many.forEach((m, row) => {
    const words = set[row];
    if (!words) return;
    for (let k = 0; k < m; k++, i++) {
      tiled(c, size, ((hash(row, 6) + (k + 0.5) / m) % 1) * size, ((row + 0.5) / many.length) * size, Math.hypot(words.w, words.h) / 2, () => {
        c.rotate((hash(i, 7) - 0.5) * 0.07);
        c.fillStyle = i % 3 === 1 ? HEX.straw : HEX.white;
        print(c, words, 0, 0);
      });
    }
  });
};

/** The phrase as often as they said it, in rows, some large and some small. */
const printed = (phrase: string, n: number | undefined): Pick<Wrapping, 'meaning' | 'paint'> => {
  // A good guess at its width, because the scissors have not cut any letters yet.
  const about = long(phrase) / 2 + GAP;
  const room = (1024 * 1024) / (about * LEAD * LEAST * LEAST);
  const each = Math.max(1, Math.ceil((n ?? 1) / room));
  const count = n ? Math.max(1, Math.round(n / each)) : Math.max(1, Math.min(PLENTY, Math.floor(room / 2)));
  return {
    meaning: !n ? `“${phrase}”, again and again.` : each > 1 ? `“${phrase}”, once for every ${each} times it was said.` : `“${phrase}”, ${count} times on every sheet.`,
    paint: count <= FEW ? (c, size) => large(c, size, phrase, count) : (c, size) => {
      const ems = wide(phrase) + GAP;
      const high = (m: number): number => Math.min(size / (m * ems), MOST) * LEAD;
      // As many rows as fill the sheet from top to bottom.
      const many = Array.from({ length: Math.min(count, 60) }, (_, i) => shared(count, i + 1)).reduce((a, b) => (Math.abs(full(b, high) - size) < Math.abs(full(a, high) - size) ? b : a));
      const scale = size / full(many, high);
      let y = 0;
      let i = 0;
      many.forEach((m, row) => {
        const tall = high(m) * scale;
        const words = sized([phrase], Math.min(size / (m * ems), tall / 1.04, MOST));
        for (let k = 0; k < m; k++, i++) {
          const x = ((hash(row, 6) + (k + 0.5) / m) % 1) * size;
          tiled(c, size, x, y + tall / 2, words.w / 2 + words.size, () => {
            c.rotate((hash(i, 7) - 0.5) * 0.035);
            c.fillStyle = hash(i, 8) < 0.16 ? HEX.straw : HEX.white;
            print(c, words, 0, 0);
          });
        }
        y += tall;
      });
    },
  };
};

export const theatre = (data: Theatre, env: Env): Omit<Layer, 'id'> => {
  const title = (view: Theatre['pages'][number]['view']): string => data.pages.find((p) => p.view === view)?.title ?? '';
  return layer(data, env, {
    belt: look(title('belt')),
    faster: look(title('faster')),
    dark: look(title('dark')),
    asked: look(title('asked')),
    yourturn: look(title('yourturn') || env.say.theatreTurn),
  }, {
    ground: 'marigold',
    open: open(data, env),
    plain: [[`“${data.phrase}”`, data.n ? `×${env.number(data.n)}` : '']],
    typed: heard(data.phrase),
    wrapping: { face: 'leaf', back: 'snow', tagInk: 'aubergine', ...printed(data.phrase, data.n) },
  });
};
