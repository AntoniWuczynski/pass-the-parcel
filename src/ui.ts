import { HEX } from './ink.js';
import type { Env } from './env.js';
import { el, filled, prose } from './text.js';
import type { Beat, Layer } from './types.js';

/** The few real controls on the page. Everything has a name, a focus ring and room for a thumb. */

/** Claude puts a round button of its own over the bottom right corner of an artifact, and artifacts are shown in a frame. The page keeps that much of the corner free, in pixels. */
export const CORNER = window.top === window ? 0 : 68;

interface Controls {
  next(): void;
  back(): void;
  floor(): void;
  sound(): void;
}

const ICON = {
  back: '<path d="M27 8 13 20l14 12-3 4L5 20 24 4z"/>',
  next: '<path d="M13 8l14 12-14 12 3 4 19-16L16 4z"/>',
  floor: '<path d="M4 7l13-3 3 11-13 4zM24 5l12 4-4 11-11-5zM6 23l12-1 2 13-15 1zM24 24l11-1 1 11-14 2z"/>',
  soundOn: '<path d="M4 15h7l10-9v28l-10-9H4zM26 14l3-3c5 5 5 13 0 18l-3-3c3-3 3-9 0-12z"/>',
  soundOff: '<path d="M4 15h7l10-9v28l-10-9H4zM26 15l3-3 4 4 4-4 2 3-4 5 4 5-2 3-4-4-4 4-3-3 4-5z"/>',
  proof: '<path d="M14 5h12l5 8-4 9-5 3v3h-6v-6l7-4 2-4-2-3h-5l-3 4-5-3zM16 31h7v6h-7z"/>',
} as const;

const icon = (name: keyof typeof ICON): string => `<svg viewBox="0 0 40 40" aria-hidden="true">${ICON[name]}</svg>`;

const button = (className: string, label: string, name: keyof typeof ICON, act: () => void): HTMLButtonElement => {
  const b = filled('button', `bit ${className}`, icon(name));
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', act);
  return b;
};

export class Ui {
  private readonly bar = el('nav', 'bar');
  private readonly steps = el('span', 'steps');
  private readonly soundButton: HTMLButtonElement;
  private readonly dialog = el('dialog', 'print');
  private readonly name = el('p', 'layer-name');
  private readonly prompt = el('p', 'prompt');
  readonly labels = el('div', 'labels');

  constructor(root: HTMLElement, private readonly env: Env, controls: Controls) {
    const { say } = env;
    root.style.setProperty('--corner', `${CORNER}px`);
    this.soundButton = button('sound', say.sound, 'soundOff', () => controls.sound());
    const top = el('nav', 'top');
    top.setAttribute('aria-label', say.tools);
    top.append(button('floor', say.floor, 'floor', () => controls.floor()), button('why', `${say.smallPrint}. ${say.how}`, 'proof', () => this.open()), this.soundButton);
    this.bar.setAttribute('aria-label', say.turn);
    this.bar.append(button('back', say.back, 'back', () => controls.back()), this.steps, button('next', say.next, 'next', () => controls.next()));
    this.steps.setAttribute('aria-hidden', 'true');
    this.dialog.setAttribute('aria-label', say.smallPrint);
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });
    root.append(this.name, top, this.labels, this.prompt, this.bar, this.dialog);
  }

  get reading(): boolean {
    return this.dialog.open;
  }

  close(): void {
    this.dialog.close();
  }

  sound(on: boolean): void {
    this.soundButton.innerHTML = icon(on ? 'soundOn' : 'soundOff');
    this.soundButton.setAttribute('aria-pressed', String(on));
  }

  /** A hint: by the place where the paper tears, or low down and out of the way. */
  say(prompt: string, low = false): void {
    if (prompt) this.prompt.classList.toggle('low', low);
    if (prompt && this.prompt.textContent !== prompt) this.prompt.textContent = prompt;
    this.prompt.classList.toggle('here', prompt !== '');
  }

  where(layer: Layer | null, beat: number): void {
    this.name.textContent = layer?.name ?? '';
    const now = layer?.beats[beat];
    this.name.style.color = HEX[now?.text ?? now?.ink ?? 'white'];
    this.name.style.background = now?.ground ? HEX[now.ground] : '';
    const n = layer?.beats.length ?? 0;
    if (this.steps.childElementCount !== n) this.steps.replaceChildren(...Array.from({ length: n }, () => el('i')));
    Array.from(this.steps.children).forEach((s, i) => s.classList.toggle('done', i <= beat));
    this.bar.classList.toggle('here', layer !== null);
    this.fill(layer);
    this.trim();
  }

  /** The strip behind the name ends where the words do. By itself it is as wide as it may be once they need two lines. */
  trim(): void {
    const { name } = this;
    name.style.width = '';
    const words = document.createRange();
    words.selectNodeContents(name);
    name.style.width = `calc(${Math.ceil(words.getBoundingClientRect().width)}px + 2 * var(--pad))`;
  }

  private fill(layer: Layer | null): void {
    const { say } = this.env;
    const close = el('button', 'close', say.close);
    close.type = 'button';
    close.addEventListener('click', () => this.dialog.close());
    const list = el('dl');
    if (layer) {
      const add = (className: string, kind: string, what: string, how: string): void => {
        const dt = el('dt', className);
        dt.append(el('b', '', kind), document.createTextNode(` ${what}`));
        list.append(dt, el('dd', '', how));
      };
      if (layer.wrapping.meaning) add('paper', say.paper, '', layer.wrapping.meaning);
      for (const b of layer.beats) if (b.proof && b.source) add(b.proof, say[b.proof], plain(b), b.source);
    }
    // claude.ai shows the button to whoever may share the page, and does the sharing.
    const share = filled('p', 'share', '<claude-share hidden><button type="button"></button></claude-share>');
    share.prepend(el('span', '', say.share));
    share.querySelector('button')?.append(say.shareButton);
    const title = el('h3', '', layer?.name ?? say.smallPrint);
    if (layer) title.prepend(el('small', '', say.smallPrint));
    this.dialog.replaceChildren(title, layer && list.childElementCount ? list : filled('div', 'copy', prose(this.env.about)), share, close);
  }

  open(beat?: Beat): void {
    if (this.dialog.open) return;
    this.dialog.showModal();
    if (!beat) return;
    const words = plain(beat);
    for (const dt of this.dialog.querySelectorAll('dt')) if (dt.textContent?.endsWith(words)) {
      dt.classList.add('asked');
      dt.scrollIntoView({ block: 'center' });
    }
  }
}

const plain = (b: Beat): string => (b.title ?? b.body ?? '').replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 90);
