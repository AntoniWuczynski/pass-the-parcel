import type { Env } from '../../env.js';
import { HEX, INK } from '../../ink.js';
import { settle, wobble } from '../../math.js';
import { el } from '../../text.js';
import type { Frame, Stage } from '../../types.js';
import { type Feather, UPRIGHT } from './feather.js';

/** Cards with room for an answer in the reader's own hand. What is typed stays in this browser. */

const KEY = 'replies';

/** Answers are kept with the question they belong to, so that a parcel can be packed again without mixing them up. */
const recalled = (env: Env): Map<string, string> => {
  let found: unknown;
  try {
    found = JSON.parse(env.memory.recall(KEY) || '{}');
  } catch {
    return new Map();
  }
  return new Map(typeof found === 'object' && found !== null ? Object.entries(found).filter((e): e is [string, string] => typeof e[1] === 'string') : []);
};

/** Some browsers only copy what is selected. */
const copied = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = el('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const done = document.execCommand('copy');
    area.remove();
    return done;
  }
};

interface Setting {
  /** One line for an answer, and more only if it needs them. */
  readonly one?: true;
  /** How high a line is. */
  readonly row?: string;
  readonly gap?: string;
  readonly padding?: string;
  readonly letters?: string;
  readonly top?: string;
  /** Puts the button where it needs no room of its own. */
  readonly aside?: true;
}

/** How the cards are set, from roomy to cramped. */
const TIGHT: readonly Setting[] = [
  {},
  { one: true },
  { one: true, aside: true },
  { one: true, gap: '5px', padding: '6px 16px 7px', top: '1px', aside: true },
  { one: true, gap: '5px', padding: '6px 14px 7px', letters: '15px', top: '1px', aside: true },
  { one: true, row: '28px', gap: '4px', padding: '4px 14px 5px', letters: '14px', top: '0', aside: true },
  { one: true, row: '27px', gap: '3px', padding: '3px 14px', letters: '13px', top: '0', aside: true },
];

/** Room that is left over goes between the cards, until they are this far apart. */
const APART = 18;

/** Where the button goes if it is `aside`: across from the goose, in the room that is kept for her head. */
const ABOVE = { order: '-1', height: '42px', minHeight: '0', marginTop: '-49px', paddingBlock: '0' };

/** How high a line of an answer is, in pixels. */
const lined = (area: HTMLTextAreaElement): number => parseFloat(getComputedStyle(area).lineHeight);

interface Slot {
  readonly card: string;
  readonly label: HTMLLabelElement;
  readonly question: HTMLQuoteElement;
  readonly area: HTMLTextAreaElement;
}

export class Replies {
  private readonly form = el('form', 'replies');
  private readonly copy = el('button', 'start');
  private readonly answers: Map<string, string>;
  private readonly slots: readonly Slot[];
  /** Of the button. */
  private readonly colours: { readonly background?: string; readonly color?: string };
  private fitted = '';
  /** Between two cards, in pixels. */
  private gap = 0;
  /** Whether the questions run from right to left. */
  private leftward = false;
  /** How long the feather goes on scribbling after a key was pressed. */
  private busy = 0;

  constructor(private readonly stage: Stage, private readonly env: Env, cards: readonly string[], dark: boolean) {
    const { form, copy } = this;
    this.answers = recalled(env);
    this.slots = cards.map((card) => this.slot(card));
    copy.type = 'button';
    copy.textContent = env.say.middleCopy;
    this.colours = dark ? { background: HEX.white, color: HEX.aubergine } : {};
    copy.addEventListener('click', () => void this.take());
    form.style.transitionDelay = '0s';
    form.append(...this.slots.map((s) => s.label), copy);
    form.addEventListener('submit', (e) => e.preventDefault());
  }

  private slot(card: string): Slot {
    const { env } = this;
    const [label, question, area] = [el('label', 'reply'), el('q', '', card), el('textarea')];
    question.dir = 'auto';
    // Nobody is being quoted here, and the end of the line is where the feather waits.
    Object.assign(question.style, { quotes: 'none', paddingInlineEnd: '10%', textWrap: 'balance' });
    // The card gets a blue edge instead of the frame that everything else gets.
    Object.assign(area.style, { outline: 'none', boxShadow: 'none', paddingInlineEnd: '14%' });
    area.rows = 2;
    area.value = this.answers.get(card) ?? '';
    area.placeholder = env.say.middleAnswer;
    area.addEventListener('input', () => {
      this.answers.set(card, area.value);
      env.memory.keep(KEY, JSON.stringify(Object.fromEntries(this.answers)));
      this.copy.textContent = env.say.middleCopy;
      this.busy = 0.35;
      this.fitted = '';
    });
    label.append(question, area);
    return { card, label, question, area };
  }

  /** Questions and answers, as plain text. With nothing written yet, the first card is the better place to be. */
  private async take(): Promise<void> {
    const answered = this.slots.filter(({ area }) => area.value.trim()).map(({ card, area }) => `${card}\n${area.value.trim()}`);
    if (!answered.length) this.slots[0]?.area.focus();
    else if (await copied(answered.join('\n\n'))) this.copy.textContent = this.env.say.middleCopied;
  }

