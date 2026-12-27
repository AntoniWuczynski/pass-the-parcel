import { HEX } from './ink.js';
import { clamp } from './math.js';
import { el, prose } from './text.js';
import type { Rect, Slip } from './types.js';

/** The real, focusable things that lie over the picture: hot spots and the slip of paper that explains them. CSS pixels. */

const THUMB = 44;
const MARGIN = 14;

interface Spot {
  readonly node: HTMLButtonElement;
  act: () => void;
  hot: boolean;
  tick: number;
  at: string;
}

export class Props {
  readonly node = el('div', 'props');
  private readonly spots = new Map<string, Spot>();
  private readonly paper = el('div', 'slip');
  private tick = 0;
  private shown = -1;
  private text = '';
  private size: readonly [number, number] = [0, 0];

  constructor() {
    this.paper.setAttribute('role', 'status');
  }

  spot(id: string, label: string, x: number, y: number, w: number, h: number, act: () => void): boolean {
    let spot = this.spots.get(id);
    if (!spot) {
      const node = el('button', `spot ${id}`);
      node.type = 'button';
      const made: Spot = { node, act, hot: false, tick: 0, at: '' };
      const heat = (hot: boolean) => () => { made.hot = hot; };
      node.addEventListener('pointerenter', heat(true));
      node.addEventListener('pointerleave', heat(false));
      node.addEventListener('focus', heat(true));
      node.addEventListener('blur', heat(false));
      node.addEventListener('click', () => made.act());
      this.spots.set(id, made);
      this.node.append(node);
      spot = made;
    }
    if (spot.node.getAttribute('aria-label') !== label) spot.node.setAttribute('aria-label', label);
    spot.act = act;
    spot.tick = this.tick;
    const [bw, bh] = [Math.max(w, THUMB), Math.max(h, THUMB)];
    const at = `translate(${Math.round(x - bw / 2)}px,${Math.round(y - bh / 2)}px)`;
    const key = `${at}${Math.round(bw)}x${Math.round(bh)}`;
    if (spot.at !== key) {
      spot.at = key;
      spot.node.style.transform = at;
      spot.node.style.width = `${Math.round(bw)}px`;
      spot.node.style.height = `${Math.round(bh)}px`;
    }
    if (spot.node.hidden) spot.node.hidden = false;
    return spot.hot;
  }

  slip(text: string, x: number, y: number, room: Rect, window: Rect, { width = 300, paper = 'white', ink = 'aubergine', side = 'above' }: Slip): void {
    const { paper: node } = this;
    this.shown = this.tick;
    if (!node.isConnected) this.node.append(node);
    if (text !== this.text) {
      this.text = text;
      node.innerHTML = prose(text);
      node.style.background = HEX[paper];
      node.style.color = HEX[ink];
      node.style.maxWidth = `min(${(width / 17).toFixed(2)}em, ${window.w - MARGIN * 2}px)`;
      this.size = [node.offsetWidth, node.offsetHeight];
    }
    const [w, h] = this.size;
    // Inside the picture if it fits there, inside the window if not.
    const inside = (from: number, length: number, r0: number, r: number, w0: number, win: number): number =>
      r >= length + MARGIN ? clamp(from, r0, r0 + r - length) : clamp(from, w0 + MARGIN, w0 + win - length - MARGIN);
    const gap = 16;
    const place = {
      above: [x - w / 2, y - gap - h], below: [x - w / 2, y + gap], left: [x - gap - w, y - h / 2], right: [x + gap, y - h / 2],
    } as const;
    let [px, py] = place[side];
    if (side === 'above' && py < Math.max(room.y, window.y + MARGIN)) [px, py] = place.below;
    else if (side === 'below' && py + h > room.y + room.h && place.above[1] >= room.y) [px, py] = place.above;
    node.style.transform = `translate(${Math.round(inside(px, w, room.x, room.w, window.x, window.w))}px,${Math.round(inside(py, h, room.y, room.h, window.y, window.h))}px) rotate(-.6deg)`;
    node.classList.add('here');
  }

  /** Puts away whatever was not asked for since the last call. */
  settle(): void {
    for (const s of this.spots.values())
      if (s.tick !== this.tick && !s.node.hidden) {
        s.node.hidden = true;
        s.hot = false;
      }
    if (this.shown !== this.tick && this.text) {
      this.paper.classList.remove('here');
      this.text = '';
    }
    this.tick++;
  }

  clear(): void {
    this.spots.clear();
    this.text = '';
    this.paper.classList.remove('here');
    this.node.replaceChildren();
  }
}