  /** An empty card is written in the same direction as its question. */
  private face(): void {
    for (const { question, area } of this.slots) area.dir = area.value ? 'auto' : getComputedStyle(question).direction;
    this.leftward = this.slots.some(({ question }) => getComputedStyle(question).direction === 'rtl');
  }

  /** Takes the first of the settings that fits into `room`, from roomy to cramped. A long answer gets more lines, as long as there is room for them. */
  private tighten(room: number): void {
    const { form, slots, copy } = this;
    for (const most of [3, 2, 1])
      for (const { one, row = '', gap = '', padding = '', letters = '', top = '', aside } of TIGHT) {
        form.style.gap = gap;
        for (const { label, question, area } of slots) {
          label.style.padding = padding;
          question.style.fontSize = letters;
          area.style.setProperty('--row', row);
          Object.assign(area.style, { height: `calc(var(--row) * ${one ? 1 : 2})`, marginTop: top });
          const line = lined(area);
          const high = Math.min(most, Math.round(area.scrollHeight / line)) * line;
          if (high > area.clientHeight + 4) area.style.height = `${high}px`;
        }
        copy.removeAttribute('style');
        Object.assign(copy.style, this.colours, aside && { ...ABOVE, alignSelf: this.leftward ? 'flex-end' : '' });
        const last = aside ? slots.at(-1)?.label : copy;
        const spare = room - (last ? last.offsetTop + last.offsetHeight : 0) + (slots[0]?.label.offsetTop ?? 0);
        const least = parseFloat(getComputedStyle(form).rowGap);
        this.gap = Math.max(least, Math.min(least + spare / slots.length, APART));
        form.style.gap = `${this.gap}px`;
        if (spare >= 0) return;
      }
  }

  /** `here` runs up as the page arrives, `gone` as it leaves. */
  draw(f: Frame, up: boolean, here: number, gone: number, feather: Feather): void {
    const { form, slots, stage } = this;
    const { paper, view, safe, tall, still, hh } = stage;
    const shown = still ? Number(up) : settle((here - gone) * 1.3 - 0.3);
    // The words wait for the paper they are written on.
    form.classList.toggle('here', up && shown > 0.96);
    form.inert = !up;
    if (!up && (!form.isConnected || gone >= 1 || here <= 0)) return;
    if (!form.isConnected) stage.props.append(form);
    // Room for a head above the first card.
    const head = tall ? 84 : 112;
    const at = [safe.x * view.k + view.x, (safe.y + head) * view.k + view.y, safe.w * view.k, (safe.h - head) * view.k].map(Math.round);
    if (up && at.join() !== this.fitted) {
      this.fitted = at.join();
      const [x = 0, y = 0, w = 0, h = 0] = at;
      Object.assign(form.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
      this.face();
      // Trying the settings on takes a long answer back to its first line, away from the word that is being written.
      const hidden = slots.map(({ area }) => Math.round(area.scrollTop / lined(area)));
      this.tighten(h);
      slots.forEach(({ area }, i) => {
        area.scrollTop = (hidden[i] ?? 0) * lined(area);
      });
    }
    // The feather waits at the end of the line, wherever that is.
    const side = this.leftward ? -1 : 1;
    const lit = slots.find(({ area }) => area === document.activeElement);
    slots.forEach(({ label }, i) => {
      if (!label.offsetWidth) return;
      const [w, h] = [label.offsetWidth / view.k, label.offsetHeight / view.k];
      // Two neighbours never lean so far that they touch.
      const lean = Math.min(0.0115, (this.gap * 0.6) / label.offsetWidth) * (i % 2 ? 1 : -1);
      label.style.transform = `rotate(${lean}rad)`;
      const x = (form.offsetLeft + label.offsetLeft - view.x) / view.k + w / 2;
      const y = (form.offsetTop + label.offsetTop - view.y) / view.k + h / 2 + (1 - shown) * hh * 1.6;
      if (i === 0) stage.goose(x + side * w * 0.27, y - h / 2 + (tall ? 40 : 24), 132, { pose: 'peek', flip: side > 0, z: 8, on: 1, r: 0.06 * side });
      const [r, z] = [lean + (1 - shown) * (i % 2 ? 0.3 : -0.25), lit?.label === label ? 22 : 12];
      if (lit?.label === label) paper.rect(x, y, w + 13, h + 13, { c: INK.cornflower, r, z: z - 1, on: 5, off: 3, seed: i + 5 });
      paper.rect(x, y, w, h, { c: INK.white, r, z, on: lit?.label === label ? z - 1 : 5, off: 3, seed: i + 2 });
    });
    const box = (lit ?? slots.find(({ area }) => !area.value) ?? slots.at(-1))?.area.getBoundingClientRect();
    if (!up || !box?.width) return;
    this.busy = Math.max(0, this.busy - f.dt);
    const wild = this.busy > 0 && !still;
    const lean = tall ? 0.3 : -0.12;
    const [x, y] = [(box.left + box.width * (0.5 + side * 0.38) - view.x) / view.k, (box.top + box.height * 0.5 - view.y) / view.k];
    feather.hold(f.dt, x + (wild ? Math.sin(f.t * 46) * 7 : wobble(f.t) * 4), y + (wild ? Math.cos(f.t * 39) * 4 : 0), side > 0 ? lean : -lean - UPRIGHT * 2, tall ? 0.56 : 1, 7);
  }

  close(): void {
    this.form.remove();
  }
}
